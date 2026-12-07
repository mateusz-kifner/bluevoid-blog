# ---------------------------------------------------------------------------
# Multi-drone support
#
# The game lets a script spawn up to a few drones that all run the same world
# concurrently. The simulator models that with a deterministic cooperative
# scheduler: user code is transformed into a generator program (a `yield`
# before every top-level statement, at the end of every loop body and in every
# function body), every call becomes a `yield _CallReq(...)` the scheduler
# executes, and `wait_for(handle)` becomes `yield _WaitReq(handle)`. Drones take
# strict round-robin turns, so the same script always produces the same tick
# counts, journal and replay - no threads, no nondeterminism.
# ---------------------------------------------------------------------------

class _TfwrRunError(Exception):
    """Scheduler-generated failure (step limit, deadlock). Formatted like any
    other traceback so the host error parser treats it the same way."""

def _tfwr_error(message):
    """A `_TfwrRunError` message shaped like a real traceback, for the paths
    that detect a problem without an exception being raised in user code."""
    return ('Traceback (most recent call last):\n'
            '  File "<tfwr>", line 1, in __tfwr_program__\n'
            '_TfwrRunError: %s\n' % message)

class _Mark:
    """Yielded before every transformed top-level statement; tells the stepped
    runner and the debugger which statement boundary the drone reached."""

    __slots__ = ('index',)

    def __init__(self, index):
        self.index = index

class _CallReq:
    __slots__ = ('func', 'args', 'kwargs')

    def __init__(self, func, args, kwargs):
        self.func = func
        self.args = args
        self.kwargs = kwargs

class _WaitReq:
    __slots__ = ('handle',)

    def __init__(self, handle):
        self.handle = handle

class _Now:
    """Synchronous call helper for comprehension/lambda contexts, where a
    `yield` would be a SyntaxError. Calls go through directly; drone functions
    (which are generators after the transform) raise loudly instead."""

    def __call__(self, func, args, kwargs):
        if _is_genfn(func):
            raise RuntimeError('calling a drone function from a comprehension or lambda is not supported')
        return func(*args, **kwargs)

def _is_genfn(f):
    return isinstance(f, types.FunctionType) and bool(f.__code__.co_flags & 0x20)

def _finished_gen(result):
    return result
    yield None  # unreachable; only here to make this a generator function

# -- source transformation ---------------------------------------------------

class _Transformer(ast.NodeTransformer):
    """Rewrites user code for the scheduler:

    - every call becomes `yield _CallReq(f, args, kwargs)` (or `_Now(...)`
      inside comprehensions/lambdas, where yielding is a syntax error);
    - `wait_for(h)` becomes `yield _WaitReq(h)` so the scheduler can park the
      drone instead of blocking it;
    - every loop body and every function body gets a trailing `yield None`
      fairness point, and the whole module is wrapped in one generator
      function so the scheduler can interleave drones statement by statement.
    """

    def __init__(self):
        self.sync_depth = 0   # > 0 inside comprehension/lambda bodies
        self.deco_depth = 0   # inside decorator lists

    def _rewrite_call(self, node):
        if self.sync_depth > 0:
            # `wait_for` stays a real call in sync contexts; the engine version
            # raises when the awaited drone is not done yet.
            if isinstance(node.func, ast.Name) and node.func.id == 'wait_for':
                return node
            args = ast.Tuple(elts=node.args)
            keys = [ast.Constant(k.arg) for k in node.keywords]
            vals = [k.value for k in node.keywords]
            return ast.Call(
                func=ast.Name(id='_Now', ctx=ast.Load()),
                args=[node.func, args, ast.Dict(keys=keys, values=vals)],
                keywords=[])
        func = node.func
        if (isinstance(func, ast.Name) and func.id == 'wait_for'
                and len(node.args) == 1 and not node.keywords):
            return ast.Yield(value=ast.Call(
                func=ast.Name(id='_WaitReq', ctx=ast.Load()),
                args=[node.args[0]], keywords=[]))
        args = ast.Tuple(elts=node.args)
        keys = [ast.Constant(k.arg) for k in node.keywords]
        vals = [k.value for k in node.keywords]
        return ast.Yield(value=ast.Call(
            func=ast.Name(id='_CallReq', ctx=ast.Load()),
            args=[func, args, ast.Dict(keys=keys, values=vals)],
            keywords=[]))

    def visit_Call(self, node):
        self.generic_visit(node)
        return self._rewrite_call(node)

    def _visit_sync(self, node):
        """Visit a comprehension or lambda body. `yield` is a syntax error
        there, so every call inside becomes the synchronous `_Now(...)`
        wrapper instead of a suspension point."""
        self.sync_depth += 1
        node = self.generic_visit(node)
        self.sync_depth -= 1
        return node

    def visit_ListComp(self, node):
        return self._visit_sync(node)

    def visit_SetComp(self, node):
        return self._visit_sync(node)

    def visit_DictComp(self, node):
        return self._visit_sync(node)

    def visit_GeneratorExp(self, node):
        return self._visit_sync(node)

    def visit_Lambda(self, node):
        return self._visit_sync(node)

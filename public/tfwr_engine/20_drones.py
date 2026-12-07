# ---------------------------------------------------------------------------
# Multi-drone support
#
# The game lets a script spawn up to _MAX_DRONES drones that all work the same
# world. This file models that deterministically:
#
#   - user code is transformed into one generator function named `<module>`:
#     every top-level bound name becomes `global` (so script variables land in
#     the engine namespace, where the host reads them), every top-level
#     statement is followed by `yield _Mark(i)` (the journal/stepping
#     granularity) and every top-level For/While body ends with `yield None`
#     (a fairness point). Function, class and lambda bodies are left alone:
#     a drone's entry function and anything a script calls runs atomically.
#   - the scheduler drives the main program one yield token at a time and, at
#     every scheduler yield point, runs queued drones FIFO. A drone turn runs
#     its entry function to completion in one go.
#   - only one drone "stands" on the world position at a time: `_drone_pos_x`
#     and `_drone_pos_y` hold the main drone's position whenever the scheduler
#     is between turns, and a drone turn swaps in its own position and swaps
#     it back afterwards.
#
#   - each drone gets a private copy of the namespace at spawn time, so script
#     variables a drone writes stay on the drone (the game keeps no memory
#     shared between a drone and its spawner). The API functions stay the
#     shared engine objects, so tick and growth accounting remains global.
#
#   - a drone's error propagates to whoever is driving it (the scheduler or a
#     wait_for() call) and stops the run, like any other user-code failure.
#
# `wait_for` may be called from any frame. A drone that has not run yet is
# driven right there and then (recursively), so waiting never needs the
# scheduler; waiting on a drone that is already running up the call stack is a
# deadlock and raises `_TfwrRunError`.
# ---------------------------------------------------------------------------

class _TfwrRunError(Exception):
    """Scheduler-generated failure (deadlock). Formatted like any other
    traceback so the host error parser treats it the same way."""

def _tfwr_error(message):
    """A `_TfwrRunError` message shaped like a real traceback, for the paths
    that detect a problem without an exception being raised in user code."""
    return ('Traceback (most recent call last):\n'
            '  File "<tfwr>", line 1, in <module>\n'
            '_TfwrRunError: %s\n' % message)

class _Mark:
    """Yielded after every transformed top-level statement; tells the stepped
    runner and the debugger which statement boundary the drone reached."""

    __slots__ = ('index',)

    def __init__(self, index):
        self.index = index

class Drone:
    """The handle `spawn_drone()` returns. Pass it to `wait_for()` and
    `has_finished()`; the handle stays valid after the drone is done."""

    __slots__ = ('id',)

    def __init__(self, drone_id):
        self.id = drone_id

    def __repr__(self):
        return '<drone %d>' % self.id

# -- drone registry ----------------------------------------------------------

# How many drones the farm can hold at once (spawn_drone() returns None above
# this). The docs do not state a number; the game's cap is 5.
_MAX_DRONES = 5

# id -> record {handle, fn, args, x, y, done, result}. Finished drones stay
# in the registry so their handles keep answering wait_for().
_drones = {}
_drone_next_id = 0
# ids of the drones being driven right now, innermost last; the deadlock check
# for wait_for() looks at this stack.
_driving = []

def _num_live_drones():
    return sum(1 for rec in _drones.values() if not rec['done'])

def _spawn_drone(fn, args):
    """Queue `fn(*args)` to run on a new drone. Returns the handle, or None
    when the farm already holds _MAX_DRONES unfinished drones."""
    global _drone_next_id
    if _num_live_drones() >= _MAX_DRONES:
        return None
    _drone_next_id += 1
    handle = Drone(_drone_next_id)
    # Private namespace snapshot: the drone's own `global` writes land here,
    # not in the engine namespace the spawner reads.
    drone_ns = dict(globals())
    run = types.FunctionType(fn.__code__, drone_ns, fn.__name__,
                             fn.__defaults__, fn.__closure__)
    _drones[handle.id] = {
        'handle': handle,
        'fn': run,
        'args': args,
        'x': _drone_pos_x,
        'y': _drone_pos_y,
        'done': False,
        'result': None,
    }
    return handle

def _drive_drone(rec):
    """Run one queued drone's entry function to completion, atomically, with
    the drone's position swapped into the engine globals for the duration.
    An error in the entry function propagates to whoever drives the drone -
    the scheduler or a wait_for() call - and stops the run, like any other
    user-code failure; the drone counts as done either way."""
    global _drone_pos_x, _drone_pos_y
    if rec['done']:
        return
    owner_x, owner_y = _drone_pos_x, _drone_pos_y
    _drone_pos_x, _drone_pos_y = rec['x'], rec['y']
    _driving.append(rec['handle'].id)
    try:
        rec['result'] = rec['fn'](*rec['args'])
    finally:
        _driving.pop()
        rec['done'] = True
        rec['x'], rec['y'] = _drone_pos_x, _drone_pos_y
        _drone_pos_x, _drone_pos_y = owner_x, owner_y

def _drone_record(drone):
    rec = _drones.get(drone.id) if isinstance(drone, Drone) else None
    if rec is None:
        raise ValueError('not a drone handle: %r' % (drone,))
    return rec

def _wait_for(drone):
    """The body of the API's wait_for(): 1 tick for the wait itself, the
    drone's own API calls charged while it runs. A drone that has not run yet
    is driven here and now; a drone that is up the call stack is a deadlock."""
    _add_ticks(1)
    rec = _drone_record(drone)
    if rec['done']:
        return rec['result']
    if drone.id in _driving:
        raise _TfwrRunError(_tfwr_error('drone is waiting for a drone it is already running on'))
    _drive_drone(rec)
    return rec['result']

def _has_finished(drone):
    return _drone_record(drone)['done']

def _drain_drones():
    """Run every queued drone to completion, FIFO. Called by the host at every
    scheduler yield point and once more after the main program is exhausted,
    so drones spawned before the script ended still do their work. Keeps going
    until nothing is left: a drone's entry function may spawn more drones of
    its own."""
    while True:
        rec = next((r for r in _drones.values() if not r['done']), None)
        if rec is None:
            return
        _drive_drone(rec)

def _reset_drones():
    """Drop every drone from a previous run. Called by __reset__."""
    global _drone_next_id
    _drones.clear()
    _driving.clear()
    _drone_next_id = 0

# -- source transformation ---------------------------------------------------

def _tfwr_bound_names(stmts):
    """Names the top-level statements bind, so the transformed program can
    declare them `global` and keep script variables in the engine namespace.
    Nested scopes (function, class and lambda bodies, comprehension targets)
    are skipped, but decorators, defaults and comprehension iterables are
    visited because they run in the enclosing scope."""
    names = set()

    def walk(n):
        if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
            names.add(n.name)
            for d in n.decorator_list:
                walk(d)
            if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef)):
                a = n.args
                for d in list(a.defaults) + [x for x in a.kw_defaults if x is not None]:
                    walk(d)
            return  # the body is a nested scope
        if isinstance(n, ast.Lambda):
            a = n.args
            for d in list(a.defaults) + [x for x in a.kw_defaults if x is not None]:
                walk(d)
            return  # the body is a nested scope
        if isinstance(n, ast.comprehension):
            # The target binds in the comprehension's own scope; the iterable
            # and the conditions run in the enclosing one.
            walk(n.iter)
            for cond in n.ifs:
                walk(cond)
            return
        if isinstance(n, (ast.Import, ast.ImportFrom)):
            for alias in n.names:
                # `import a.b` binds `a`; `from x import y as z` binds `z`;
                # `import *` binds names this cannot enumerate - skipped.
                if alias.name != '*':
                    names.add(alias.asname or alias.name.split('.')[0])
            return
        if isinstance(n, ast.Global):
            names.update(n.names)
        if isinstance(n, ast.ExceptHandler) and n.name:
            names.add(n.name)  # `except E as e:` binds through a plain string
        if isinstance(n, ast.Name) and isinstance(n.ctx, (ast.Store, ast.Del)):
            names.add(n.id)
        for c in ast.iter_child_nodes(n):
            walk(c)

    for st in stmts:
        walk(st)
    return names

def _tfwr_fairness(node):
    """Append a trailing `yield None` to every For/While body in a top-level
    statement, without descending into function, class or lambda bodies."""

    class T(ast.NodeTransformer):
        def visit_For(self, n):
            self.generic_visit(n)
            n.body.append(ast.Expr(value=ast.Yield(value=ast.Constant(None))))
            return n

        def visit_While(self, n):
            self.generic_visit(n)
            n.body.append(ast.Expr(value=ast.Yield(value=ast.Constant(None))))
            return n

        def visit_FunctionDef(self, n):
            return n

        visit_AsyncFunctionDef = visit_FunctionDef

        def visit_ClassDef(self, n):
            return n

        def visit_Lambda(self, n):
            return n

    return T().visit(node)

def _tfwr_build(body):
    """Transform a parsed top-level `body` into the scheduler's program.

    Returns (compiled code, journal codes): executing the code binds the
    generator function `<module>` in the namespace it runs in; calling it
    yields `_Mark` after every original statement and `None` at the end of
    every top-level loop body. `codes` holds the pristine `ast.unparse` of
    each original statement - taken before the transform touches the tree,
    because appending the marks and fairness yields would contaminate it.
    """
    codes = [ast.unparse(st) for st in body]
    names = _tfwr_bound_names(body)
    new_body = []
    if names:
        new_body.append(ast.Global(names=sorted(names)))
    for i, st in enumerate(body):
        _tfwr_fairness(st)
        new_body.append(st)
        new_body.append(ast.Expr(value=ast.Yield(value=ast.Call(
            func=ast.Name(id='_Mark', ctx=ast.Load()),
            args=[ast.Constant(i)], keywords=[]))))
    if not new_body:
        # Empty program: `yield from ()` keeps this a generator function while
        # yielding nothing, so driving it ends immediately.
        new_body = [ast.Expr(value=ast.YieldFrom(
            value=ast.Tuple(elts=[], ctx=ast.Load())))]
    # `def <module>()` is a syntax error, so build the generator around a
    # parsed template and rename it.
    tmpl = ast.parse('def __tfwr_template__():\n    pass\n').body[0]
    tmpl.name = '<module>'
    tmpl.body = new_body
    mod = ast.fix_missing_locations(ast.Module(body=[tmpl], type_ignores=[]))
    return compile(mod, '<tfwr>', 'exec'), codes

def _tfwr_start(source):
    """Parse `source` and build its scheduler program. Returns
    (program_code, codes); a SyntaxError propagates to the host, which has its
    own error handling for it. The caller exec's the program into the engine
    namespace and instantiates `<module>`."""
    body = ast.parse(source).body
    return _tfwr_build(body)
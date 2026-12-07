"""
TFWR API stubs for The Farmer Was Replaced base game
Tracks ticks and drone state, animations
"""

# Global state
import ast
import builtins
import json
import traceback
import types
_ticks = 0
_animations = []
_animation_count = 0
_drone_pos_x = 0
_drone_pos_y = 0
_world_size = 32
_board_size = 32
_board = None
_water_level = 0.5
_inventory = {}
_unlocked = {}
_power_level = 0

def _add_ticks(cost, success=True):
    global _ticks
    if success:
        _ticks += cost
    else:
        _ticks += 1

def _add_animation(name):
    global _animation_count
    _animations.append(name)
    _animation_count += 1

# Direction singletons
class _Dir:
    pass
class North: pass
class East: pass
class South: pass
class West: pass

# Constants
class Entities:
    Grass = 'Grass'
    Bush = 'Bush'
    Tree = 'Tree'
    Carrots = 'Carrots'
    Carrot = 'Carrots'  # alias for compatibility with examples
    Pumpkin = 'Pumpkin'
    Sunflower = 'Sunflower'
    Cactus = 'Cactus'
    Hedge = 'Hedge'
    Treasure = 'Treasure'
    Dinosaur = 'Dinosaur'
    Dead_Pumpkin = 'Dead_Pumpkin'
    Apple = 'Apple'

class Items:
    Hay = 'Hay'
    Wood = 'Wood'
    Carrot = 'Carrot'
    Pumpkin = 'Pumpkin'
    Power = 'Power'
    Cactus = 'Cactus'
    Bone = 'Bone'
    Gold = 'Gold'
    Water = 'Water'
    Fertilizer = 'Fertilizer'
    Weird_Substance = 'Weird_Substance'
    Cactus_Seed = 'Cactus_Seed'

class Grounds:
    Grassland = 'Grassland'
    Soil = 'Soil'

class Unlocks:
    Trees = 'Trees'
    Speed = 'Speed'
    Plant = 'Plant'
    Loops = 'Loops'
    Senses = 'Senses'
    Expand = 'Expand'
    Operators = 'Operators'
    Pumpkins = 'Pumpkins'
    Variables = 'Variables'
    Functions = 'Functions'
    Watering = 'Watering'
    Carrots = 'Carrots'
    Lists = 'Lists'
    Costs = 'Costs'
    Fertilizer = 'Fertilizer'
    Mazes = 'Mazes'
    Debug = 'Debug'
    Debug_2 = 'Debug_2'
    Benchmark = 'Benchmark'
    Grass = 'Grass'
    Multi_Trade = 'Multi_Trade'
    Auto_Unlock = 'Auto_Unlock'
    Polyculture = 'Polyculture'
    Sunflowers = 'Sunflowers'
    Leaderboard = 'Leaderboard'
    Dictionaries = 'Dictionaries'
    Utilities = 'Utilities'
    Cactus = 'Cactus'
    Dinosaurs = 'Dinosaurs'

# Hat names, matching the in-game hat objects (tfwr_docs/hats/). change_hat()
# accepts any of these.
class Hats:
    Bamboo_Hat = 'Bamboo_Hat'
    Brown_Hat = 'Brown_Hat'
    Bucket = 'Bucket'
    Cactus_Hat = 'Cactus_Hat'
    Carrot_Hat = 'Carrot_Hat'
    Coal_Hat = 'Coal_Hat'
    Dinosaur_Hat = 'Dinosaur_Hat'
    Dynamite_Hat = 'Dynamite_Hat'
    Explosive_Drill = 'Explosive_Drill'
    Golden_Cactus_Hat = 'Golden_Cactus_Hat'
    Golden_Carrot_Hat = 'Golden_Carrot_Hat'
    Golden_Gold_Hat = 'Golden_Gold_Hat'
    Golden_Pumpkin_Hat = 'Golden_Pumpkin_Hat'
    Golden_Sunflower_Hat = 'Golden_Sunflower_Hat'
    Golden_Tree_Hat = 'Golden_Tree_Hat'
    Gold_Hat = 'Gold_Hat'
    Gold_Trophy_Hat = 'Gold_Trophy_Hat'
    Gray_Hat = 'Gray_Hat'
    Green_Hat = 'Green_Hat'
    Interndotgif = 'Interndotgif'
    Low_Orbit_Potato = 'Low_Orbit_Potato'
    Mining_Hat = 'Mining_Hat'
    Mushroom_Hat = 'Mushroom_Hat'
    Olexas_Hood = 'Olexas_Hood'
    Pumpkin_Hat = 'Pumpkin_Hat'
    Purple_Hat = 'Purple_Hat'
    Quartz_Hat = 'Quartz_Hat'
    Rice_Hat = 'Rice_Hat'
    Silver_Trophy_Hat = 'Silver_Trophy_Hat'
    Straw_Hat = 'Straw_Hat'
    Sunflower_Hat = 'Sunflower_Hat'
    The_Farmers_Remains = 'The_Farmers_Remains'
    Top_Hat = 'Top_Hat'
    Traffic_Cone = 'Traffic_Cone'
    Traffic_Cone_Stack = 'Traffic_Cone_Stack'
    Tree_Hat = 'Tree_Hat'
    Wizard_Hat = 'Wizard_Hat'
    Wood_Trophy_Hat = 'Wood_Trophy_Hat'

# Direction instances
North = North()
East = East()
South = South()
West = West()

# A pristine, untiled board. Uses builtins.range so board creation never
# charges the tick wrappers defined below.
# Grassland regrows Grass on its own, one plant per GRASS_GROW_TICKS ticks,
# whether or not anyone planted it. Soil never grows grass.
GRASS_GROW_TICKS = 10

def _fresh_growth_due():
    """Tick at which each empty Grassland cell grows Grass. Cells not on the
    schedule (Soil, occupied cells) are tracked outside this table, so a due
    check only ever looks at cells that can actually grow."""
    return [[_ticks + GRASS_GROW_TICKS for _ in builtins.range(_board_size)]
            for _ in builtins.range(_board_size)]

def _fresh_board():
    return [[{'ground': Grounds.Grassland, 'entity': None, 'water_level': 0.0,
              'fertiliser_level': 0.0, 'growth': 0.0} for _ in builtins.range(_board_size)]
            for _ in builtins.range(_board_size)]

# Initialize board
_board = _fresh_board()
_growth_due = _fresh_growth_due()

def _growth_floor():
    """Lowest scheduled growth tick across the board, or None when nothing is
    scheduled. Cheap to maintain alongside the schedule; lets _settle_growth()
    bail out without looking at a single cell for most ticks."""
    best = None
    for row in _growth_due:
        for due in row:
            if due is not None and (best is None or due < best):
                best = due
    return best

_next_growth_tick = _growth_floor()

def _settle_growth():
    """Apply every grass growth that has come due since the last check.
    Growth happens lazily at read time because ticks only advance when an
    action costs them; there is no game loop to grow it in."""
    global _next_growth_tick
    if _next_growth_tick is None or _ticks < _next_growth_tick:
        return
    for y in builtins.range(_board_size):
        row = _board[y]
        due_row = _growth_due[y]
        for x in builtins.range(_board_size):
            cell = row[x]
            due = due_row[x]
            if due is None or _ticks < due or cell['entity'] is not None:
                continue
            if cell['ground'] == Grounds.Grassland:
                cell['entity'] = Entities.Grass
                due_row[x] = _ticks + GRASS_GROW_TICKS
            else:
                # Soil: off the schedule until it becomes Grassland again.
                due_row[x] = None
    _next_growth_tick = _growth_floor()

def _schedule_growth(cell, x, y):
    """(Re)start the regrow timer for a cell that just became empty grassland."""
    _growth_due[y][x] = None if cell['ground'] != Grounds.Grassland else _ticks + GRASS_GROW_TICKS

# API Functions

def move(direction):
    global _drone_pos_x, _drone_pos_y
    success = True
    new_x = _drone_pos_x
    new_y = _drone_pos_y
    if direction == North:
        new_y += 1
    elif direction == South:
        new_y -= 1
    elif direction == East:
        new_x += 1
    elif direction == West:
        new_x -= 1
    else:
        success = False
    if success:
        # World wraps
        _drone_pos_x = new_x % _board_size
        _drone_pos_y = new_y % _board_size
    _add_ticks(200, success)
    return success

def can_move(direction):
    _add_ticks(1)
    return True

def get_pos_x():
    _add_ticks(1)
    return _drone_pos_x

def get_pos_y():
    _add_ticks(1)
    return _drone_pos_y

def get_world_size():
    _add_ticks(1)
    return _world_size

def get_entity_type():
    _add_ticks(1)
    _settle_growth()
    return _board[_drone_pos_y][_drone_pos_x]['entity']

def get_ground_type():
    _add_ticks(1)
    return _board[_drone_pos_y][_drone_pos_x]['ground']

def get_water():
    _add_ticks(1)
    return _water_level

def measure(direction=None):
    _add_ticks(1)
    return None

# What each entity yields when harvested, added to the simulation inventory
_HARVEST_ITEMS = {
    Entities.Grass: Items.Hay,
    Entities.Carrots: Items.Carrot,
    Entities.Pumpkin: Items.Pumpkin,
    Entities.Cactus: Items.Cactus,
}

def harvest():
    # Settle first: grass may have regrown here since the last look.
    _settle_growth()
    cell = _board[_drone_pos_y][_drone_pos_x]
    success = cell['entity'] is not None
    _add_ticks(200, success)
    if success:
        item = _HARVEST_ITEMS.get(cell['entity'])
        if item:
            _inventory[item] = _inventory.get(item, 0) + 1
        cell['entity'] = None
        # Grassland regrows by itself; the timer starts from this harvest.
        _schedule_growth(cell, _drone_pos_x, _drone_pos_y)
    return success

def can_harvest():
    _add_ticks(1)
    _settle_growth()
    return _board[_drone_pos_y][_drone_pos_x]['entity'] is not None

def plant(entity):
    _settle_growth()
    success = True
    _add_ticks(200, success)
    _board[_drone_pos_y][_drone_pos_x]['entity'] = entity
    return success

def till():
    _add_ticks(200)
    cell = _board[_drone_pos_y][_drone_pos_x]
    if cell['ground'] == Grounds.Grassland:
        cell['ground'] = Grounds.Soil
    else:
        cell['ground'] = Grounds.Grassland
    _schedule_growth(cell, _drone_pos_x, _drone_pos_y)
    return None

def swap(direction):
    _add_ticks(200, True)
    return True

def use_item(item, n=1):
    have = _inventory.get(item, 0)
    success = have >= n and n > 0
    _add_ticks(200, success)
    if success:
        _inventory[item] = have - n
    return success

def get_companion():
    _add_ticks(1)
    return None

def num_items(item):
    _add_ticks(1)
    return _inventory.get(item, 0)

def get_cost(thing):
    _add_ticks(1)
    return {}

def unlock(unlock):
    _add_ticks(200, True)
    # Keys are lowercased so research purchases (catalog ids like "loops")
    # match the script-side names (Unlocks.Loops) case-insensitively.
    _unlocked[builtins.str(unlock).lower()] = True
    return True

def num_unlocked(thing):
    _add_ticks(1)
    return 1 if builtins.str(thing).lower() in _unlocked else 0

def leaderboard_run(leaderboard, file_name, speedup):
    _add_ticks(200)
    return None

def simulate(filename, sim_unlocks, sim_items, sim_globals, seed, speedup):
    _add_ticks(200)
    return 0.0

def get_time():
    _add_ticks(0)
    return 0.0

def get_tick_count():
    _add_ticks(0)
    return _ticks

def print(*args):
    _add_animation('print')
    return builtins.print(*args)

def quick_print(*args):
    _add_ticks(0)
    return builtins.print(*args)

def random():
    _add_ticks(1)
    import random as r
    return r.random()

# Built-in wrappers with tick costs. These names shadow the real builtins, so
# they delegate through the `builtins` module rather than the `__builtins__`
# global, which CPython exposes as a dict but Pyodide exposes as a module.
def len(x):
    _add_ticks(1)
    return builtins.len(x)

def range(start, stop=None, step=None):
    _add_ticks(1)
    if stop is None:
        return builtins.range(start)
    if step is None:
        return builtins.range(start, stop)
    return builtins.range(start, stop, step)

def str(obj):
    _add_ticks(1)
    return builtins.str(obj)

def abs(x):
    _add_ticks(1)
    return builtins.abs(x)

def min(*args):
    _add_ticks(builtins.len(args))
    return builtins.min(*args)

def max(*args):
    _add_ticks(builtins.len(args))
    return builtins.max(*args)

def set_execution_speed(speed):
    _add_ticks(200)
    return None

def set_world_size(size):
    _add_ticks(200)
    global _world_size
    _world_size = size
    return None

def clear():
    _add_ticks(200)
    global _drone_pos_x, _drone_pos_y, _board, _growth_due, _next_growth_tick
    _drone_pos_x = 0
    _drone_pos_y = 0
    _board = _fresh_board()
    _growth_due = _fresh_growth_due()
    _next_growth_tick = _growth_floor()
    return None

def change_hat(hat):
    _add_ticks(200)
    return None

def do_a_flip():
    _add_animation('flip')
    return None

def pet_the_piggy():
    # Nonfunctional stub: Piggy is a pet, not an item
    # _add_animation('pet')
    return None

def get_animation_count():
    return _animation_count

def get_animation_log():
    return _animations

def get_board_snapshot():
    _add_ticks(0)
    _settle_growth()
    # Return serializable snapshot
    return [[{'ground': cell['ground'], 'entity': cell['entity'], 'water_level': cell['water_level'], 'fertiliser_level': cell['fertiliser_level'], 'growth': cell['growth']} for cell in row] for row in _board]

def get_board_json():
    _add_ticks(0)
    _settle_growth()
    return json.dumps([ [ {'ground': cell['ground'], 'entity': cell['entity'], 'water_level': cell['water_level'], 'fertiliser_level': cell['fertiliser_level'], 'growth': cell['growth']} for cell in row ] for row in _board ])

def get_board_size():
    _add_ticks(0)
    return _board_size

def get_drone_position():
    _add_ticks(0)
    return (_drone_pos_x, _drone_pos_y)

def get_inventory_json():
    _add_ticks(0)
    return json.dumps(_inventory)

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

_prefill_items = {}

# Every item the game knows about, so the UI can list items the drone is not
# carrying. Matches the canonical names __set_prefill_items__ resolves to.
__item_names__ = builtins.list(v for k, v in Items.__dict__.items() if not k.startswith('_'))

def __set_prefill_items__(items):
    """Prefill the simulation inventory from a {item: amount} dict.
    Item names are matched case-insensitively against Items. Raises
    ValueError for unknown items or bad amounts. Free of tick cost.
    Returns the resolved {canonical_item: amount} mapping."""
    global _prefill_items, _inventory
    valid = {k.lower(): v for k, v in Items.__dict__.items() if not k.startswith('_')}
    resolved = {}
    for key, amount in items.items():
        canonical = valid.get(builtins.str(key).lower())
        if canonical is None:
            raise ValueError('Unknown item "%s" in prefill comment' % key)
        if isinstance(amount, bool) or not isinstance(amount, int) or amount < 0:
            raise ValueError('Bad amount for item "%s": %r' % (key, amount))
        resolved[canonical] = resolved.get(canonical, 0) + amount
    _prefill_items = resolved
    _inventory = dict(resolved)
    return dict(resolved)

def __apply_unlocks__(ids):
    """Host-only helper. Replaces the unlocked set, e.g. with the research
    tree purchases the UI keeps between runs. Called right after __reset__,
    like __set_prefill_items__. Free of tick cost."""
    global _unlocked
    _unlocked = {builtins.str(i).lower(): True for i in ids}
    return dict(_unlocked)

def _board_payload():
    """The board as a plain list of rows, bottom row first."""
    return [builtins.list(row) for row in _board]

def _state_dict():
    """The whole simulation state in plain JSON-safe types. Costs no ticks,
    unlike the drone getters a UI snapshot would otherwise have to pay for."""
    _settle_growth()
    return {
        'ticks': _ticks,
        'posX': _drone_pos_x,
        'posY': _drone_pos_y,
        'boardSize': _board_size,
        'board': _board_payload(),
        'inventory': dict(_inventory),
        'animations': builtins.list(_animations),
        'unlocked': builtins.list(_unlocked),
    }

def __state_json__():
    """Host-only helper. The simulation state as JSON."""
    return json.dumps(_state_dict())

def __run_stepped__(code):
    """Host-only helper. Runs `code` one top-level statement at a time and
    returns {'journal': [...], 'error': None | traceback}.

    Stepping does not need a board dump per tick: ticks only advance in whole
    action costs, and the only cell that can ever change is the one under the
    drone. So one small record per statement - position, that cell, inventory
    and tick total - captures every state transition the run can produce, and
    reading the journal once at the end keeps the run as fast as a plain exec.
    """
    import ast
    import traceback

    try:
        body = ast.parse(code).body
    except SyntaxError:
        return json.dumps({'journal': [], 'error': traceback.format_exc(), **_state_dict()})

    journal = []
    error = None
    for index, node in builtins.enumerate(body):
        step = compile(ast.Module(body=[node], type_ignores=[]), '<step>', 'exec')
        try:
            exec(step, globals())
        except Exception:
            error = traceback.format_exc()
        _settle_growth()
        cell = _board[_drone_pos_y][_drone_pos_x]
        journal.append({
            'index': index,
            'code': ast.unparse(node),
            'ticks': _ticks,
            'x': _drone_pos_x,
            'y': _drone_pos_y,
            'cell': dict(cell),
            'inventory': dict(_inventory),
            'error': error,
        })
        if error is not None:
            break
    return json.dumps({'journal': journal, 'error': error, **_state_dict()})

def __reset__():
    """Reset all simulation state to a fresh run.

    Also drops names the previous run introduced, so scripts cannot leak state
    into each other.
    """
    global _ticks, _animations, _animation_count, _drone_pos_x, _drone_pos_y
    global _board, _water_level, _inventory, _unlocked, _power_level
    global _prefill_items, _growth_due, _next_growth_tick
    # `__tfwr_*` names are the host's channel to the engine and are set before
    # this runs, so reset must keep them. Everything else not defined by the
    # engine itself came from the previous run and gets dropped.
    protected = {'js', 'pyodide'}
    for name in [k for k in globals()
                 if k not in __engine_names__ and k not in protected
                 and not k.startswith('__tfwr_')
                 and not (k.startswith('__') and k.endswith('__'))]:
        del globals()[name]
    _ticks = 0
    _animations = []
    _animation_count = 0
    _drone_pos_x = 0
    _drone_pos_y = 0
    _board = _fresh_board()
    _growth_due = _fresh_growth_due()
    _next_growth_tick = _growth_floor()
    _water_level = 0.5
    # The host always calls __set_prefill_items__ right after a reset, so reset
    # leaves the inventory empty instead of carrying the previous run's items
    # over. That way a rejected prefill cannot leak old inventory either.
    _prefill_items = {}
    _inventory = {}
    _unlocked = {}
    _power_level = 0
    return None

# Interactive debugging: one session at a time, stepping through the script's
# top-level statements (the same granularity __run_stepped__ journals) so the
# UI can execute the program step by step and show the script's variables
# after every step. The host resets the engine and applies the prefill before
# calling __debug_start__, exactly like it does for a plain run.

_debug_session = None

def _debug_vars():
    """The script's own variables as JSON-safe {name: value} pairs: everything
    the run has defined beyond the engine API, host channels and dunder names -
    the same set __reset__ drops between runs. Values that are not JSON
    representable fall back to their repr so the list never fails to build."""
    import types
    out = {}
    for name, value in globals().items():
        if name in __engine_names__ or name in ('js', 'pyodide') or name.startswith('__'):
            continue
        if builtins.callable(value) or isinstance(value, types.ModuleType):
            continue
        try:
            json.dumps(value)
        except (TypeError, ValueError):
            out[name] = repr(value)
        else:
            out[name] = value
    return out

def __debug_start__(code):
    """Host-only helper. Parses `code` into top-level statements and opens a
    debug session. Returns {'ok', 'total', 'error', ...state}: `total` is the
    number of statements to step through, `error` a traceback for a syntax
    error (which leaves no session open), and the state is the fresh engine
    the caller reset and prefilled before this call."""
    global _debug_session
    import ast
    import traceback
    _debug_session = None
    try:
        body = ast.parse(code).body
    except SyntaxError:
        return json.dumps({'ok': False, 'total': 0, 'error': traceback.format_exc(), **_state_dict()})
    _debug_session = {'body': body, 'index': 0, 'error': None}
    return json.dumps({'ok': True, 'total': len(body), 'error': None, **_state_dict()})

def __debug_step__():
    """Host-only helper. Executes the next statement of the open debug session
    and returns one JSON snapshot: {'done', 'index', 'entry', 'vars', 'error',
    ...state}. `entry` is the journal record for the statement that just ran
    (null once the script is exhausted or a previous step failed), `vars`
    lists every script variable after the step, and the state carries the
    board so the UI can sync with the run. Like a stepped run, an error stops
    the session: further steps report `done` without executing anything."""
    session = _debug_session
    if session is None:
        return json.dumps({'done': True, 'index': None, 'entry': None, 'vars': _debug_vars(), 'error': None, **_state_dict()})
    import ast
    import traceback
    body = session['body']
    index = session['index']
    entry = None
    error = session['error']
    if index < len(body) and error is None:
        node = body[index]
        session['index'] = index + 1
        step = compile(ast.Module(body=[node], type_ignores=[]), '<step>', 'exec')
        try:
            exec(step, globals())
        except Exception:
            error = session['error'] = traceback.format_exc()
        _settle_growth()
        cell = _board[_drone_pos_y][_drone_pos_x]
        entry = {
            'index': index,
            'code': ast.unparse(node),
            'ticks': _ticks,
            'x': _drone_pos_x,
            'y': _drone_pos_y,
            'cell': dict(cell),
            'inventory': dict(_inventory),
            'error': error,
        }
    done = error is not None or session['index'] >= len(body)
    return json.dumps({'done': done, 'index': entry['index'] if entry else None, 'entry': entry, 'vars': _debug_vars(), 'error': error, **_state_dict()})

# Names the engine itself defines. __reset__ removes everything else so one
# run cannot leak variables into the next.
__engine_names__ = builtins.set(globals())

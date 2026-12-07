# ---------------------------------------------------------------------------
# Host bridge: prefill items, unlock injection, state snapshots, stepped runs
# and the debug session - everything the TypeScript runner drives. The file
# ends with __engine_names__, the snapshot __reset__ protects between runs.
# ---------------------------------------------------------------------------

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

def _tfwr_run(source):
    """Host-only helper. The plain run: compiles `source` into the scheduler
    program and drives it to completion, draining queued drones at every yield
    point. User exceptions propagate to the caller (Pyodide turns them into
    the JS error the runner describes), like a bare `exec` would."""
    program, _codes = _tfwr_start(source)
    exec(program, globals())
    gen = globals()['<module>']()
    for _token in gen:
        _drain_drones()
    _drain_drones()

def __run_stepped__(code):
    """Host-only helper. Runs `code` one top-level statement at a time and
    returns {'journal': [...], 'error': None | traceback}.

    The transformed program yields a `_Mark` after every original statement,
    so one journal record per statement falls out of the token stream; the
    record's `code` comes from the pristine unparse taken before the transform
    touched the tree. Stepping does not need a board dump per tick: ticks only
    advance in whole action costs, and the only cell that can ever change is
    the one under the drone. So one small record per statement - position,
    that cell, inventory and tick total - captures every state transition the
    run can produce, and reading the journal once at the end keeps the run as
    fast as a plain exec.
    """
    try:
        program, codes = _tfwr_start(code)
    except SyntaxError:
        return json.dumps({'journal': [], 'error': traceback.format_exc(), **_state_dict()})
    exec(program, globals())
    gen = globals()['<module>']()

    journal = []
    error = None
    index = 0

    def _record(i, err):
        _settle_growth()
        cell = _board[_drone_pos_y][_drone_pos_x]
        journal.append({
            'index': i,
            'code': codes[i],
            'ticks': _ticks,
            'x': _drone_pos_x,
            'y': _drone_pos_y,
            'cell': dict(cell),
            'inventory': dict(_inventory),
            'error': err,
        })

    while True:
        try:
            token = next(gen)
            if isinstance(token, _Mark):
                _record(token.index, None)
                index = token.index + 1
            # Every yield point is a scheduler tick: queued drones take their
            # turn. A drone error surfaces here too and stops the run.
            _drain_drones()
        except StopIteration:
            # Main is done: drones spawned before the script ended still do
            # their work before the run's state is read.
            _drain_drones()
            break
        except Exception:
            # Journal the failure from the pending index (clamped: a drone
            # error at the final yield point lands after the last mark), then
            # stop - like the old per-statement loop did on its first failure.
            # Queued drones stay parked.
            error = traceback.format_exc()
            _record(builtins.min(index, builtins.len(codes) - 1), error)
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
    global _debug_session
    # `__tfwr_*` names are the host's channel to the engine and are set before
    # this runs, so reset must keep them. Everything else not defined by the
    # engine itself came from the previous run and gets dropped.
    protected = {'js', 'pyodide'}
    for name in [k for k in globals()
                 if k not in __engine_names__ and k not in protected
                 and not k.startswith('__tfwr_')
                 and not (k.startswith('__') and k.endswith('__'))]:
        del globals()[name]
    _debug_session = None
    _reset_drones()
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
    """Host-only helper. Parses `code` into the scheduler program and opens a
    debug session. Returns {'ok', 'total', 'error', ...state}: `total` is the
    number of statements to step through, `error` a traceback for a syntax
    error (which leaves no session open), and the state is the fresh engine
    the caller reset and prefilled before this call."""
    global _debug_session
    _debug_session = None
    try:
        program, codes = _tfwr_start(code)
    except SyntaxError:
        return json.dumps({'ok': False, 'total': 0, 'error': traceback.format_exc(), **_state_dict()})
    exec(program, globals())
    _debug_session = {'gen': globals()['<module>'](), 'codes': codes, 'index': 0, 'error': None, 'done': False}
    return json.dumps({'ok': True, 'total': builtins.len(codes), 'error': None, **_state_dict()})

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
    codes = session['codes']
    index = session['index']
    entry = None
    error = session['error']
    if error is None and not session['done'] and index < builtins.len(codes):
        mark = None
        while True:
            try:
                token = next(session['gen'])
            except StopIteration:
                # The script ended before reaching its next mark (a top-level
                # return, say): the session is simply done.
                session['done'] = True
                break
            except Exception:
                error = session['error'] = traceback.format_exc()
                break
            if isinstance(token, _Mark):
                mark = token
                break
            # Fairness yield inside a loop: same scheduler tick as a stepped
            # run gets, drones included.
            _drain_drones()
        if error is not None:
            _settle_growth()
            cell = _board[_drone_pos_y][_drone_pos_x]
            entry = {
                'index': index,
                'code': codes[index],
                'ticks': _ticks,
                'x': _drone_pos_x,
                'y': _drone_pos_y,
                'cell': dict(cell),
                'inventory': dict(_inventory),
                'error': error,
            }
        elif mark is not None:
            session['index'] = mark.index + 1
            _settle_growth()
            cell = _board[_drone_pos_y][_drone_pos_x]
            entry = {
                'index': mark.index,
                'code': codes[mark.index],
                'ticks': _ticks,
                'x': _drone_pos_x,
                'y': _drone_pos_y,
                'cell': dict(cell),
                'inventory': dict(_inventory),
                'error': None,
            }
            _drain_drones()
    done = error is not None or session['done'] or session['index'] >= builtins.len(codes)
    return json.dumps({'done': done, 'index': entry['index'] if entry else None, 'entry': entry, 'vars': _debug_vars(), 'error': error, **_state_dict()})

# Names the engine itself defines. __reset__ removes everything else so one
# run cannot leak variables into the next.
__engine_names__ = builtins.set(globals())

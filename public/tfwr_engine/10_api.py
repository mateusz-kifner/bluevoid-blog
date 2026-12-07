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

# Multi-drone API. The scheduling machinery lives in 20_drones.py; names
# resolve at call time, so it is fine that this part runs before it.
def spawn_drone(function, *args):
    # 200 ticks when a drone spawned, 1 when the farm was already full.
    drone = _spawn_drone(function, args)
    _add_ticks(200, drone is not None)
    return drone

def wait_for(drone):
    # The 1 tick for the wait itself is charged inside _wait_for; driving a
    # queued drone charges the drone's own API calls, like the game does.
    return _wait_for(drone)

def has_finished(drone):
    _add_ticks(1)
    return _has_finished(drone)

def num_drones():
    _add_ticks(1)
    return _num_live_drones()

def max_drones():
    _add_ticks(1)
    return _MAX_DRONES

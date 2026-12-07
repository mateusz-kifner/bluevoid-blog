"""
TFWR API stubs for The Farmer Was Replaced base game
Tracks ticks and drone state, animations

The engine ships as ordered parts in public/tfwr_engine/, exec'd into one
shared Pyodide namespace in this order (see app/utils/tfwr-engine.ts):

  00_state.py   globals, constants, board setup and grass growth
  10_api.py     the game API user scripts call
  20_drones.py  multi-drone scheduler scaffolding
  30_host.py    prefill, unlock injection, state snapshots, stepped runs,
                reset and the debug session

Parts run against the globals of the ones before; names resolve at call
time, so only top-level statements depend on the order.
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

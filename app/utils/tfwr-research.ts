/**
 * Research tree ("unlocks") data for the TFWR simulator.
 *
 * Extracted from the official in-game documentation mirrored in `tfwr_docs/unlocks/`
 * (see `tfwr_docs/SOURCES.md`). Every entry carries the game's stored initial unlock
 * cost. The game does not publish the formula for upgrade costs, so this simulator
 * sells each entry once at its stored base cost.
 */

export interface ResearchCost {
  /** Canonical engine item name, e.g. `Hay`. */
  item: string
  amount: number
}

export interface ResearchEntry {
  /** Tech tree id; matches the docs file name. */
  id: string
  title: string
  description: string
  /** True for Underground/DLC content. */
  dlc: boolean
  /** Id of the entry that must be unlocked first; null for roots. */
  parent: string | null
  /** Maximum level in the game; the simulator sells the base level only. */
  maxLevel: number
  costs: ResearchCost[]
  /** Engine functions or items the unlock enables in the real game. */
  unlocks: string[]
}

export const RESEARCH_ENTRIES: ResearchEntry[] = [
  { id: 'auto_unlock', title: 'Auto Unlock', description: 'Automatically unlock things. `unlock(Unlocks.Megafarm)`', dlc: false, parent: 'costs', maxLevel: 1, costs: [{ item: 'Pumpkin', amount: 5000 }], unlocks: ['Unlocks', 'unlock', 'num_unlocked'] },
  { id: 'bamboo', title: 'Bamboo', description: 'Plant bamboo and watch it grow. `plant(Entities.Bamboo)`', dlc: true, parent: 'rice', maxLevel: 8, costs: [{ item: 'Rice', amount: 50 }], unlocks: ['bamboo', 'measure', 'hover', 'get_hover'] },
  { id: 'cactus', title: 'Cactus', description: 'Cactus! `plant(Entities.Cactus)`', dlc: false, parent: 'pumpkins', maxLevel: 6, costs: [{ item: 'Pumpkin', amount: 5000 }], unlocks: ['swap', 'cactus_seed', 'measure'] },
  { id: 'carrots', title: 'Carrots', description: 'Till the soil and plant carrots.', dlc: false, parent: 'plant', maxLevel: 10, costs: [{ item: 'Wood', amount: 50 }], unlocks: ['carrot', 'till', 'can_trade', 'trade', 'Items', 'carrot_seed'] },
  { id: 'coal', title: 'Coal', description: 'Coal deposits spawn underground.', dlc: true, parent: 'mining', maxLevel: 5, costs: [{ item: 'Block', amount: 20 }], unlocks: [] },
  { id: 'costs', title: 'Costs', description: 'Allows access to the cost of things.', dlc: false, parent: 'dictionaries', maxLevel: 1, costs: [{ item: 'Pumpkin', amount: 2500 }], unlocks: ['get_cost', 'Unlocks'] },
  { id: 'debug', title: 'Debug', description: 'Tools to help with debugging programs. `print("hi")`', dlc: false, parent: 'plant', maxLevel: 1, costs: [{ item: 'Hay', amount: 50 }, { item: 'Wood', amount: 50 }], unlocks: ['print', 'quick_print', 'Unlocks', 'str', 'output'] },
  { id: 'debug_2', title: 'Debug_2', description: 'Functions to temporarily slow down the execution and make the farm smaller.', dlc: false, parent: 'debug', maxLevel: 1, costs: [{ item: 'Gold', amount: 500 }], unlocks: ['set_execution_speed', 'set_world_size', 'debug2'] },
  { id: 'debug_place', title: 'Colorful Blocks', description: 'Place colorful blocks. `place(Grounds.Block_Blue)`', dlc: true, parent: 'bamboo', maxLevel: 1, costs: [{ item: 'Bamboo', amount: 1200 }], unlocks: ['place', 'Grounds', 'num_items', 'None', 'block_red', 'block_green', 'block_blue'] },
  {
    id: 'dictionaries',
    title: 'Dictionaries',
    description: 'Get access to dictionaries and sets. `right_of = {North:East, East:South, South:West, West:North}`',
    dlc: false,
    parent: 'lists',
    maxLevel: 1,
    costs: [{ item: 'Pumpkin', amount: 2500 }],
    unlocks: ['dicts', 'sets', 'add', 'dict', 'set'],
  },
  { id: 'dinosaurs', title: 'Dinosaurs', description: 'Majestic ancient creatures.', dlc: false, parent: 'cactus', maxLevel: 6, costs: [{ item: 'Cactus', amount: 2000 }], unlocks: ['dinosaur', 'egg', 'bone', 'change_hat', 'hats', 'dinosaur_hat', 'apple', 'can_move'] },
  { id: 'dynamite', title: 'Dynamite', description: 'Find and use dynamite to blow stuff up.', dlc: true, parent: 'mushrooms', maxLevel: 5, costs: [{ item: 'Mushroom', amount: 80 }, { item: 'Gold', amount: 4000 }], unlocks: ['dynamite', 'dynamite_ground', 'soot'] },
  { id: 'expand', title: 'Expand', description: 'Expands the farm land and unlocks movement.', dlc: false, parent: 'speed', maxLevel: 9, costs: [{ item: 'Hay', amount: 30 }], unlocks: ['move', 'North', 'South', 'East', 'West', 'expand_1', '2for', '2range', '2get_world_size', '2expand_2'] },
  { id: 'explosive_drill', title: 'Explosive Drill', description: 'The most powerful drill.', dlc: true, parent: 'dynamite', maxLevel: 1, costs: [{ item: 'Dynamite', amount: 12000000 }, { item: 'Mushroom', amount: 120000 }], unlocks: ['explosive_drill'] },
  { id: 'fertilizer', title: 'Fertilizer', description: 'Grow plants instantly. `use_item(Items.Fertilizer)`', dlc: false, parent: 'watering', maxLevel: 4, costs: [{ item: 'Wood', amount: 500 }], unlocks: ['use_item', 'weird_substance'] },
  { id: 'functions', title: 'Functions', description: 'Define your own functions.', dlc: false, parent: 'variables', maxLevel: 1, costs: [{ item: 'Carrot', amount: 40 }], unlocks: ['functions', 'def', 'return', 'global', 'tuples', 'scopes'] },
  { id: 'grass', title: 'Grass', description: 'Increases the yield of grass.', dlc: false, parent: 'loops', maxLevel: 10, costs: [{ item: 'Hay', amount: 100 }], unlocks: [] },
  { id: 'hats', title: 'Hats', description: 'Hats for your drone. `change_hat(Hats.Green_Hat)`', dlc: false, parent: 'loops', maxLevel: 1, costs: [{ item: 'Hay', amount: 50 }], unlocks: ['change_hat', 'gray_hat', 'purple_hat', 'green_hat', 'brown_hat'] },
  { id: 'import', title: 'Import', description: 'Import things from other files.', dlc: false, parent: 'functions', maxLevel: 1, costs: [{ item: 'Carrot', amount: 80 }], unlocks: ['from'] },
  { id: 'iron', title: 'Iron', description: 'Iron ore veins spawn underground.', dlc: true, parent: 'coal', maxLevel: 5, costs: [{ item: 'Block', amount: 90 }], unlocks: [] },
  { id: 'jump', title: 'Jump', description: 'Allows your drone to jump downward.', dlc: true, parent: 'coal', maxLevel: 1, costs: [{ item: 'Iron', amount: 5 }, { item: 'Coal', amount: 30 }], unlocks: ['Unlocks'] },
  {
    id: 'leaderboard',
    title: 'Leaderboard',
    description: 'Enter the leaderboard for the fastest times. `leaderboard_run(Leaderboards.Hay, "hay_file", speedup)`',
    dlc: false,
    parent: 'simulation',
    maxLevel: 1,
    costs: [{ item: 'Gold', amount: 1000000 }, { item: 'Bone', amount: 2000000 }],
    unlocks: ['leaderboard_run', 'Leaderboards'],
  },
  { id: 'lists', title: 'Lists', description: 'Use lists to store lots of values.', dlc: false, parent: 'variables', maxLevel: 1, costs: [{ item: 'Carrot', amount: 500 }], unlocks: ['append', 'remove', 'pop', 'insert', 'len', 'list'] },
  { id: 'loops', title: 'Loops', description: 'Unlocks a simple while loop.', dlc: false, parent: null, maxLevel: 1, costs: [{ item: 'Hay', amount: 5 }], unlocks: ['while', 'True', 'False', 'break', 'continue'] },
  { id: 'mazes', title: 'Mazes', description: 'A maze with a treasure in the middle.', dlc: false, parent: 'fertilizer', maxLevel: 6, costs: [{ item: 'Weird_Substance', amount: 1000 }], unlocks: ['hedge', 'treasure', 'gold', 'measure', 'can_move'] },
  { id: 'megafarm', title: 'Megafarm', description: 'More drones! `spawn_drone(task)`', dlc: false, parent: 'mazes', maxLevel: 5, costs: [{ item: 'Gold', amount: 2000 }], unlocks: ['get_drone_id', 'num_drones', 'max_drones', 'wait_for', 'spawn_drone', 'has_finished'] },
  { id: 'mining', title: 'Mining', description: 'Gives the drone a drill. And a mining hat. `dig()`', dlc: true, parent: 'expand', maxLevel: 8, costs: [{ item: 'Carrot', amount: 20 }], unlocks: ['dig', 'dirt', 'rock', 'mining_hat', 'block', 'limestone'] },
  { id: 'mushrooms', title: 'Mushroom', description: 'Find and harvest underground mushrooms by matching the mushroom type.', dlc: true, parent: 'quartz', maxLevel: 5, costs: [{ item: 'Quartz', amount: 60 }, { item: 'Pumpkin', amount: 100 }], unlocks: ['push', 'can_push', 'mushroom', 'measure', 'place'] },
  { id: 'operators', title: 'Operators', description: 'Arithmetic, comparison and logic operators.', dlc: false, parent: 'plant', maxLevel: 1, costs: [{ item: 'Hay', amount: 150 }, { item: 'Wood', amount: 10 }], unlocks: ['and', 'or', 'not'] },
  { id: 'ore_boost', title: 'Ore Boost', description: 'Doubles coal yield. Doubles iron and quartz vein size.', dlc: true, parent: 'quartz', maxLevel: 1, costs: [{ item: 'Coal', amount: 200 }, { item: 'Iron', amount: 100 }, { item: 'Quartz', amount: 20 }], unlocks: [] },
  { id: 'petrified_pumpkins', title: 'Petrified Pumpkins', description: 'Fossilized pumpkins spawn underground.', dlc: true, parent: 'rice', maxLevel: 7, costs: [{ item: 'Rice', amount: 50 }, { item: 'Iron', amount: 5 }], unlocks: ['pumpkin', 'petrified_pumpkin'] },
  { id: 'plant', title: 'Plant', description: 'Unlocks planting. `plant(Entities.Bush)`', dlc: false, parent: 'speed', maxLevel: 1, costs: [{ item: 'Hay', amount: 50 }], unlocks: ['wood', 'bush', 'Entities', 'clear'] },
  { id: 'polyculture', title: 'Polyculture', description: 'Use companion planting to increase the yield. `plant_type, (x, y) = get_companion()`', dlc: false, parent: 'pumpkins', maxLevel: 5, costs: [{ item: 'Pumpkin', amount: 3000 }], unlocks: ['get_companion'] },
  { id: 'prospecting', title: 'Iron Prospecting', description: 'Use coal to look for iron! `prospect_iron()`', dlc: true, parent: 'iron', maxLevel: 1, costs: [{ item: 'Coal', amount: 32 }], unlocks: ['prospect_iron'] },
  { id: 'pumpkins', title: 'Pumpkins', description: 'Pumpkins! `plant(Entities.Pumpkin)`', dlc: false, parent: 'trees', maxLevel: 10, costs: [{ item: 'Wood', amount: 500 }, { item: 'Carrot', amount: 200 }], unlocks: ['pumpkin', 'pumpkin_seed', 'dead_pumpkin'] },
  { id: 'pyramid', title: 'Pyramids', description: 'Ancient sandstone structures spawn underground.', dlc: true, parent: 'bamboo', maxLevel: 5, costs: [{ item: 'Bamboo', amount: 10000 }], unlocks: ['limestone', 'block', 'place', 'sand', 'Grounds'] },
  { id: 'quartz', title: 'Quartz', description: 'Quartz needles spawn underground.', dlc: true, parent: 'iron', maxLevel: 4, costs: [{ item: 'Iron', amount: 50 }], unlocks: ['prospect_quartz'] },
  { id: 'rice', title: 'Rice', description: 'It\'s just like wheat, if wheat grew on clay.', dlc: true, parent: 'mining', maxLevel: 8, costs: [{ item: 'Coal', amount: 10 }], unlocks: ['clay', 'dry_rice_terrace', 'rice_terrace'] },
  { id: 'senses', title: 'Senses', description: 'The drone can see what\'s under it and where it is.', dlc: false, parent: 'operators', maxLevel: 1, costs: [{ item: 'Hay', amount: 100 }], unlocks: ['get_entity_type', 'get_pos_x', 'get_pos_y', 'None', 'num_items', 'Items', 'num_unlocked', 'get_ground_type', 'Grounds'] },
  {
    id: 'simulation',
    title: 'Simulation',
    description: 'Test faster and under reproducible conditions. `run_time = simulate(filename, sim_unlocks, sim_items, sim_globals, seed, speedup)`',
    dlc: false,
    parent: 'timing',
    maxLevel: 1,
    costs: [{ item: 'Gold', amount: 5000 }],
    unlocks: ['simulate'],
  },
  { id: 'special_soils', title: 'Special Soils', description: 'Discover loam and perlite layers to boost plant yield.', dlc: true, parent: 'rice', maxLevel: 1, costs: [{ item: 'Rice', amount: 800 }, { item: 'Bamboo', amount: 1000 }], unlocks: ['loam', 'perlite'] },
  { id: 'speed', title: 'Speed', description: 'Increases the speed of both the drone and code execution.', dlc: false, parent: 'loops', maxLevel: 5, costs: [{ item: 'Hay', amount: 20 }], unlocks: ['can_harvest', 'if', 'else', 'elif'] },
  { id: 'sunflowers', title: 'Sunflowers', description: 'Sunflowers and Power. `plant(Entities.Sunflowers)`', dlc: false, parent: 'watering', maxLevel: 1, costs: [{ item: 'Carrot', amount: 500 }], unlocks: ['sunflower_seed', 'sunflower', 'power', 'get_active_power', 'measure'] },
  { id: 'the_farmers_remains', title: '?', description: '?????????', dlc: false, parent: 'dinosaurs', maxLevel: 1, costs: [{ item: 'Bone', amount: 8 }], unlocks: ['change_hat'] },
  { id: 'timing', title: 'Timing', description: 'It\'s about time! `passed_time = get_time()`', dlc: false, parent: 'debug', maxLevel: 1, costs: [{ item: 'Pumpkin', amount: 1000 }], unlocks: ['get_time', 'get_tick_count'] },
  { id: 'top_hat', title: 'Top Hat', description: 'A very fancy hat that only the best drones get to wear.', dlc: false, parent: 'mazes', maxLevel: 1, costs: [{ item: 'Gold', amount: 8 }, { item: 'Cactus', amount: 9 }, { item: 'Hay', amount: 9 }, { item: 'Carrot', amount: 9 }, { item: 'Wood', amount: 10 }], unlocks: ['change_hat'] },
  { id: 'treasure_map', title: 'Treasure Map', description: 'Hunt for treasure hidden deep below.', dlc: true, parent: 'iron', maxLevel: 5, costs: [{ item: 'Bamboo', amount: 40000 }], unlocks: ['treasure_map', 'basalt', 'treasure_path', 'treasure_goal', 'underground_treasure', 'measure'] },
  { id: 'trees', title: 'Trees', description: 'Unlocks trees. `plant(Entities.Trees)`', dlc: false, parent: 'carrots', maxLevel: 10, costs: [{ item: 'Wood', amount: 50 }, { item: 'Carrot', amount: 70 }], unlocks: ['tree'] },
  {
    id: 'underground_leaderboard',
    title: 'Underground Leaderboard',
    description: 'Enter the underground leaderboard for the fastest times. `leaderboard_run(Leaderboards.Rice, "rice_file", speedup)`',
    dlc: true,
    parent: 'dynamite',
    maxLevel: 1,
    costs: [{ item: 'Dynamite', amount: 20000 }, { item: 'Bamboo', amount: 200000 }],
    unlocks: ['leaderboard_run', 'Leaderboards'],
  },
  { id: 'underground_senses', title: 'Underground Senses', description: 'Drone sensors to interact with underground tiles', dlc: true, parent: 'mining', maxLevel: 1, costs: [{ item: 'Block', amount: 50 }], unlocks: ['get_ground_type', 'Grounds', 'get_pos_z', 'get_hardness', 'get_stability', 'num_unlocked', 'None'] },
  {
    id: 'utilities',
    title: 'Utilities',
    description: 'Unlocks the `min()`, `max()`, `abs()` and `random()` functions. `random_index = random() * len(list) // 1`',
    dlc: false,
    parent: 'functions',
    maxLevel: 1,
    costs: [{ item: 'Pumpkin', amount: 1000 }],
    unlocks: ['min', 'max', 'abs', 'random'],
  },
  { id: 'variables', title: 'Variables', description: 'Assign values to variables.', dlc: false, parent: 'operators', maxLevel: 1, costs: [{ item: 'Carrot', amount: 35 }], unlocks: [] },
  { id: 'watering', title: 'Watering', description: 'Water the plants to make them grow faster. `use_item(Items.Water)`', dlc: false, parent: 'carrots', maxLevel: 9, costs: [{ item: 'Wood', amount: 50 }], unlocks: ['water', 'use_item', 'get_water'] },
]

/** True when `inventory` covers every cost of the entry. */
export function canAffordResearch(costs: ResearchCost[], inventory: Record<string, number>): boolean {
  return costs.every(c => (inventory[c.item] ?? 0) >= c.amount)
}

/** Unlock ids from the engine arrive PascalCase (`Loops`); the catalog uses
 * snake_case ids, so comparisons go through this normalisation. */
export function normalizeUnlockId(id: string): string {
  return id.toLowerCase()
}

/**
 * Tile art shared by the 2D DOM map and the 3D WebGL map, so both views show
 * identical ground and entity textures for the same board data.
 */

/** Entity name -> texture URL. Unknown entities fall back to the seed sprite. */
export const ENTITY_TEXTURES: Record<string, string> = {
  'Grass': '/tfwr/grass1.svg',
  'Bush': '/tfwr/bush1.svg',
  'Tree': '/tfwr/oak.svg',
  'Carrots': '/tfwr/wheat1.svg',
  'Pumpkin': '/tfwr/wheat2.svg',
  'Sunflower': '/tfwr/wheat3.svg',
  'Cactus': '/tfwr/seed.svg',
  'Hedge': '/tfwr/bush2.svg',
  'Treasure': '/tfwr/diamond.svg',
  'Dinosaur': '/tfwr/seed.svg',
  'Dead_Pumpkin': '/tfwr/mushroom1.svg',
  'Apple': '/tfwr/seed.svg',
}

/** Ground name -> texture URL. Other grounds (or none) render as bare tile. */
export const GROUND_TEXTURES: Record<string, string> = {
  'Grassland': '/tfwr/grass3.svg',
  'Soil': '/tfwr/dirt.svg',
}

export const FALLBACK_ENTITY_TEXTURE = '/tfwr/seed.svg'

export function entityTexture(entity: string | null): string {
  if (!entity) return ''
  return ENTITY_TEXTURES[entity] || FALLBACK_ENTITY_TEXTURE
}

export function groundTexture(ground: string | null | undefined): string | null {
  if (!ground) return null
  return GROUND_TEXTURES[ground] ?? null
}
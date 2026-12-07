/**
 * Pure replay-window math for the TFWR map overlay.
 *
 * Everything here is framework-free so both the Vue composables and the node
 * test harness can exercise the exact same code path the UI runs.
 */
import type { TfwrStep } from './tfwr-runner.ts'

/** Cell size (px) shared by the board grid and the replay overlay. */
export const REPLAY_CELL_SIZE = 20

/** Trail length the replay starts with when a run finishes. */
export const REPLAY_WINDOW_SIZE_DEFAULT = 3

/** Action kinds the replay knows how to draw on the board. */
export type TfwrActionType =
  | 'move'
  | 'harvest'
  | 'plant'
  | 'till'
  | 'swap'
  | 'item'
  | 'unlock'
  | 'flip'
  | 'hat'
  | 'piggy'

/**
 * Maps a journal statement to the action it performs, or null for statements
 * that only read state (queries, prints, comparisons). Mirrors the API
 * surface of the TFWR engine (public/tfwr_engine/); matching is substring-based because a
 * top-level statement can nest calls (e.g. `if get_entity_type() == X: harvest()`).
 */
export function classifyTfwrAction(code: string): TfwrActionType | null {
  const c = code.toLowerCase()
  if (c.includes('move(')) return 'move'
  if (c.includes('harvest(')) return 'harvest'
  if (c.includes('plant(')) return 'plant'
  if (c.includes('till(')) return 'till'
  if (c.includes('swap(')) return 'swap'
  if (c.includes('use_item(')) return 'item'
  if (c.includes('unlock(')) return 'unlock'
  if (c.includes('do_a_flip(')) return 'flip'
  if (c.includes('change_hat(')) return 'hat'
  if (c.includes('pet_the_piggy(')) return 'piggy'
  return null
}

export interface ReplayPoint {
  x: number
  y: number
}

export interface ReplayMarker {
  /** Stable per-step key for list rendering. */
  key: string
  type: TfwrActionType
  x: number
  y: number
  /** 1 for the most recent occurrence of each action type, faded for older ones. */
  opacity: number
  /** Travel direction for movement markers; null when the drone did not move. */
  direction: 'up' | 'down' | 'left' | 'right' | null
}

/** First step index visible for a replay index and window size (window size 1 = current step only). */
export function replayWindowStart(index: number, windowSize: number): number {
  const size = Math.max(1, Math.floor(windowSize) || 1)
  return Math.max(0, index - (size - 1))
}

/** Last step index visible for a replay index; clamped to the journal. */
export function replayWindowEnd(index: number, stepsLength: number): number {
  return Math.max(0, Math.min(index, stepsLength - 1))
}

/** Board positions of every step in the trail window, oldest first. */
export function replayPathPoints(steps: TfwrStep[], index: number, windowSize: number): ReplayPoint[] {
  if (index < 0 || steps.length === 0) return []
  const points: ReplayPoint[] = []
  for (let i = replayWindowStart(index, windowSize); i <= replayWindowEnd(index, steps.length); i++) {
    const step = steps[i]
    if (step && typeof step.x === 'number' && typeof step.y === 'number') {
      points.push({ x: step.x, y: step.y })
    }
  }
  return points
}

/** How often the travel direction changed between consecutive path points. */
export function countDirectionChanges(points: ReplayPoint[]): number {
  if (points.length < 3) return 0
  let changes = 0
  let prevDx = 0
  let prevDy = 0
  let first = true
  for (let i = 1; i < points.length; i++) {
    const dx = points[i]!.x - points[i - 1]!.x
    const dy = points[i]!.y - points[i - 1]!.y
    if (!first && (dx !== prevDx || dy !== prevDy)) {
      changes += 1
    }
    prevDx = dx
    prevDy = dy
    first = false
  }
  return changes
}

function moveDirection(from: ReplayPoint, to: ReplayPoint): ReplayMarker['direction'] {
  const dx = to.x - from.x
  const dy = to.y - from.y
  if (dx === 0 && dy === 0) return null
  // The board renders bottom-up (north increases y upwards on screen).
  if (dy > 0) return 'up'
  if (dy < 0) return 'down'
  if (dx > 0) return 'right'
  return 'left'
}

/**
 * Action markers for the trail window: one per classified statement.
 * Movement markers carry the direction the drone travelled in that step;
 * statements that read state produce no marker.
 */
export function replayMarkers(steps: TfwrStep[], index: number, windowSize: number): ReplayMarker[] {
  if (index < 0 || steps.length === 0) return []
  const markers: ReplayMarker[] = []

  for (let i = replayWindowStart(index, windowSize); i <= replayWindowEnd(index, steps.length); i++) {
    const step = steps[i]
    if (!step?.code) continue
    const type = classifyTfwrAction(step.code)
    if (!type) continue

    let direction: ReplayMarker['direction'] = null
    if (type === 'move') {
      const prev = steps[i - 1]
      // Without a predecessor there is no travel to draw an arrow for.
      if (!prev) continue
      direction = moveDirection(prev, step)
      // A blocked move never left the tile, so there is nothing to mark.
      if (!direction) continue
    }

    markers.push({ key: `${i}-${type}`, type, x: step.x, y: step.y, opacity: 1, direction })
  }

  // Fade everything except the most recent occurrence of each action type.
  const latestByType = new Map<TfwrActionType, string>()
  for (const marker of markers) latestByType.set(marker.type, marker.key)
  for (const marker of markers) {
    marker.opacity = latestByType.get(marker.type) === marker.key ? 1 : 0.25
  }

  return markers
}
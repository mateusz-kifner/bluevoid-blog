/**
 * Reactive trail-window state for the TFWR map: which steps are visible,
 * the path polyline, direction changes and action markers. All math lives in
 * `app/utils/tfwr-replay.ts`; this composable only binds it to the current
 * replay index and window size.
 */
import type { ComputedRef, MaybeRefOrGetter } from '#imports'
import { computed, toValue } from '#imports'
import type { TfwrStep } from '~/utils/tfwr-runner'
import {
  REPLAY_CELL_SIZE,
  countDirectionChanges,
  replayMarkers as computeReplayMarkers,
  replayPathPoints,
  type ReplayMarker,
  type ReplayPoint,
} from '~/utils/tfwr-replay'

export { REPLAY_CELL_SIZE, REPLAY_WINDOW_SIZE_DEFAULT } from '~/utils/tfwr-replay'
export type { ReplayMarker, ReplayPoint } from '~/utils/tfwr-replay'

export interface ReplayWindowOptions {
  /** Full statement journal of the last stepped run. */
  steps: MaybeRefOrGetter<TfwrStep[]>
  /** Current replay index; negative hides the replay entirely. */
  index: MaybeRefOrGetter<number>
  /** Trail length in steps; values >= index + 1 show the run from the start. */
  size: MaybeRefOrGetter<number>
  boardSize: MaybeRefOrGetter<number>
}

export interface TfwrReplayWindow {
  replayPoints: ComputedRef<ReplayPoint[]>
  replayDirectionChanges: ComputedRef<number>
  replayMarkers: ComputedRef<ReplayMarker[]>
  replaySvgPath: ComputedRef<string>
}

function svgPath(points: ReplayPoint[], boardSize: number, cellSize: number): string {
  return points
    .map((point, index) => {
      const x = point.x * cellSize + cellSize / 2
      const y = (boardSize - 1 - point.y) * cellSize + cellSize / 2
      return `${index === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`
    })
    .join(' ')
}

export function useTfwrReplayWindow(options: ReplayWindowOptions): TfwrReplayWindow {
  const steps = computed(() => toValue(options.steps))
  const index = computed(() => toValue(options.index))
  const size = computed(() => toValue(options.size))
  const boardSize = computed(() => toValue(options.boardSize))

  const replayPoints = computed(() => replayPathPoints(steps.value, index.value, size.value))

  const replayDirectionChanges = computed(() => countDirectionChanges(replayPoints.value))

  const replayMarkers = computed(() => computeReplayMarkers(steps.value, index.value, size.value))

  const replaySvgPath = computed(() => svgPath(replayPoints.value, boardSize.value, REPLAY_CELL_SIZE))

  return {
    replayPoints,
    replayDirectionChanges,
    replayMarkers,
    replaySvgPath,
  }
}
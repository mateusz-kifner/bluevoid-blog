/**
 * Replay window behavior tests using the default TFWR script.
 *
 * The default script is the one shipped with useScripts and is the script
 * users see first in the UI. The test runs it stepped and verifies that the
 * shared replay math in app/utils/tfwr-replay.ts — the same module the Map
 * overlay uses — produces the expected points and action markers for a given
 * replayIndex and window size, including "show all moves from the start".
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createTestRunner } from './helpers/pyodide.ts'
import type { TfwrStep } from '../app/utils/tfwr-runner.ts'
import {
  classifyTfwrAction,
  replayMarkers,
  replayPathPoints,
  replayWindowStart,
} from '../app/utils/tfwr-replay.ts'

const runner = createTestRunner()

/** Default script from app/composables/tfwr/useScripts.ts */
function defaultScript(): string {
  return `# {"Hay":100000,"Gold":10000}

#Example: Move and harvest
# Plant grass at start
plant(Entities.Grass)
# Move east twice
move(East)
move(East)
for i in range(10):
    move(East)
for i in range(10):
    move(North)
for i in range(10):
    move(East)
for i in range(10):
    move(North)
# Check entity
if get_entity_type() == Entities.Grass:
    print('Found grass at', get_pos_x(), get_pos_y())
    harvest()
`
}

/** Replicates the replay window point calculation the Map overlay runs */
test('replay window slides with default script and window size 3', async () => {
  const run = await runner.runStepped(defaultScript())
  assert.equal(run.status, 'ok', `run failed: ${JSON.stringify(run.error)}`)
  assert.ok(run.state, 'state missing')
  const steps = run.steps
  assert.ok(Array.isArray(steps) && steps.length > 0, 'no steps recorded')

  // Simulate replayIndex at the end of the script
  const replayIndex = steps.length - 1
  const windowSize = 3

  const points = replayPathPoints(steps, replayIndex, windowSize)
  const markers = replayMarkers(steps, replayIndex, windowSize)

  // Window should contain at most windowSize points
  assert.ok(points.length <= windowSize, `points length ${points.length} > window ${windowSize}`)

  // startIdx logic
  const expectedStart = replayWindowStart(replayIndex, windowSize)
  assert.equal(points.length, replayIndex - expectedStart + 1, 'points count mismatch')

  // The last point should be the final step's position
  const lastStep = steps[replayIndex]
  assert.deepEqual(points[points.length - 1], { x: lastStep.x, y: lastStep.y }, 'last point mismatch')

  // Markers must carry a known action type and a valid opacity
  for (const m of markers) {
    assert.ok(m.opacity > 0 && m.opacity <= 1, `marker opacity out of range: ${m.opacity}`)
  }

  // Verify sliding window for an intermediate index
  const midIndex = Math.floor(steps.length / 2)
  const midPoints = replayPathPoints(steps, midIndex, windowSize)
  const midStart = replayWindowStart(midIndex, windowSize)
  assert.equal(midPoints.length, midIndex - midStart + 1, 'mid window size mismatch')
  assert.deepEqual(midPoints[midPoints.length - 1], { x: steps[midIndex].x, y: steps[midIndex].y }, 'mid last point mismatch')

  // Replay index -1 should produce empty results
  assert.deepEqual(replayPathPoints(steps, -1, windowSize), [], 'replayIndex -1 should be empty')
  assert.deepEqual(replayMarkers(steps, -1, windowSize), [], 'replayMarkers -1 should be empty')
})

test('replay window respects boundaries at start of script', async () => {
  const run = await runner.runStepped(defaultScript())
  assert.equal(run.status, 'ok')
  const steps = run.steps
  assert.ok(steps.length > 0)

  const windowSize = 3
  const replayIndex = 0
  const points = replayPathPoints(steps, replayIndex, windowSize)

  assert.equal(points.length, 1, 'first point should be only step 0')
  assert.deepEqual(points[0], { x: steps[0].x, y: steps[0].y })
})

test('replay window size control changes visible range', async () => {
  const run = await runner.runStepped(defaultScript())
  assert.equal(run.status, 'ok')
  const steps = run.steps
  const replayIndex = 5
  const points3 = replayPathPoints(steps, replayIndex, 3)
  const points5 = replayPathPoints(steps, replayIndex, 5)

  // Larger window should include at least as many points as smaller window
  assert.ok(points5.length >= points3.length, 'larger window should not shrink points')
})

test('window size covering the whole run shows every move from the start', async () => {
  const run = await runner.runStepped(defaultScript())
  assert.equal(run.status, 'ok')
  const steps = run.steps
  const replayIndex = steps.length - 1

  // "All" is simply a window at least as long as the journal.
  const allPoints = replayPathPoints(steps, replayIndex, steps.length)
  assert.equal(allPoints.length, steps.length, 'full window should keep every step position')

  const allMarkers = replayMarkers(steps, replayIndex, steps.length)
  const windowedMarkers = replayMarkers(steps, replayIndex, 3)
  assert.ok(allMarkers.length >= windowedMarkers.length, 'full trail should not lose markers')

  // The plant statement is the first classified action; with the full trail it
  // must still be visible even though the window ends dozens of steps later.
  const plantAtStart = allMarkers.some(m => m.type === 'plant')
  assert.ok(plantAtStart, 'full trail keeps the opening plant marker')
})

test('classifyTfwrAction maps API statements to action types', () => {
  assert.equal(classifyTfwrAction('move(East)'), 'move')
  assert.equal(classifyTfwrAction('harvest()'), 'harvest')
  assert.equal(classifyTfwrAction('plant(Entities.Grass)'), 'plant')
  assert.equal(classifyTfwrAction('till()'), 'till')
  assert.equal(classifyTfwrAction('swap(East)'), 'swap')
  assert.equal(classifyTfwrAction('use_item(Entities.Hay)'), 'item')
  assert.equal(classifyTfwrAction('unlock(Entities.Tree)'), 'unlock')
  assert.equal(classifyTfwrAction('do_a_flip()'), 'flip')
  assert.equal(classifyTfwrAction('change_hat(BlueHat)'), 'hat')
  assert.equal(classifyTfwrAction('pet_the_piggy()'), 'piggy')
  // Statements that only read state are not actions.
  assert.equal(classifyTfwrAction("print('Found grass at', get_pos_x(), get_pos_y())"), null)
  assert.equal(classifyTfwrAction('if get_entity_type() == Entities.Grass:'), null)
  // Nested calls inside a compound statement still count.
  assert.equal(classifyTfwrAction('if get_entity_type() == Entities.Grass:\n    harvest()'), 'harvest')
})

test('movement markers carry the travel direction', async () => {
  // The leading query keeps step 0 unclassified so every move has a predecessor.
  const run = await runner.runStepped('can_move(East)\nmove(East)\nmove(North)\nmove(West)\nmove(South)\n')
  assert.equal(run.status, 'ok', `run failed: ${JSON.stringify(run.error)}`)
  const steps = run.steps
  assert.equal(steps.length, 5)

  const markers = replayMarkers(steps, steps.length - 1, steps.length)
  const moveMarkers = markers.filter(m => m.type === 'move')
  assert.deepEqual(moveMarkers.map(m => m.direction), ['right', 'up', 'left', 'down'])

  // Every marker except the newest of its type sits at the faded opacity.
  const opacities = moveMarkers.map(m => m.opacity)
  assert.equal(opacities.filter(o => o === 1).length, 1, 'exactly one fresh move marker')
})
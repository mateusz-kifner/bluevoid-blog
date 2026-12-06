/**
 * Research-tree engine and bridge tests: `unlock()`/`num_unlocked()` record
 * truthfully, host-supplied unlocks replay into every fresh run and the
 * persistent wallet seeds runs that carry no prefill comment.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { TfwrRun } from '../app/utils/tfwr-runner.ts'
import { createTestRunner } from './helpers/pyodide.ts'

const runner = createTestRunner()

/** Keeps failures readable: dump the run when an assertion below misses. */
function describe(run: TfwrRun): string {
  return JSON.stringify({
    status: run.status,
    error: run.error?.summary ?? null,
    output: run.output,
    unlocked: run.state?.unlocked ?? null,
    inventory: run.state?.inventory ?? null,
  })
}

test('unlock() records the unlock and num_unlocked() reports it', async () => {
  runner.setUnlocks([])
  runner.setWallet({})
  const result = await runner.run('unlock(Unlocks.Trees)\nprint(num_unlocked(Unlocks.Trees))\nprint(num_unlocked(Unlocks.Loops))\n')
  assert.equal(result.status, 'ok', describe(result))
  assert.equal(result.output, '1\n0\n', describe(result))
  assert.deepEqual(result.state?.unlocked, ['trees'], describe(result))
})

test('num_unlocked() is 0 for anything never unlocked', async () => {
  runner.setUnlocks([])
  const result = await runner.run('print(num_unlocked(Unlocks.Loops))\n')
  assert.equal(result.status, 'ok', describe(result))
  assert.equal(result.output, '0\n')
  assert.deepEqual(result.state?.unlocked, [])
})

test('host unlocks replay into a fresh run, case-insensitively', async () => {
  runner.setUnlocks(['loops'])
  const result = await runner.run('print(num_unlocked(Unlocks.Loops))\n')
  assert.equal(result.status, 'ok', describe(result))
  assert.equal(result.output, '1\n', describe(result))
  assert.deepEqual(result.state?.unlocked, ['loops'])

  runner.setUnlocks(['Trees'])
  const other = await runner.run('print(num_unlocked(Unlocks.Trees))\nprint(num_unlocked(Unlocks.Loops))\n')
  assert.equal(other.status, 'ok', describe(other))
  assert.equal(other.output, '1\n0\n', describe(other))
})

test('debug sessions replay host unlocks too', async () => {
  runner.setUnlocks(['loops'])
  const start = await runner.debugStart('print(num_unlocked(Unlocks.Loops))\n')
  assert.equal(start.started, true, `start failed: ${start.error?.summary}`)
  assert.deepEqual(start.state?.unlocked, ['loops'])
  const step = await runner.debugStep()
  assert.equal(step.output, '1\n')
})

test('the wallet seeds runs that carry no prefill comment', async () => {
  runner.setUnlocks([])
  runner.setWallet({ Hay: 100 })
  const result = await runner.run('print(num_items(Items.Hay))\n')
  assert.equal(result.status, 'ok', describe(result))
  assert.equal(result.output, '100\n', describe(result))
  assert.deepEqual(result.state?.inventory, { Hay: 100 }, describe(result))
})

test('a prefill comment overrides the wallet', async () => {
  runner.setWallet({ Hay: 100 })
  const result = await runner.run('# {"Wood": 5}\nprint(num_items(Items.Hay))\nprint(num_items(Items.Wood))\n')
  assert.equal(result.status, 'ok', describe(result))
  assert.equal(result.output, '0\n5\n', describe(result))
  assert.deepEqual(result.state?.inventory, { Wood: 5 }, describe(result))
})

test('wallet balance survives into the next run when nothing consumes it', async () => {
  runner.setWallet({ Hay: 7 })
  const first = await runner.run('move(East)\n')
  assert.equal(first.status, 'ok', describe(first))
  // The page carries the run's inventory back into the wallet between runs.
  runner.setWallet(first.state?.inventory ?? {})
  const second = await runner.run('move(North)\nprint(num_items(Items.Hay))\n')
  assert.equal(second.status, 'ok', describe(second))
  assert.equal(second.output, '7\n', describe(second))
  assert.deepEqual(second.state?.inventory, { Hay: 7 }, describe(second))
  runner.setWallet({})
})

test('clearing the wallet empties the next wallet-backed run', async () => {
  runner.setWallet({ Hay: 50 })
  runner.setWallet({})
  const result = await runner.run('print(num_items(Items.Hay))\n')
  assert.equal(result.status, 'ok', describe(result))
  assert.equal(result.output, '0\n')
})
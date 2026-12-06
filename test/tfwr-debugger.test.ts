/**
 * Interactive debug session tests: stepping, the used-variable list synced
 * with the run, error handling and state isolation. Uses the shared runner
 * bridge so the tests exercise exactly the pipeline the debugger UI uses.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createTestRunner } from './helpers/pyodide.ts'

const runner = createTestRunner()

test('debug session steps statement by statement and syncs variables', async () => {
  const start = await runner.debugStart('x = 5\ny = x * 2\nprint(y)\n')
  assert.equal(start.started, true, `start failed: ${start.error?.summary}`)
  assert.equal(start.total, 3)
  assert.equal(start.state?.posX, 0, 'session starts from a fresh engine')

  const s1 = await runner.debugStep()
  assert.equal(s1.done, false)
  assert.equal(s1.index, 0)
  assert.equal(s1.entry?.code, 'x = 5')
  assert.equal(s1.vars.x, 5)

  const s2 = await runner.debugStep()
  assert.equal(s2.done, false)
  assert.equal(s2.index, 1)
  assert.equal(s2.entry?.code, 'y = x * 2')
  assert.deepEqual(s2.vars, { x: 5, y: 10 })

  const s3 = await runner.debugStep()
  assert.equal(s3.done, true)
  assert.equal(s3.entry?.code, 'print(y)')
  assert.ok(s3.output.includes('10'), `print output missing: ${s3.output}`)

  // Stepping past the end is a harmless no-op that keeps reporting done.
  const s4 = await runner.debugStep()
  assert.equal(s4.done, true)
  assert.equal(s4.entry, null)
  assert.equal(s4.index, null)
})

test('the variable list holds script variables but no engine internals', async () => {
  const start = await runner.debugStart('total = 0\nfor i in range(3):\n    total += i\n')
  assert.equal(start.started, true)

  await runner.debugStep() // total = 0
  const afterLoop = await runner.debugStep() // the whole for statement
  assert.equal(afterLoop.done, true)
  assert.equal(afterLoop.vars.total, 3)
  assert.equal(afterLoop.vars.i, 2, 'the loop variable survives the loop')

  // Engine state, API functions and host channels never show up as variables.
  for (const forbidden of ['ticks', '_board', 'move', 'harvest', 'Entities', 'js', 'pyodide', '_debug_session']) {
    assert.ok(!(forbidden in afterLoop.vars), `engine name leaked into vars: ${forbidden}`)
  }
})

test('a failing statement stops the session and keeps the variables so far', async () => {
  const start = await runner.debugStart('x = 1\nnope()\nx = 99\n')
  assert.equal(start.started, true)
  assert.equal(start.total, 3)

  const s1 = await runner.debugStep()
  assert.equal(s1.done, false)
  assert.equal(s1.entry?.code, 'x = 1')

  const s2 = await runner.debugStep()
  assert.equal(s2.done, true, 'the error ends the session')
  assert.equal(s2.entry?.index, 1)
  assert.ok(s2.entry?.error, 'the failing step carries the traceback')
  assert.equal(s2.error?.type, 'NameError')
  assert.deepEqual(s2.vars, { x: 1 }, 'variables reflect the state when the error hit')

  // The third statement never runs.
  const s3 = await runner.debugStep()
  assert.equal(s3.done, true)
  assert.equal(s3.entry, null)
})

test('a syntax error prevents the session from starting', async () => {
  const start = await runner.debugStart('def (\n')
  assert.equal(start.started, false)
  assert.equal(start.total, 0)
  assert.equal(start.error?.type, 'SyntaxError')
})

test('an invalid prefill comment prevents the session from starting', async () => {
  const start = await runner.debugStart('# {"Hay":-5}\nmove(East)\n')
  assert.equal(start.started, false)
  assert.equal(start.prefill.status, 'error')
  assert.equal(start.prefill.message !== undefined, true)
})

test('variables from a previous run do not leak into a debug session', async () => {
  const run = await runner.runStepped('secret = 42\nmove(East)\n')
  assert.equal(run.status, 'ok')

  const start = await runner.debugStart('other = 1\n')
  assert.equal(start.started, true)
  const snapshot = await runner.debugStep()
  assert.equal(snapshot.done, true)
  assert.ok(!('secret' in snapshot.vars), 'previous run variable leaked')
  assert.deepEqual(snapshot.vars, { other: 1 })
})

test('a debug session applies the prefill items like a plain run', async () => {
  const start = await runner.debugStart('# {"Hay":10}\nmove(East)\n')
  assert.equal(start.started, true)
  const snapshot = await runner.debugStep()
  assert.equal(snapshot.state?.inventory.Hay, 10)
  assert.equal(snapshot.entry?.inventory.Hay, 10)
})
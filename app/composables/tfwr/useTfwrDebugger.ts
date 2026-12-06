/**
 * Reactive state for an interactive TFWR debug session: start/step/run-to-end
 * against the engine's debug helpers, collecting the statement journal and
 * keeping the used-variable list synced with every executed statement.
 * All engine bridging lives in `app/utils/tfwr-runner.ts`; this composable
 * only owns the session state the debugger UI renders.
 */
import type { PythonErrorDescription } from '~/utils/python-error'
import type { PrefillResult } from '~/utils/tfwr-prefill'
import type { TfwrRunner, TfwrStep } from '~/utils/tfwr-runner'
import { computed, ref } from '#imports'

/** One row of the used-variable list, ready to render. */
export interface TfwrDebugVariable {
  name: string
  value: string
}

export interface UseTfwrDebuggerOptions {
  /** The bridge that talks to the engine. */
  runner: Pick<TfwrRunner, 'debugStart' | 'debugStep'>
  /** Called after every executed statement with the full engine snapshot,
   * so the page can sync board, inventory and console with the run. */
  onSnapshot?: (snapshot: { entry: TfwrStep | null, output: string, state: { posX: number, posY: number, ticks: number, board: any[], boardSize: number, inventory: Record<string, number> } | null }) => void
}

function formatVarValue(value: unknown): string {
  try {
    const json = JSON.stringify(value)
    return json ?? String(value)
  }
  catch {
    return String(value)
  }
}

export function useTfwrDebugger(options: UseTfwrDebuggerOptions) {
  /** True while a debug session is open (started and not yet reset). */
  const started = ref(false)
  /** True when the session is over: script exhausted or stopped by an error. */
  const done = ref(true)
  /** True while a start/step/run call is in flight. */
  const busy = ref(false)
  /** Number of top-level statements in the script. */
  const total = ref(0)
  /** Number of statements executed so far. */
  const executed = ref(0)
  /** Journal entries of every statement executed in this session. */
  const journal = ref<TfwrStep[]>([])
  /** Script variables after the last executed statement. */
  const vars = ref<Record<string, unknown>>({})
  /** The run error: syntax error at start or a statement that raised. */
  const error = ref<PythonErrorDescription | null>(null)
  const prefill = ref<PrefillResult>({ status: 'none', items: {} })

  /** The used-variable list, sorted by name. */
  const varList = computed<TfwrDebugVariable[]>(() =>
    Object.entries(vars.value)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([name, value]) => ({ name, value: formatVarValue(value) })),
  )

  /** Opens a session for `source`. Returns false when the script could not
   * start (syntax or prefill error); `error`/`prefill` carry the reason. */
  async function start(source: string): Promise<boolean> {
    if (busy.value) return false
    busy.value = true
    try {
      const result = await options.runner.debugStart(source)
      prefill.value = result.prefill
      error.value = result.error
      started.value = result.started
      done.value = !result.started
      total.value = result.total
      executed.value = 0
      journal.value = []
      vars.value = {}
      if (result.started) options.onSnapshot?.({ entry: null, output: result.output, state: result.state })
      return result.started
    }
    finally {
      busy.value = false
    }
  }

  /** Executes the next statement. Returns false when nothing ran (session
   * done, not started or another call in flight). */
  async function step(): Promise<boolean> {
    if (busy.value || !started.value || done.value) return false
    busy.value = true
    try {
      const snapshot = await options.runner.debugStep()
      if (snapshot.entry) {
        journal.value = [...journal.value, snapshot.entry]
        executed.value += 1
      }
      vars.value = snapshot.vars
      if (snapshot.error) error.value = snapshot.error
      done.value = snapshot.done
      options.onSnapshot?.(snapshot)
      return !snapshot.done
    }
    finally {
      busy.value = false
    }
  }

  /** Steps until the session is done, syncing after every statement. */
  async function runToEnd(): Promise<void> {
    while (await step()) { /* keep going while a statement actually ran */ }
  }

  /** Closes the session UI. The engine keeps its state until the next run. */
  function reset() {
    started.value = false
    done.value = true
    busy.value = false
    total.value = 0
    executed.value = 0
    journal.value = []
    vars.value = {}
    error.value = null
    prefill.value = { status: 'none', items: {} }
  }

  return {
    started,
    done,
    busy,
    total,
    executed,
    journal,
    vars: varList,
    error,
    prefill,
    start,
    step,
    runToEnd,
    reset,
  }
}
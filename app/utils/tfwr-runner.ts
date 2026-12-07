/**
 * Shared bridge between TypeScript and the TFWR engine running in Pyodide.
 * Both the simulation page and the node test harness build a runner with
 * `createTfwrRunner`, so tests exercise exactly the pipeline the page uses.
 */
import type { PyodideInterface } from 'pyodide'
import { describePythonError, type PythonErrorDescription } from './python-error.ts'
import { parseScriptPrefill, type PrefillItems, type PrefillResult } from './tfwr-prefill.ts'

export interface TfwrCell {
  ground: string | null
  entity: string | null
  water_level: number
  fertiliser_level: number
  growth: number
}

export interface TfwrState {
  ticks: number
  posX: number
  posY: number
  boardSize: number
  board: TfwrCell[][]
  inventory: PrefillItems
  animations: string[]
  /** Unlock ids the engine knows, e.g. research purchases or script `unlock()` calls. */
  unlocked: string[]
}

/** One journal record: state after a single top-level statement ran. */
export interface TfwrStep {
  index: number
  code: string
  ticks: number
  x: number
  y: number
  cell: TfwrCell
  inventory: PrefillItems
  error: string | null
}

export type TfwrRunStatus = 'ok' | 'error' | 'prefill-error'

export interface TfwrRun {
  status: TfwrRunStatus
  prefill: PrefillResult
  /** Everything the script printed. */
  output: string
  /** Set when the script raised a Python error or the prefill JSON was invalid. */
  error: PythonErrorDescription | null
  /** State after the run. Null only when the engine never got that far. */
  state: TfwrState | null
  /** Per-statement journal from a stepped run. Empty for plain runs. */
  steps: TfwrStep[]
}

/** Result of opening an interactive debug session. `state` is the fresh
 * engine the session starts from; it is null only when the engine never got
 * that far (syntax or prefill error). */
export interface TfwrDebugStartResult {
  started: boolean
  /** Number of top-level statements the session will step through. */
  total: number
  prefill: PrefillResult
  output: string
  error: PythonErrorDescription | null
  state: TfwrState | null
}

/** One `debugStep` result: the statement that just ran, every script variable
 * after it, anything it printed and the full simulation state. */
export interface TfwrDebugSnapshot {
  /** True when the session is over: script exhausted or stopped by an error. */
  done: boolean
  /** Index of the statement that just ran; null when none did. */
  index: number | null
  /** Journal record for the statement that just ran; null when none did. */
  entry: TfwrStep | null
  /** Every variable the script has defined, synced with the run. */
  vars: Record<string, unknown>
  /** Everything the step printed. */
  output: string
  error: PythonErrorDescription | null
  state: TfwrState | null
}

export type EngineLoader = () => Promise<PyodideInterface>

// The host sets __tfwr_prefill and __tfwr_unlocks before running this. A
// script without a prefill comment starts from the persistent wallet the UI
// keeps, so research purchases and harvested items survive between runs like
// in the real game.
const PREPARE_CODE = '__reset__()\n__apply_unlocks__(json.loads(__tfwr_unlocks))\n__set_prefill_items__(json.loads(__tfwr_prefill))'

function stateFrom(raw: unknown): TfwrState {
  return raw as TfwrState
}

export function createTfwrRunner(loadEngine: EngineLoader) {
  // Research-tree state the UI owns between runs, replayed into every fresh
  // engine session by PREPARE_CODE.
  let unlocks: string[] = []
  let wallet: PrefillItems = {}

  /** Starting items for a run: the prefill comment wins, otherwise the wallet. */
  function startItems(prefill: PrefillResult): PrefillItems {
    return prefill.status === 'none' ? wallet : prefill.items
  }

  function readState(pyodide: PyodideInterface): TfwrState | null {
    // Reading state costs no ticks, so it is safe even after an error left the
    // engine mid-run; but the engine itself may be unusable, so guard anyway.
    try {
      return stateFrom(JSON.parse(pyodide.runPython('__state_json__()') as string))
    }
    catch {
      return null
    }
  }

  async function execute(source: string, stepped: boolean): Promise<TfwrRun> {
    const prefill = parseScriptPrefill(source)
    const result: TfwrRun = { status: 'ok', prefill, output: '', error: null, state: null, steps: [] }
    if (prefill.status === 'error') {
      result.status = 'prefill-error'
      return result
    }

    const pyodide = await loadEngine()
    pyodide.setStdout({ batched: (line: string) => { result.output += `${line}\n` } })
    pyodide.globals.set('__tfwr_source', source)
    pyodide.globals.set('__tfwr_prefill', JSON.stringify(startItems(prefill)))
    pyodide.globals.set('__tfwr_unlocks', JSON.stringify(unlocks))

    // Both modes go through the engine's scheduler program (`_tfwr_run` for a
    // plain run, `__run_stepped__` for a journaled one), so drones behave the
    // same either way and user exceptions surface as Python tracebacks.
    const code = stepped
      ? `${PREPARE_CODE}\n__run_stepped__(__tfwr_source)`
      : `${PREPARE_CODE}\n_tfwr_run(__tfwr_source)`
    try {
      const raw = await pyodide.runPythonAsync(code)
      if (stepped) {
        // The journal payload carries the final state next to the journal, so
        // one round trip gives the UI both the steps and where the run ended.
        const { journal, error, ...state } = JSON.parse(raw as string) as { journal: TfwrStep[], error: string | null } & TfwrState
        result.steps = journal
        if (error) result.error = describePythonError(error)
        result.state = stateFrom(state)
      }
      else {
        result.state = readState(pyodide)
      }
    }
    catch (error) {
      result.error = describePythonError(error)
      result.state = readState(pyodide)
    }
    if (result.error) result.status = 'error'
    return result
  }

  return {
    /** Run the whole script in one go, like a real interpreter would. */
    run: (source: string) => execute(source, false),
    /** Run statement by statement and journal every state transition. */
    runStepped: (source: string) => execute(source, true),
    /**
     * Research-tree purchases, replayed into the engine after every reset so
     * scripts see the unlocks (and `unlock()`/`num_unlocked()` stay truthful).
     */
    setUnlocks: (ids: string[]) => {
      unlocks = [...ids]
    },
    /**
     * The persistent inventory: scripts without a prefill comment start from
     * it, so bought upgrades and harvested items carry over between runs.
     */
    setWallet: (items: PrefillItems) => {
      wallet = { ...items }
    },
    /**
     * Every item the game knows about, including ones the drone is not
     * carrying. Loading the engine defines them, so this needs no run.
     */
    getItems: async (): Promise<string[]> => {
      const pyodide = await loadEngine()
      const names = pyodide.globals.get('__item_names__')
      if (names === undefined) return []
      try {
        // toJs turns the Python list into a plain string array we can own.
        return names.toJs() as string[]
      }
      finally {
        names.destroy()
      }
    },
    /**
     * Opens an interactive debug session for `source`: resets the engine like
     * a plain run (including prefill) and parses the script into statements
     * that `debugStep` then executes one at a time.
     */
    debugStart: async (source: string): Promise<TfwrDebugStartResult> => {
      const prefill = parseScriptPrefill(source)
      const result: TfwrDebugStartResult = { started: false, total: 0, prefill, output: '', error: null, state: null }
      if (prefill.status === 'error') return result

      const pyodide = await loadEngine()
      let output = ''
      pyodide.setStdout({ batched: (line: string) => { output += `${line}\n` } })
      pyodide.globals.set('__tfwr_source', source)
      pyodide.globals.set('__tfwr_prefill', JSON.stringify(startItems(prefill)))
      pyodide.globals.set('__tfwr_unlocks', JSON.stringify(unlocks))
      try {
        const raw = await pyodide.runPythonAsync(`${PREPARE_CODE}\n__debug_start__(__tfwr_source)`)
        const { ok, total, error, ...state } = JSON.parse(raw as string) as { ok: boolean, total: number, error: string | null } & TfwrState
        result.started = ok
        result.total = total
        if (error) result.error = describePythonError(error)
        result.state = stateFrom(state)
      }
      catch (error) {
        result.error = describePythonError(error)
        result.state = readState(pyodide)
      }
      return result
    },
    /** Executes the next statement of the open debug session and returns its
     * snapshot. Calling it after the session is done is harmless: the engine
     * reports `done` without executing anything. */
    debugStep: async (): Promise<TfwrDebugSnapshot> => {
      const pyodide = await loadEngine()
      let output = ''
      pyodide.setStdout({ batched: (line: string) => { output += `${line}\n` } })
      try {
        const raw = await pyodide.runPythonAsync('__debug_step__()')
        const { entry, error, vars, done, index, ...state } = JSON.parse(raw as string) as {
          done: boolean, index: number | null, entry: TfwrStep | null, vars: Record<string, unknown>, error: string | null
        } & TfwrState
        return {
          done,
          index,
          entry,
          vars,
          output,
          error: error ? describePythonError(error) : null,
          state: stateFrom(state),
        }
      }
      catch (error) {
        // The engine call itself failed; report it as the session error so the
        // UI can stop stepping instead of hanging on a dead session.
        return { done: true, index: null, entry: null, vars: {}, output, error: describePythonError(error), state: readState(pyodide) }
      }
    },
  }
}

export type TfwrRunner = ReturnType<typeof createTfwrRunner>

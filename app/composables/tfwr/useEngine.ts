import { loadPyodide, type PyodideInterface } from 'pyodide'
import { TFWR_ENGINE_PARTS } from '~/utils/tfwr-engine'

/**
 * Boots Pyodide and loads the TFWR engine exactly once, no matter how many
 * callers ask for it. The engine ships as ordered source parts (see
 * app/utils/tfwr-engine.ts); each part runs against the globals of the ones
 * before, so they exec into the one namespace in list order. Keeping the
 * interpreter boot here means the page, the map preview and anything else
 * that wants the engine share one runtime.
 */
export function useEngine() {
  let pyodidePromise: Promise<PyodideInterface> | null = null
  let engineLoaded = false

  async function getEngine(): Promise<PyodideInterface> {
    pyodidePromise ??= loadPyodide()
    const pyodide = await pyodidePromise
    if (!engineLoaded) {
      const parts = await Promise.all(
        TFWR_ENGINE_PARTS.map((part) => $fetch(`/tfwr_engine/${part}`, { responseType: 'text' })),
      )
      for (const code of parts) pyodide.runPython(code)
      engineLoaded = true
    }
    return pyodide
  }

  return { getEngine }
}
/**
 * The TFWR engine ships as ordered Python source parts under
 * public/tfwr_engine/. Each part execs into the same Pyodide namespace, in
 * this order, so the engine can be edited one concern at a time without
 * changing how it runs. Both the app (useEngine) and the node test harness
 * load the parts through this list.
 */
export const TFWR_ENGINE_PARTS = [
  '00_state.py',
  '10_api.py',
  '20_drones.py',
  '30_host.py',
] as const
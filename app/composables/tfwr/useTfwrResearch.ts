/**
 * Research tree ("unlocks") state for the TFWR simulator: which farm upgrades
 * the player has bought and the persistent wallet that makes purchases stick
 * between runs like in the real game. Progress lives in localStorage; the
 * runner replays unlocks and wallet into every engine session. All engine
 * bridging lives in `app/utils/tfwr-runner.ts`; this composable only owns the
 * research state the panel renders.
 */
import { computed, ref, watch } from '#imports'
import type { PrefillItems } from '~/utils/tfwr-prefill'
import { RESEARCH_ENTRIES, canAffordResearch, normalizeUnlockId, type ResearchCost, type ResearchEntry } from '~/utils/tfwr-research'
import type { TfwrRunner, TfwrState } from '~/utils/tfwr-runner'

const STORAGE_KEY = 'tfwr-research'

/** How an entry can be interacted with right now. */
export type ResearchStatus = 'unlocked' | 'affordable' | 'unaffordable' | 'locked' | 'unavailable'

/** One tree node, ready to render: entry, its status and its children. */
export interface ResearchNodeView {
  entry: ResearchEntry
  status: ResearchStatus
  /** Title of the parent entry, for the "requires …" hint on locked nodes. */
  parentTitle: string | null
  /** Cost items the wallet is short of, for the unaffordable hint. */
  missing: ResearchCost[]
  children: ResearchNodeView[]
}

/** Outcome of a purchase attempt; the page turns it into a toast. */
export interface ResearchPurchaseResult {
  purchased: boolean
  title: string
  reason?: 'already' | 'locked' | 'unavailable' | 'unaffordable'
  missing?: ResearchCost[]
}

export interface UseTfwrResearchOptions {
  /** The bridge that talks to the engine. */
  runner: Pick<TfwrRunner, 'setUnlocks' | 'setWallet' | 'getItems'>
}

interface SavedResearch {
  unlocked: string[]
  wallet: PrefillItems
}

function loadSaved(): SavedResearch {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { unlocked: [], wallet: {} }
    const parsed = JSON.parse(raw) as Partial<SavedResearch>
    return {
      unlocked: Array.isArray(parsed.unlocked) ? parsed.unlocked.filter((id): id is string => typeof id === 'string') : [],
      wallet: parsed.wallet && typeof parsed.wallet === 'object' ? parsed.wallet : {},
    }
  }
  catch {
    return { unlocked: [], wallet: {} }
  }
}

export function useTfwrResearch(options: UseTfwrResearchOptions) {
  const saved = loadSaved()
  /** True while the research sheet is open. */
  const showPanel = ref(false)
  /** Unlocked entry ids (catalog ids) plus raw engine ids from script unlocks. */
  const unlocked = ref<string[]>(saved.unlocked)
  /** The persistent inventory: what runs without a prefill comment start from. */
  const wallet = ref<PrefillItems>(saved.wallet)
  /** The engine item catalogue, fetched lazily when the panel opens. */
  const engineItems = ref<string[]>([])

  options.runner.setUnlocks(unlocked.value)
  options.runner.setWallet(wallet.value)

  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ unlocked: unlocked.value, wallet: wallet.value }))
    }
    catch {
      // A full or blocked localStorage just means progress won't survive reloads.
    }
  }

  /** The engine item catalogue, fetched once when the panel first opens. */
  async function ensureCatalog() {
    if (engineItems.value.length) return
    try {
      engineItems.value = await options.runner.getItems()
    }
    catch {
      // Without the catalogue entries stay purchasable if affordable.
    }
  }
  watch(showPanel, open => { if (open) void ensureCatalog() })

  /** Lowercased unlock ids, so engine ids (`Loops`) match catalog ids (`loops`). */
  const unlockedIds = computed(() => new Set(unlocked.value.map(normalizeUnlockId)))

  function statusOf(entry: ResearchEntry): { status: ResearchStatus, missing: ResearchCost[] } {
    if (unlockedIds.value.has(normalizeUnlockId(entry.id))) return { status: 'unlocked', missing: [] }
    if (entry.parent && !unlockedIds.value.has(normalizeUnlockId(entry.parent))) return { status: 'locked', missing: [] }
    // Items the simulator does not know can never be paid; flag them apart
    // from merely-too-poor costs.
    const known = engineItems.value
    if (known.length && entry.costs.some(c => !known.includes(c.item))) return { status: 'unavailable', missing: [] }
    const missing = entry.costs.filter(c => (wallet.value[c.item] ?? 0) < c.amount)
    return missing.length
      ? { status: 'unaffordable', missing }
      : { status: 'affordable', missing: [] }
  }

  const byId = new Map(RESEARCH_ENTRIES.map(entry => [entry.id, entry]))

  /** The tree as renderable nodes: roots first, children nested under parents. */
  const tree = computed<ResearchNodeView[]>(() => {
    const build = (entry: ResearchEntry): ResearchNodeView => {
      const { status, missing } = statusOf(entry)
      const parent = entry.parent ? byId.get(entry.parent) : undefined
      return {
        entry,
        status,
        parentTitle: entry.parent ? (parent?.title ?? null) : null,
        missing,
        children: RESEARCH_ENTRIES.filter(child => child.parent === entry.id).map(build),
      }
    }
    // Orphans (a parent the catalogue does not contain) render as roots too,
    // so a docs gap can never hide an upgrade.
    return RESEARCH_ENTRIES
      .filter(entry => !entry.parent || !byId.has(entry.parent))
      .map(build)
  })

  function countStatus(status: ResearchStatus): number {
    let count = 0
    const walk = (nodes: ResearchNodeView[]) => {
      for (const node of nodes) {
        if (node.status === status) count += 1
        walk(node.children)
      }
    }
    walk(tree.value)
    return count
  }

  /** Entries that could be bought if paid for. */
  const availableCount = computed(() => countStatus('affordable') + countStatus('unaffordable'))
  const affordableCount = computed(() => countStatus('affordable'))
  const unlockedCount = computed(() => countStatus('unlocked'))
  const totalCount = RESEARCH_ENTRIES.length

  /**
   * Sync with the engine after a run or debug step: anything the script
   * unlocked itself joins the tree, and when the run started from the wallet
   * the wallet becomes the run's inventory so the balance carries over.
   */
  function syncState(state: TfwrState | null, fromWallet = false) {
    if (!state) return
    if (fromWallet) wallet.value = { ...state.inventory }
    const known = new Set(unlockedIds.value)
    let changed = false
    for (const id of state.unlocked ?? []) {
      const normalized = normalizeUnlockId(id)
      if (known.has(normalized)) continue
      known.add(normalized)
      unlocked.value = [...unlocked.value, id]
      changed = true
    }
    if (changed) options.runner.setUnlocks(unlocked.value)
    options.runner.setWallet(wallet.value)
    persist()
  }

  /** Buys an entry when its parent is unlocked and the wallet covers the cost;
   * the charge hits the wallet the next wallet-backed run starts from. */
  function purchase(id: string): ResearchPurchaseResult {
    const entry = RESEARCH_ENTRIES.find(candidate => candidate.id === id)
    if (!entry) return { purchased: false, title: id, reason: 'locked' }
    const { status, missing } = statusOf(entry)
    if (status === 'unlocked') return { purchased: false, title: entry.title, reason: 'already' }
    if (status === 'locked') return { purchased: false, title: entry.title, reason: 'locked', missing }
    if (status === 'unavailable') return { purchased: false, title: entry.title, reason: 'unavailable' }
    if (status === 'unaffordable') return { purchased: false, title: entry.title, reason: 'unaffordable', missing }

    const next = { ...wallet.value }
    for (const cost of entry.costs) {
      next[cost.item] = Math.max(0, (next[cost.item] ?? 0) - cost.amount)
    }
    wallet.value = next
    unlocked.value = [...unlocked.value, entry.id]
    options.runner.setWallet(wallet.value)
    options.runner.setUnlocks(unlocked.value)
    persist()
    return { purchased: true, title: entry.title }
  }

  /** Clears all progress: unlocks, wallet and the stored copy. */
  function resetProgress() {
    unlocked.value = []
    wallet.value = {}
    options.runner.setUnlocks([])
    options.runner.setWallet({})
    try {
      localStorage.removeItem(STORAGE_KEY)
    }
    catch {
      // Nothing stored to remove.
    }
  }

  return {
    showPanel,
    wallet,
    tree,
    availableCount,
    affordableCount,
    unlockedCount,
    totalCount,
    syncState,
    purchase,
    resetProgress,
  }
}
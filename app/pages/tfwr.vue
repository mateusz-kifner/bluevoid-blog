<script setup lang="ts">
import { computed, onMounted, onScopeDispose, ref, watchEffect } from 'vue'
import { IconLoader, IconPlayerPlayFilled, IconTerminal2, IconPinnedOff, IconX, IconDeviceFloppy, IconBug, IconTrophy } from '@tabler/icons-vue'
import { toast } from 'vue-sonner'
import Editor from '~/components/tfwr/Editor.vue'
import Output from '~/components/tfwr/Output.vue'
import GameBoard from '~/components/tfwr/GameBoard.vue'
import DebuggerPanel from '~/components/tfwr/DebuggerPanel.vue'
import ScriptTabs from '~/components/tfwr/ScriptTabs.vue'
import FloatingWindow from '~/components/tfwr/FloatingWindow.vue'
import ResearchTree from '~/components/tfwr/ResearchTree.vue'
import { Button } from '~/components/ui/button'
import { useEngine } from '~/composables/tfwr/useEngine'
import { useScripts } from '~/composables/tfwr/useScripts'
import { useTfwrDebugger } from '~/composables/tfwr/useTfwrDebugger'
import { useTfwrResearch } from '~/composables/tfwr/useTfwrResearch'
import type { PrefillResult } from '~/utils/tfwr-prefill'
import { createTfwrRunner, type TfwrDebugSnapshot, type TfwrStep } from '~/utils/tfwr-runner'

definePageMeta({
  layout: 'default',
})

useHead({
  title: 'The Farmer Was Replaced - API Simulator',
})

const { scripts, activeIndex, active, hydrate, addScript, duplicateScript, closeScript, renameScript, setActive, save } = useScripts()

function saveCurrent() {
  save()
  const name = active?.name ?? 'untitled'
  toast.success('Saved', { description: `Script "${name}" saved to localStorage` })
}

type ConsoleMode = 'hidden' | 'docked' | 'floating'

const consoleMode = ref<ConsoleMode>('hidden')
const lastVisibleMode = ref<ConsoleMode>('docked')

const output = ref('')
const ticks = ref(0)
const running = ref(false)
const board = ref<any[]>([])
const inventory = ref<Record<string, number>>({})
const itemNames = ref<string[]>([])
const prefill = ref<PrefillResult>({ status: 'none', items: {} })
const droneX = ref(0)
const droneY = ref(0)
const boardSize = ref(32)
const debug = ref(false)

const steps = ref<TfwrStep[]>([])

function setConsoleMode(mode: ConsoleMode) {
  if (mode !== 'hidden') lastVisibleMode.value = mode
  consoleMode.value = mode
}

function toggleConsole() {
  setConsoleMode(consoleMode.value === 'hidden' ? lastVisibleMode.value : 'hidden')
}

function onKeydown(event: KeyboardEvent) {
  if (event.ctrlKey && event.code === 'Backquote') {
    event.preventDefault()
    toggleConsole()
    return
  }
  if ((event.ctrlKey || event.metaKey) && event.code === 'KeyS') {
    event.preventDefault()
    saveCurrent()
  }
}

onMounted(() => {
  hydrate()
  window.addEventListener('keydown', onKeydown)
})
onScopeDispose(() => window.removeEventListener('keydown', onKeydown))

const { getEngine } = useEngine()
const runner = createTfwrRunner(getEngine)

const showDebugger = ref(false)

/** Syncs board, drone, inventory, ticks and console with a debug snapshot. */
function applyDebugSnapshot(snapshot: TfwrDebugSnapshot) {
  if (snapshot.output) output.value += snapshot.output
  if (snapshot.state) {
    board.value = snapshot.state.board
    boardSize.value = snapshot.state.boardSize
    droneX.value = snapshot.state.posX
    droneY.value = snapshot.state.posY
    inventory.value = snapshot.state.inventory
    ticks.value = snapshot.state.ticks
  }
  // The journal doubles as the replay source, so stepping also feeds the map.
  steps.value = dbgJournal.value
  // Research follows the session: script unlocks join the tree and the
  // wallet only carries over when the session started from it.
  syncResearch(snapshot.state, dbgPrefill.value.status === 'none')
}

const {
  started: dbgStarted,
  done: dbgDone,
  busy: dbgBusy,
  total: dbgTotal,
  executed: dbgExecuted,
  journal: dbgJournal,
  vars: dbgVars,
  error: dbgError,
  prefill: dbgPrefill,
  start: dbgStart,
  step: dbgStep,
  runToEnd: dbgRunToEnd,
  reset: dbgReset,
} = useTfwrDebugger({ runner, onSnapshot: applyDebugSnapshot })

const {
  showPanel: showResearch,
  wallet,
  tree: researchTree,
  unlockedCount,
  totalCount,
  syncState: syncResearch,
  purchase: buyResearchEntry,
  resetProgress: resetResearch,
} = useTfwrResearch({ runner })

// The board shows what the drone carries: the persistent wallet until a run
// replaces it with the run's own inventory.
inventory.value = { ...wallet.value }

function buyResearch(id: string) {
  const result = buyResearchEntry(id)
  if (result.purchased) {
    toast.success(`Unlocked ${result.title}`, { description: 'The upgrade now applies to every future run.' })
    return
  }
  const description = result.reason === 'unaffordable' && result.missing?.length
    ? `Need ${result.missing.map(c => `${Math.max(0, c.amount - (wallet.value[c.item] ?? 0))} more ${c.item}`).join(', ')}.`
    : result.reason === 'locked'
      ? 'Unlock its parent upgrade first.'
      : result.reason === 'unavailable'
        ? 'Its cost includes items the simulator does not have.'
        : undefined
  if (result.reason !== 'already') toast.error(`Cannot unlock ${result.title}`, { description })
}

function clearResearch() {
  resetResearch()
  inventory.value = {}
  toast.success('Research progress cleared', { description: 'Wallet and unlocks reset to a fresh save.' })
}

async function startDebug() {
  output.value = ''
  ticks.value = 0
  await loadItemNames()
  const ok = await dbgStart(active.value.code)
  if (!ok) {
    const lines: string[] = []
    if (dbgPrefill.value.status === 'error') {
      lines.push(`Invalid prefill comment:\n${dbgPrefill.value.message}`)
    }
    else if (dbgError.value) {
      const frame = dbgError.value.frame ? ` (${dbgError.value.frame})` : ''
      lines.push(`${dbgError.value.summary}${frame}`)
    }
    output.value = lines.join('\n')
    setConsoleMode(lastVisibleMode.value)
  }
}

async function stepDebug() {
  await dbgStep()
}

async function runToEndDebug() {
  await dbgRunToEnd()
}

function resetDebug() {
  dbgReset()
}

/**
 * The preview always lists the whole item catalogue, so a run reads as a
 * change in amounts instead of a set of items appearing out of nowhere.
 */
const allItems = computed(() => {
  const amounts: Record<string, number> = {}
  for (const name of itemNames.value) amounts[name] = 0
  for (const [name, amount] of Object.entries(inventory.value)) {
    amounts[name] = (amounts[name] ?? 0) + amount
  }
  return amounts
})

async function loadItemNames() {
  try {
    itemNames.value = await runner.getItems()
  }
  catch {
    // The preview stays empty until the engine can answer for the catalogue.
  }
}

/** Statement log lines: each top-level statement with the ticks it cost. */
function stepLines(steps: TfwrStep[]): string[] {
  const lines: string[] = []
  let previous = 0
  for (const step of steps) {
    lines.push(`${step.index}: ${step.code} [${step.ticks - previous}t]`)
    previous = step.ticks
  }
  return lines
}

async function runCode() {
  running.value = true
  output.value = ''
  ticks.value = 0
  // A plain run resets the engine, which invalidates any open debug session.
  dbgReset()
  try {
    const result = await runner.runStepped(active.value.code)
    prefill.value = result.prefill
    await loadItemNames()

    const lines: string[] = []
    if (result.output) lines.push(result.output.trimEnd())
    if (result.status === 'prefill-error') {
      lines.push(`Invalid prefill comment:\n${result.prefill.message}`)
    }
    else if (result.error) {
      const frame = result.error.frame ? ` (${result.error.frame})` : ''
      lines.push(`${result.error.summary}${frame}`)
    }
    if (result.state) {
      board.value = result.state.board
      boardSize.value = result.state.boardSize
      droneX.value = result.state.posX
      droneY.value = result.state.posY
      inventory.value = result.state.inventory
      ticks.value = result.state.ticks
      lines.push('', `Ticks: ${result.state.ticks}`, `Pos: (${result.state.posX}, ${result.state.posY})`)
    }
    steps.value = result.steps ?? []
    if (result.steps.length) lines.push('', 'Statement log:', ...stepLines(result.steps))
    output.value = lines.join('\n')
    syncResearch(result.state, result.prefill.status === 'none')
  }
  catch (e) {
    output.value = String(e)
  }
  finally {
    // Output is only useful if it can be seen: reveal the console after every run.
    setConsoleMode(lastVisibleMode.value)
    running.value = false
  }
}
</script>

<template>
  <div class="w-full px-1 py-2">
    <div class="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_auto] gap-6 items-stretch">
      <div class="flex flex-col gap-4 min-w-0 flex-1 min-h-0">
        <ScriptTabs
          :scripts="scripts"
          :active-index="activeIndex"
          @update:active-index="setActive"
          @add="addScript"
          @duplicate="duplicateScript"
          @close="closeScript"
          @rename="renameScript"
        />
        <Editor
          :code="active.code"
          :running="running"
          @update:code="active.code = $event"
          @save="saveCurrent"
        >
          <template #actions>
            <Button
              size="icon"
              :disabled="running"
              :title="'Save script'"
              @click="saveCurrent"
            >
              <IconDeviceFloppy class="h-4 w-4" />
              <span class="sr-only">Save script</span>
            </Button>
            <Button
              size="icon"
              :disabled="running"
              :title="running ? 'Running…' : 'Run script'"
              @click="runCode"
            >
              <IconLoader v-if="running" class="h-4 w-4 animate-spin" />
              <IconPlayerPlayFilled v-else class="h-4 w-4" />
              <span class="sr-only">Run script</span>
            </Button>
            <Button
              variant="outline"
              size="icon"
              class="bg-background/80 backdrop-blur"
              :title="consoleMode === 'hidden' ? 'Open console' : 'Close console'"
              @click="toggleConsole"
            >
              <IconTerminal2 class="h-4 w-4" />
              <span class="sr-only">Toggle console</span>
            </Button>
            <Button
              variant="outline"
              size="icon"
              class="bg-background/80 backdrop-blur"
              :title="showDebugger ? 'Hide debugger' : 'Show debugger'"
              @click="showDebugger = !showDebugger"
            >
              <IconBug class="h-4 w-4" />
              <span class="sr-only">Toggle debugger</span>
            </Button>
            <Button
              variant="outline"
              size="icon"
              class="bg-background/80 backdrop-blur"
              :title="showResearch ? 'Hide research tree' : 'Show research tree'"
              @click="showResearch = !showResearch"
            >
              <IconTrophy class="h-4 w-4" />
              <span class="sr-only">Toggle research tree</span>
            </Button>
          </template>
        </Editor>
        <DebuggerPanel
          v-if="showDebugger"
          :started="dbgStarted"
          :done="dbgDone"
          :busy="dbgBusy"
          :total="dbgTotal"
          :executed="dbgExecuted"
          :journal="dbgJournal"
          :vars="dbgVars"
          :error="dbgError"
          @start="startDebug"
          @step="stepDebug"
          @continue="runToEndDebug"
          @reset="resetDebug"
        />
        <section v-if="consoleMode === 'docked'">
          <div class="flex items-center justify-between mb-3">
            <h2 class="text-xl font-semibold">Console</h2>
            <div class="flex items-center gap-1">
              <Button variant="ghost" size="icon" title="Float console" @click="setConsoleMode('floating')">
                <IconPinnedOff class="h-4 w-4" />
                <span class="sr-only">Float console</span>
              </Button>
              <Button variant="ghost" size="icon" title="Hide console" @click="setConsoleMode('hidden')">
                <IconX class="h-4 w-4" />
                <span class="sr-only">Hide console</span>
              </Button>
            </div>
          </div>
          <Output :output="output" class="h-96" />
        </section>
      </div>
      <div class="lg:w-[34rem] xl:w-[40rem] space-y-3">
        <GameBoard
          :board="board"
          :board-size="boardSize"
          :drone-x="droneX"
          :drone-y="droneY"
          :inventory="inventory"
          :item-names="itemNames"
          :prefill="prefill"
          :steps="steps"
          v-model:debug="debug"
        />
      </div>
    </div>
    <FloatingWindow
      v-if="consoleMode === 'floating'"
      title="Console"
      :initial-x="40"
      :initial-y="80"
      :initial-width="640"
      :initial-height="420"
      @dock="setConsoleMode('docked')"
      @close="setConsoleMode('hidden')"
    >
      <Output :output="output" class="border-0 rounded-none" />
    </FloatingWindow>
    <ResearchTree
      :open="showResearch"
      :nodes="researchTree"
      :inventory="wallet"
      :unlocked-count="unlockedCount"
      :total-count="totalCount"
      @close="showResearch = false"
      @purchase="buyResearch"
      @reset-progress="clearResearch"
    />
  </div>
</template>

<script setup lang="ts">
/**
 * Presentational debugger panel: starts and steps the debug session, shows
 * progress and the current statement, the run error and the used-variable
 * list synced with the run. All session state comes from the page through
 * props; every action leaves through an event.
 */
import { computed } from 'vue'
import { IconAlertTriangle, IconPlayerPlayFilled, IconPlayerSkipForward, IconRotateClockwise, IconVariable } from '@tabler/icons-vue'
import { Button } from '~/components/ui/button'
import type { TfwrDebugVariable } from '~/composables/tfwr/useTfwrDebugger'
import type { PythonErrorDescription } from '~/utils/python-error'
import type { TfwrStep } from '~/utils/tfwr-runner'

const props = defineProps<{
  started: boolean
  done: boolean
  busy: boolean
  total: number
  executed: number
  journal: TfwrStep[]
  vars: TfwrDebugVariable[]
  error: PythonErrorDescription | null
}>()

const emit = defineEmits<{
  start: []
  step: []
  continue: []
  reset: []
}>()

/** The statement that ran last, shown as the current execution point. */
const currentStep = computed(() => props.journal[props.journal.length - 1] ?? null)
</script>

<template>
  <section class="rounded-lg border bg-card text-card-foreground shadow-sm">
    <div class="flex flex-wrap items-center gap-2 px-3 py-2">
      <h2 class="text-sm font-semibold mr-1">Debugger</h2>
      <Button size="sm" :disabled="started && !done || busy" title="Start a debug session" @click="emit('start')">
        Start
      </Button>
      <Button
        size="sm"
        variant="secondary"
        :disabled="!started || done || busy"
        title="Execute the next statement"
        @click="emit('step')"
      >
        <IconPlayerSkipForward class="h-4 w-4 mr-1" />
        Step
      </Button>
      <Button
        size="sm"
        variant="secondary"
        :disabled="!started || done || busy"
        title="Run until the script ends or errors"
        @click="emit('continue')"
      >
        <IconPlayerPlayFilled class="h-4 w-4 mr-1" />
        Run
      </Button>
      <Button
        size="sm"
        variant="ghost"
        :disabled="!started || busy"
        title="Close the debug session"
        @click="emit('reset')"
      >
        <IconRotateClockwise class="h-4 w-4 mr-1" />
        Reset
      </Button>
      <span v-if="started" class="ml-auto text-xs text-muted-foreground tabular-nums">
        Statement {{ executed }} / {{ total }}
      </span>
    </div>

    <div v-if="started" class="space-y-2 px-3 pb-3">
      <div class="rounded bg-muted px-2 py-1.5 font-mono text-xs">
        <template v-if="currentStep">
          <span class="text-muted-foreground mr-1">{{ currentStep.index }}:</span>{{ currentStep.code }}
          <span class="text-muted-foreground"> [{{ currentStep.ticks }}t]</span>
        </template>
        <span v-else class="text-muted-foreground">Not started yet - press Step to execute the first statement.</span>
      </div>

      <div v-if="error" class="flex items-start gap-1.5 rounded bg-destructive/10 px-2 py-1.5 text-xs text-destructive">
        <IconAlertTriangle class="h-3.5 w-3.5 mt-0.5 shrink-0" />
        <span class="font-mono break-all">{{ error.summary }}<template v-if="error.frame"> ({{ error.frame }})</template></span>
      </div>

      <div>
        <div class="flex items-center gap-1.5 mb-1 text-xs font-medium text-muted-foreground">
          <IconVariable class="h-3.5 w-3.5" />
          Variables
        </div>
        <div class="max-h-48 overflow-y-auto rounded border">
          <table v-if="vars.length" class="w-full text-xs font-mono">
            <tbody>
              <tr v-for="variable in vars" :key="variable.name" class="border-b last:border-0">
                <td class="px-2 py-1 text-muted-foreground whitespace-nowrap align-top">{{ variable.name }}</td>
                <td class="px-2 py-1 break-all">{{ variable.value }}</td>
              </tr>
            </tbody>
          </table>
          <div v-else class="px-2 py-1.5 text-xs text-muted-foreground">No variables yet.</div>
        </div>
      </div>
    </div>
  </section>
</template>
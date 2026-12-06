<script setup lang="ts">
/**
 * Research tree sheet: the game's tech tree as a scrollable list of buyable
 * farm upgrades, with a progress summary and a reset action. Presentation
 * only: nodes come in through props, actions leave through events.
 */
import { IconRotateClockwise } from '@tabler/icons-vue'
import { Button } from '~/components/ui/button'
import { ScrollArea } from '~/components/ui/scroll-area'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '~/components/ui/sheet'
import type { ResearchNodeView } from '~/composables/tfwr/useTfwrResearch'
import ResearchTreeNode from './ResearchTreeNode.vue'

defineProps<{
  open: boolean
  nodes: ResearchNodeView[]
  inventory: Record<string, number>
  unlockedCount: number
  totalCount: number
}>()

const emit = defineEmits<{
  close: []
  purchase: [id: string]
  'reset-progress': []
}>()
</script>

<template>
  <Sheet :open="open" @update:open="(value: boolean) => { if (!value) emit('close') }">
    <SheetContent side="right" class="flex w-full flex-col gap-0 p-0 sm:max-w-md">
      <SheetHeader class="px-4 pt-4 pb-2">
        <SheetTitle>Research tree</SheetTitle>
        <SheetDescription>
          Farm upgrades from the game, bought with the drone's inventory.
          Scripts without a prefill comment continue with what is left.
        </SheetDescription>
      </SheetHeader>
      <ScrollArea class="min-h-0 flex-1">
        <div class="space-y-1.5 px-4 pb-3">
          <ResearchTreeNode
            v-for="node in nodes"
            :key="node.entry.id"
            :node="node"
            :inventory="inventory"
            @purchase="emit('purchase', $event)"
          />
        </div>
      </ScrollArea>
      <div class="flex items-center justify-between border-t px-4 py-2">
        <span class="text-xs text-muted-foreground tabular-nums">
          {{ unlockedCount }} / {{ totalCount }} unlocked
        </span>
        <Button variant="ghost" size="sm" title="Clear all research progress" @click="emit('reset-progress')">
          <IconRotateClockwise class="size-4 mr-1" />
          Reset progress
        </Button>
      </div>
    </SheetContent>
  </Sheet>
</template>
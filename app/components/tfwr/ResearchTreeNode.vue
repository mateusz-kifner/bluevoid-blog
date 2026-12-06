<script setup lang="ts">
/**
 * One research tree node: title, cost, status and the buy action. Renders its
 * children recursively. Purely presentational: everything comes in through
 * props, every action leaves through events.
 */
import { IconCheck, IconLock } from '@tabler/icons-vue'
import { Badge } from '~/components/ui/badge'
import { Button } from '~/components/ui/button'
import type { ResearchNodeView } from '~/composables/tfwr/useTfwrResearch'

const props = defineProps<{
  node: ResearchNodeView
  inventory: Record<string, number>
}>()

const emit = defineEmits<{
  purchase: [id: string]
}>()

/** Formats the missing costs of an unaffordable entry as a hint. */
function missingHint(missing: { item: string, amount: number }[], inventory: Record<string, number>): string {
  return missing.map(c => `Need ${Math.max(0, c.amount - (inventory[c.item] ?? 0))} more ${c.item}`).join(', ')
}
</script>

<template>
  <div class="rounded-md border bg-card px-2.5 py-2">
    <div class="flex items-center gap-2">
      <IconCheck v-if="node.status === 'unlocked'" class="size-4 shrink-0 text-emerald-500" />
      <IconLock v-else-if="node.status === 'locked'" class="size-4 shrink-0 text-muted-foreground" />
      <span class="text-sm font-medium truncate">{{ node.entry.title }}</span>
      <Badge v-if="node.entry.dlc" variant="outline" class="text-[10px] px-1 py-0 shrink-0">Underground</Badge>
      <Badge v-if="node.entry.maxLevel > 1" variant="secondary" class="text-[10px] px-1 py-0 shrink-0">Lv {{ node.entry.maxLevel }}</Badge>
      <Button
        v-if="node.status === 'affordable'"
        size="sm"
        class="ml-auto h-6 px-2 text-xs shrink-0"
        @click="emit('purchase', node.entry.id)"
      >
        Buy
      </Button>
      <Button
        v-else-if="node.status === 'unaffordable' || node.status === 'unavailable'"
        size="sm"
        variant="secondary"
        class="ml-auto h-6 px-2 text-xs shrink-0"
        disabled
        :title="node.status === 'unavailable'
          ? 'Costs items the simulator does not have'
          : missingHint(node.missing, props.inventory)"
      >
        Buy
      </Button>
      <span v-else-if="node.status === 'locked'" class="ml-auto text-xs text-muted-foreground truncate">
        Requires {{ node.parentTitle ?? node.entry.parent }}
      </span>
    </div>
    <p class="mt-0.5 text-xs text-muted-foreground line-clamp-2">{{ node.entry.description }}</p>
    <div class="mt-1 flex flex-wrap gap-1">
      <span
        v-for="cost in node.entry.costs"
        :key="`${cost.item}:${cost.amount}`"
        class="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] tabular-nums"
        :class="node.status === 'unaffordable' && node.missing.some(m => m.item === cost.item) && 'text-destructive'"
      >
        {{ cost.amount }} × {{ cost.item }}
      </span>
    </div>
    <div v-if="node.children.length" class="mt-2 ml-2 space-y-1.5 border-l pl-2.5">
      <ResearchTreeNode
        v-for="child in node.children"
        :key="child.entry.id"
        :node="child"
        :inventory="props.inventory"
        @purchase="emit('purchase', $event)"
      />
    </div>
  </div>
</template>
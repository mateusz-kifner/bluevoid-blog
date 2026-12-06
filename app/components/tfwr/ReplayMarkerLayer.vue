<script setup lang="ts">
/**
 * Draws replay action markers on top of the TFWR board: one small colored
 * Tabler icon per classified statement. Movement markers are directional
 * arrows; everything else gets a type-specific icon and color.
 *
 * Markers are plain CSS-positioned elements inside the (transformed) board
 * wrapper, so they pan and zoom with the grid without extra math.
 */
import type { Component } from 'vue'
import {
  IconArrowNarrowUp,
  IconChefHat,
  IconCoin,
  IconLockOpen,
  IconPig,
  IconSeedling,
  IconShovel,
  IconTool,
  IconTransferVertical,
  IconWheat,
} from '@tabler/icons-vue'
import type { ReplayMarker, TfwrActionType } from '~/utils/tfwr-replay'
import { REPLAY_CELL_SIZE } from '~/utils/tfwr-replay'

const props = defineProps<{
  markers: ReplayMarker[]
  boardSize: number
}>()

const markerMeta: Record<TfwrActionType, { icon: Component, color: string, label: string }> = {
  move: { icon: IconArrowNarrowUp, color: 'text-sky-300', label: 'move' },
  harvest: { icon: IconWheat, color: 'text-amber-300', label: 'harvest' },
  plant: { icon: IconSeedling, color: 'text-green-400', label: 'plant' },
  till: { icon: IconShovel, color: 'text-orange-300', label: 'till' },
  swap: { icon: IconTransferVertical, color: 'text-violet-300', label: 'swap' },
  item: { icon: IconTool, color: 'text-pink-300', label: 'use item' },
  unlock: { icon: IconLockOpen, color: 'text-fuchsia-300', label: 'unlock' },
  flip: { icon: IconCoin, color: 'text-yellow-300', label: 'flip' },
  hat: { icon: IconChefHat, color: 'text-cyan-300', label: 'change hat' },
  piggy: { icon: IconPig, color: 'text-rose-300', label: 'pet the piggy' },
}

/** ArrowNarrowUp points north; rotate it to face the travel direction. */
const moveRotation: Record<NonNullable<ReplayMarker['direction']>, number> = {
  up: 0,
  right: 90,
  down: 180,
  left: 270,
}

function meta(marker: ReplayMarker) {
  return markerMeta[marker.type]
}

function markerStyle(marker: ReplayMarker) {
  return {
    left: `${(marker.x + 0.5) * REPLAY_CELL_SIZE}px`,
    top: `${(props.boardSize - 1 - marker.y + 0.5) * REPLAY_CELL_SIZE}px`,
    opacity: marker.opacity,
  }
}

function iconStyle(marker: ReplayMarker) {
  const rotation = marker.direction ? moveRotation[marker.direction] : undefined
  return rotation === undefined ? undefined : { transform: `rotate(${rotation}deg)` }
}
</script>

<template>
  <div v-if="markers.length" class="absolute inset-0 pointer-events-none">
    <span
      v-for="marker in markers"
      :key="marker.key"
      class="absolute flex h-4 w-4 -translate-x-1/2 -translate-y-1/2 items-center justify-center transition-opacity duration-150"
      :class="meta(marker).color"
      :style="markerStyle(marker)"
      :title="meta(marker).label"
    >
      <component
        :is="meta(marker).icon"
        class="h-3.5 w-3.5 drop-shadow-[0_1px_1px_rgba(0,0,0,0.9)]"
        :style="iconStyle(marker)"
      />
    </span>
  </div>
</template>
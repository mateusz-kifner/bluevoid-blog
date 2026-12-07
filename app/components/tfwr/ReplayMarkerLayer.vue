<script setup lang="ts">
/**
 * Draws replay action markers on top of the TFWR board: one small colored
 * Tabler icon per classified statement. Movement markers are directional
 * arrows; everything else gets a type-specific icon and color.
 *
 * Markers are plain CSS-positioned elements inside the (transformed) board
 * wrapper, so they pan and zoom with the grid without extra math.
 */
import type { ReplayMarker } from '~/utils/tfwr-replay'
import { REPLAY_CELL_SIZE } from '~/utils/tfwr-replay'
import { MARKER_META, MOVE_ROTATION } from '~/utils/tfwr-marker-meta'

const props = defineProps<{
  markers: ReplayMarker[]
  boardSize: number
}>()

function meta(marker: ReplayMarker) {
  return MARKER_META[marker.type]
}

function markerStyle(marker: ReplayMarker) {
  return {
    left: `${(marker.x + 0.5) * REPLAY_CELL_SIZE}px`,
    top: `${(props.boardSize - 1 - marker.y + 0.5) * REPLAY_CELL_SIZE}px`,
    opacity: marker.opacity,
  }
}

function iconStyle(marker: ReplayMarker) {
  const rotation = marker.direction ? MOVE_ROTATION[marker.direction] : undefined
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
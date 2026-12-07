<script setup lang="ts">
/**
 * 3D (three.js) twin of Map.vue: same props, same functionality (pan/zoom,
 * drone marker, replay trail + action markers, hover tooltips, debug info),
 * so the two views are interchangeable. The scene itself lives in
 * `app/utils/tfwr-3d-scene.ts`; this component only binds it to Vue state and
 * renders the HTML overlays (markers, tooltip, controls) on top of the canvas.
 */
import { computed, onMounted, onScopeDispose, ref, shallowRef, watch } from 'vue'
import { IconZoomIn, IconZoomOut, IconMaximize } from '@tabler/icons-vue'
import { Button } from '~/components/ui/button'
import { REPLAY_WINDOW_SIZE_DEFAULT, useTfwrReplayWindow } from '~/composables/tfwr/useTfwrReplayWindow'
import { MARKER_META, MOVE_ROTATION } from '~/utils/tfwr-marker-meta'
import type { ReplayMarker } from '~/utils/tfwr-replay'
import type { Tfwr3DScene } from '~/utils/tfwr-3d-scene'

const props = defineProps<{
  board: any[]
  boardSize: number
  droneX: number
  droneY: number
  debug: boolean
  steps?: any[]
  replayIndex?: number
  replayPlaying?: boolean
  replaySpeed?: number
  replayWindowSize?: number
}>()

// Same interface as Map.vue (unused here, but keeps the views interchangeable).
defineEmits<{
  'update:debug': [value: boolean]
}>()

const containerEl = ref<HTMLElement | null>(null)
const canvasEl = ref<HTMLCanvasElement | null>(null)

const scene = shallowRef<Tfwr3DScene | null>(null)
/** Bumped after every camera move so projected overlays recompute. */
const cameraVersion = ref(0)
const zoomPercent = ref(100)
const tooltip = ref<{ left: number; top: number; text: string } | null>(null)
let dragging = false
let disposed = false

// Trail math is shared with the 2D map through the same composable.
const { replayPoints, replayMarkers } = useTfwrReplayWindow({
  steps: () => props.steps ?? [],
  index: () => props.replayIndex ?? -1,
  size: () => props.replayWindowSize ?? REPLAY_WINDOW_SIZE_DEFAULT,
  boardSize: () => props.boardSize,
})

// Markers are the same DOM icons as the 2D layer, positioned by projecting
// their board cell through the 3D camera.
const projectedMarkers = computed(() => {
  void cameraVersion.value
  const current = scene.value
  if (!current) return []
  const out: { key: string; marker: ReplayMarker; left: number; top: number }[] = []
  for (const marker of replayMarkers.value) {
    const point = current.project(marker.x, marker.y, 0.35)
    if (point) out.push({ key: marker.key, marker, ...point })
  }
  return out
})

function iconStyle(marker: ReplayMarker) {
  const rotation = marker.direction ? MOVE_ROTATION[marker.direction] : undefined
  return rotation === undefined ? undefined : { transform: `rotate(${rotation}deg)` }
}

// Tooltip mirrors the 2D tiles: hover a cell to inspect it; debug mode adds
// the raw cell JSON.
function updateTooltip(event: PointerEvent) {
  if (!scene.value || dragging) {
    tooltip.value = null
    return
  }
  const cell = scene.value.cellAt(event.clientX, event.clientY)
  const rect = containerEl.value?.getBoundingClientRect()
  if (!cell || !rect) {
    tooltip.value = null
    return
  }
  const data = props.board?.[props.board.length - 1 - cell.y]?.[cell.x] ?? null
  const lines = [`Cell ${cell.x},${cell.y}`]
  if (data) {
    lines.push(`Ground: ${data.ground || 'None'}`)
    lines.push(`Entity: ${data.entity || 'None'}`)
    lines.push(`Water: ${((data.water_level ?? 0) * 100).toFixed(1)}%  Fert: ${((data.fertiliser_level ?? 0) * 100).toFixed(1)}%`)
    lines.push(`Growth: ${((data.growth ?? 0) * 100).toFixed(1)}%`)
    if (props.debug) lines.push(JSON.stringify(data))
  }
  if (props.droneX === cell.x && props.droneY === cell.y) lines.push('Drone here')
  tooltip.value = {
    left: event.clientX - rect.left,
    top: event.clientY - rect.top - 12,
    text: lines.join('\n'),
  }
}

function onPointerLeave() {
  tooltip.value = null
}

function onPointerDownCapture() {
  dragging = true
  tooltip.value = null
}

function onPointerUpWindow() {
  dragging = false
}

async function mountScene() {
  if (!canvasEl.value) return
  // three.js is only pulled in when the 3D view is first shown.
  const { Tfwr3DScene } = await import('~/utils/tfwr-3d-scene')
  if (!canvasEl.value || disposed) return
  const instance = new Tfwr3DScene(canvasEl.value, {
    onCameraChange: () => {
      cameraVersion.value++
      zoomPercent.value = scene.value?.getZoomPercent() ?? 100
    },
  })
  instance.bind()
  scene.value = instance
  zoomPercent.value = instance.getZoomPercent()
  instance.setBoard(props.board, props.boardSize)
  instance.setDrone(props.droneX, props.droneY)
  instance.setTrail(replayPoints.value)
}

onMounted(() => {
  mountScene()
  window.addEventListener('pointerup', onPointerUpWindow)
})

onScopeDispose(() => {
  disposed = true
  scene.value?.dispose()
  scene.value = null
  window.removeEventListener('pointerup', onPointerUpWindow)
})

watch(() => [props.board, props.boardSize], () => {
  scene.value?.setBoard(props.board, props.boardSize)
})

watch(() => [props.droneX, props.droneY], () => {
  scene.value?.setDrone(props.droneX, props.droneY)
})

watch(replayPoints, (points) => {
  scene.value?.setTrail(points)
})
</script>

<template>
  <div class="select-none">
    <div
      ref="containerEl"
      class="relative overflow-hidden rounded border bg-gray-950 cursor-grab active:cursor-grabbing touch-none"
      style="height: min(45rem, 90vw)"
      @pointerdown.capture="onPointerDownCapture"
      @pointermove="updateTooltip"
      @pointerleave="onPointerLeave"
    >
      <canvas ref="canvasEl" class="block h-full w-full" />

      <!-- Projected replay markers; same icons/colors as the 2D layer. -->
      <div class="pointer-events-none absolute inset-0 overflow-hidden">
        <span
          v-for="{ key, marker, left, top } in projectedMarkers"
          :key="key"
          class="absolute flex h-4 w-4 -translate-x-1/2 -translate-y-1/2 items-center justify-center transition-opacity duration-150"
          :class="MARKER_META[marker.type].color"
          :style="{ left: `${left}px`, top: `${top}px`, opacity: marker.opacity }"
          :title="MARKER_META[marker.type].label"
        >
          <component
            :is="MARKER_META[marker.type].icon"
            class="h-3.5 w-3.5 drop-shadow-[0_1px_1px_rgba(0,0,0,0.9)]"
            :style="iconStyle(marker)"
          />
        </span>
      </div>

      <!-- Hover tooltip, styled like the 2D tile tooltips. -->
      <div
        v-if="tooltip"
        class="pointer-events-none absolute z-30 max-w-[320px] -translate-y-full rounded-md border border-border bg-popover px-2.5 py-1.5 font-mono text-[10px] leading-snug whitespace-pre-line text-popover-foreground shadow"
        :style="{ left: `${tooltip.left}px`, top: `${tooltip.top}px`, transform: 'translate(-50%, -100%)' }"
      >{{ tooltip.text }}</div>

      <div class="pointer-events-none absolute bottom-2 left-2 text-[10px] font-mono text-muted-foreground">
        {{ zoomPercent }}% · drag to pan, scroll to zoom
      </div>
      <div class="absolute bottom-2 right-2 flex items-center gap-1">
        <Button variant="secondary" size="icon" class="h-7 w-7" title="Zoom in" @click="scene?.zoomBy(1.25)">
          <IconZoomIn class="h-4 w-4" />
          <span class="sr-only">Zoom in</span>
        </Button>
        <Button variant="secondary" size="icon" class="h-7 w-7" title="Zoom out" @click="scene?.zoomBy(1 / 1.25)">
          <IconZoomOut class="h-4 w-4" />
          <span class="sr-only">Zoom out</span>
        </Button>
        <Button variant="secondary" size="icon" class="h-7 w-7" title="Reset view" @click="scene?.reset()">
          <IconMaximize class="h-4 w-4" />
          <span class="sr-only">Reset view</span>
        </Button>
      </div>
    </div>
  </div>
</template>
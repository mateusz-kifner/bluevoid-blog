/**
 * Marker metadata shared by the 2D replay layer (DOM icons) and the 3D map's
 * projected overlay, so both views use the same icons, colors and labels.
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
import type { TfwrActionType } from '~/utils/tfwr-replay'

export interface MarkerMeta {
  icon: Component
  color: string
  label: string
}

export const MARKER_META: Record<TfwrActionType, MarkerMeta> = {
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
export const MOVE_ROTATION: Record<'up' | 'down' | 'left' | 'right', number> = {
  up: 0,
  right: 90,
  down: 180,
  left: 270,
}
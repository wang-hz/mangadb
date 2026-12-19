import { useSyncExternalStore } from 'react'
import { turnFrame, type PageAnimation } from '../../utils/readerLayout'

export const TURN_EASING = 'cubic-bezier(.22,.61,.36,1)'

export function turnStyle(
  effect: PageAnimation, progress: number, entrySide: 1 | -1, incoming: boolean, vertical: boolean,
) {
  const frame = turnFrame(effect, progress, entrySide, incoming)
  return {
    transform: `translate${vertical ? 'Y' : 'X'}(${frame.offset * 100}%)`,
    opacity: frame.opacity,
    zIndex: frame.layer,
    boxShadow: frame.shadow ? `0 0 26px 4px rgba(0, 0, 0, ${frame.shadow})` : 'none',
  }
}

const query = '(prefers-reduced-motion: reduce)'

function observeMotion(update: () => void) {
  const media = window.matchMedia(query)
  media.addEventListener('change', update)
  return () => media.removeEventListener('change', update)
}

export function useReducedMotion() {
  return useSyncExternalStore(observeMotion, () => window.matchMedia(query).matches)
}

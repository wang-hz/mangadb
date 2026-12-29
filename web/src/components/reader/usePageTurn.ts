import { useCallback, useLayoutEffect, useRef } from 'react'
import { settleDuration, type ReaderPreferences } from '../../utils/readerLayout'
import type { pageDrag } from './pageDrag'
import { TURN_EASING, turnStyle, useReducedMotion } from './turnStyle'

interface PageTurnOptions {
  pageIndex: number
  previous?: number
  next?: number
  vertical: boolean
  rtl: boolean
  preferences: ReaderPreferences
  paused: boolean
  onPageChange: (index: number) => void
}

interface Motion {
  forward: boolean
  destination: number
  layers: { node: HTMLDivElement; frame: (progress: number) => ReturnType<typeof turnStyle> }[]
  animations?: Animation[]
  queued?: boolean
}

export function usePageTurn({
  pageIndex, previous, next, vertical, rtl, preferences, paused, onPageChange,
}: PageTurnOptions) {
  const currentSpread = useRef<HTMLDivElement>(null)
  const motion = useRef<Motion>()
  const request = useRef<(forward: boolean) => void>()
  const effect = useReducedMotion() ? 'none' : preferences.pageAnimation
  const duration = preferences.pageAnimationDuration

  const reset = useCallback(() => {
    const current = motion.current
    motion.current = undefined
    current?.animations?.forEach(animation => animation.cancel())
    // The spread wrappers reserve their inline styles exclusively for dragging.
    current?.layers.forEach(({ node }) => node.removeAttribute('style'))
  }, [])

  useLayoutEffect(() => reset, [reset, paused, effect, duration, vertical, rtl])

  // Stable spread keys keep both nodes alive when the parent accepts a turn.
  // The same pair and transforms are used while dragging and while settling.
  function prepare(forward: boolean): Motion | undefined {
    if (motion.current?.forward === forward && !motion.current.animations) return motion.current
    reset()
    const from = currentSpread.current
    const to = forward ? from?.nextElementSibling : from?.previousElementSibling
    if (effect === 'none' || !from || !(to instanceof HTMLDivElement)) return
    const side = forward !== rtl ? 1 : -1
    motion.current = {
      forward,
      destination: pageIndex,
      layers: [from, to].map(node => {
        node.style.visibility = 'visible'
        return { node, frame: progress => turnStyle(effect, progress, side, node === to, vertical) }
      }),
    }
    return motion.current
  }

  function turn(forward: boolean, progress = 0, accepted = true) {
    if (paused) return
    if (motion.current?.animations) {
      if (accepted) motion.current.queued = forward
      return
    }
    const destination = forward ? next : previous
    if (destination === undefined) return reset()
    const end = accepted ? 1 : 0
    const ms = settleDuration(duration, Math.abs(end - progress))
    const current = prepare(forward)
    if (current && ms > 0 && typeof current.layers[0].node.animate === 'function') {
      current.destination = accepted ? destination : pageIndex
      current.animations = current.layers.map(({ node, frame }) =>
        node.animate([frame(progress), frame(end)], { duration: ms, easing: TURN_EASING, fill: 'both' }))
      current.animations[0].onfinish = () => {
        if (motion.current !== current) return
        reset()
        if (current.queued !== undefined) request.current?.(current.queued)
      }
    } else {
      reset()
    }
    // The page is committed on confirmation, so dismissal or rotation during
    // the animation cannot lose the new position. Rebounds never reach storage.
    if (accepted) onPageChange(destination)
  }

  useLayoutEffect(() => {
    request.current = turn
    if (motion.current && motion.current.destination !== pageIndex) reset()
  })

  function drag(step: ReturnType<ReturnType<typeof pageDrag>>, release: boolean) {
    if (paused || step.tap) return
    // A new drag can take over a confirmed turn. Clear both sides when
    // reversing to avoid leaving the previously exposed neighbour visible.
    if (step.forward === undefined) return reset()
    if (release) return turn(step.forward, step.progress, step.accepted)
    const current = prepare(step.forward)
    if (!current) return
    for (const { node, frame } of current.layers) Object.assign(node.style, frame(step.progress))
  }

  return { turn, reset, currentSpread, drag }
}

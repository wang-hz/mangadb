import { useCallback, useLayoutEffect, useRef, type PointerEvent } from 'react'
import { settleDuration, type ReaderPreferences } from '../../utils/readerLayout'
import { pageDrag } from './pageDrag'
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

const zoomed = () => (window.visualViewport?.scale ?? 1) > 1

export function usePageTurn({
  pageIndex, previous, next, vertical, rtl, preferences, paused, onPageChange,
}: PageTurnOptions) {
  const currentSpread = useRef<HTMLDivElement>(null)
  const pointer = useRef<{ id: number; sample: ReturnType<typeof pageDrag> }>()
  const motion = useRef<Motion>()
  const request = useRef<(forward: boolean) => void>()
  const effect = useReducedMotion() ? 'none' : preferences.pageAnimation
  const duration = preferences.pageAnimationDuration

  const clearMotion = useCallback(() => {
    const current = motion.current
    motion.current = undefined
    current?.animations?.forEach(animation => animation.cancel())
    // The spread wrappers reserve their inline styles exclusively for dragging.
    current?.layers.forEach(({ node }) => node.removeAttribute('style'))
  }, [])

  const reset = useCallback(() => {
    pointer.current = undefined
    clearMotion()
  }, [clearMotion])

  useLayoutEffect(() => {
    const hide = () => { if (document.hidden) reset() }
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('pagehide', reset)
    window.addEventListener('blur', reset)
    window.addEventListener('resize', reset)
    window.visualViewport?.addEventListener('resize', reset)
    return () => {
      document.removeEventListener('visibilitychange', hide)
      window.removeEventListener('pagehide', reset)
      window.removeEventListener('blur', reset)
      window.removeEventListener('resize', reset)
      window.visualViewport?.removeEventListener('resize', reset)
      reset()
    }
  }, [reset, paused, effect, duration, vertical, rtl, preferences.pagedLayout, preferences.firstPageAlone])

  // Stable spread keys keep both nodes alive when the parent accepts a turn.
  // The same pair and transforms are used while dragging and while settling.
  function prepare(forward: boolean): Motion | undefined {
    if (motion.current?.forward === forward && !motion.current.animations) return motion.current
    clearMotion()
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
    pointer.current = undefined
    const destination = forward ? next : previous
    if (destination === undefined) return clearMotion()
    const end = accepted ? 1 : 0
    const ms = settleDuration(duration, Math.abs(end - progress))
    const current = prepare(forward)
    if (current && ms > 0 && typeof current.layers[0].node.animate === 'function') {
      current.destination = accepted ? destination : pageIndex
      current.animations = current.layers.map(({ node, frame }) =>
        node.animate([frame(progress), frame(end)], { duration: ms, easing: TURN_EASING, fill: 'both' }))
      current.animations[0].onfinish = () => {
        if (motion.current !== current) return
        clearMotion()
        if (current.queued !== undefined) request.current?.(current.queued)
      }
    } else {
      clearMotion()
    }
    // The page is committed on confirmation, so dismissal or rotation during
    // the animation cannot lose the new position. Rebounds never reach storage.
    if (accepted) onPageChange(destination)
  }

  useLayoutEffect(() => {
    request.current = turn
    if (motion.current && motion.current.destination !== pageIndex) reset()
  })

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    if (paused || !event.isPrimary || event.button !== 0 || zoomed()) {
      reset()
      return
    }
    const surface = event.currentTarget
    surface.setPointerCapture(event.pointerId)
    const extent = vertical ? surface.clientHeight : surface.clientWidth
    pointer.current = { id: event.pointerId, sample: pageDrag(event, vertical, rtl, extent) }
  }

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    const drag = pointer.current
    if (!drag || drag.id !== event.pointerId || paused) return
    if (zoomed()) return reset()
    const step = drag.sample(event)
    if (step.tap) return
    // A new drag can take over a confirmed turn. Clear both sides when
    // reversing to avoid leaving the previously exposed neighbour visible.
    if (step.forward === undefined) return clearMotion()
    const current = prepare(step.forward)
    if (!current) return
    for (const { node, frame } of current.layers) Object.assign(node.style, frame(step.progress))
  }

  const onPointerUp = (event: PointerEvent<HTMLElement>) => {
    const drag = pointer.current
    if (!drag || drag.id !== event.pointerId) return
    pointer.current = undefined
    if (paused || zoomed()) return reset()
    const step = drag.sample(event)
    if (step.tap) {
      const rect = event.currentTarget.getBoundingClientRect()
      const side = vertical ? event.clientY - rect.top > rect.height / 2 : event.clientX - rect.left > rect.width / 2
      turn(side !== rtl)
    } else if (step.forward !== undefined) {
      turn(step.forward, step.progress, step.accepted)
    } else {
      reset()
    }
  }

  return { turn, reset, currentSpread, surface: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: reset } }
}

import { useCallback, useEffect, useLayoutEffect, useRef } from 'react'
import { AppState, Platform } from 'react-native'
import { Gesture } from 'react-native-gesture-handler'
import { cancelAnimation, runOnJS, useSharedValue, withTiming } from 'react-native-reanimated'
import { settleDuration, shouldTurn, type PageAnimation, type PageAnimationDuration } from '@/utils/readerLayout'
import { pageTiming, usePageMotionReduced } from './pageMotion'

type Delta = -1 | 1

interface TurnOptions {
  spreadIndex: number
  previous?: number
  next?: number
  nextInPlace: boolean
  vertical: boolean
  rtl: boolean
  extent: number
  epoch: number
  animation: PageAnimation
  duration: PageAnimationDuration
  disableDrag: boolean
  paused: boolean
  onPageChange: (pageIndex: number) => void
}

export function usePageTurn({
  spreadIndex, previous, next, nextInPlace, vertical, rtl, extent, epoch,
  animation, duration, disableDrag, paused, onPageChange,
}: TurnOptions) {
  const reducedMotion = usePageMotionReduced()
  const effect = reducedMotion ? 'none' : animation
  const origin = useSharedValue(spreadIndex)
  const position = useSharedValue(spreadIndex)
  const settling = useSharedValue(false)
  const drag = useSharedValue(-1)
  const touchStart = useSharedValue(0)
  const revision = useRef(0)
  const gestureRevision = useSharedValue(0)
  const flight = useRef<{ target: number; queued?: Delta } | null>(null)
  const committed = useRef(spreadIndex)
  const turnRef = useRef<(delta: Delta) => void>(() => {})

  // Never infer a logical page from an interrupted animation's fractional offset.
  const reset = useCallback((target = committed.current) => {
    gestureRevision.value = ++revision.current
    flight.current = null
    drag.value = -1
    settling.value = false
    cancelAnimation(position)
    committed.current = target
    origin.value = target
    position.value = target
  }, [drag, gestureRevision, origin, position, settling])

  useLayoutEffect(() => {
    if (spreadIndex !== committed.current) reset(spreadIndex)
  }, [reset, spreadIndex])

  useLayoutEffect(() => {
    if (paused || disableDrag) reset()
  }, [paused, disableDrag, reset])

  useLayoutEffect(() => () => reset(), [epoch, vertical, rtl, effect, duration, reset])

  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state !== 'active') reset()
    })
    return () => subscription.remove()
  }, [reset])

  const finish = (token: number) => {
    if (token !== revision.current || !flight.current) return
    const { queued, target } = flight.current
    flight.current = null
    origin.value = target
    settling.value = false
    if (queued !== undefined) turnRef.current(queued)
  }

  const settle = (delta: Delta | 0, travel = 0, token = revision.current) => {
    if (token !== revision.current || paused) return
    if (flight.current) {
      if (delta) flight.current.queued = delta
      return
    }
    const page = delta === 1 ? next : delta === -1 ? previous : undefined
    const inPlace = delta === 1 && nextInPlace
    const advance = page !== undefined && !inPlace
    const target = spreadIndex + (advance ? delta : 0)
    const ms = effect === 'none' ? 0 : settleDuration(duration, advance ? 1 - travel : travel)
    if (ms > 0) {
      const id = ++revision.current
      gestureRevision.value = id
      drag.value = -1
      settling.value = true
      flight.current = { target }
      committed.current = target
      position.value = withTiming(target, pageTiming(ms), finished => {
        if (finished) runOnJS(finish)(id)
      })
    } else {
      reset(target)
    }
    // Commit on acceptance, not on animation completion. Exiting, rotating or
    // backgrounding during the transition then persists the intended page.
    if (page !== undefined) onPageChange(page)
  }
  turnRef.current = settle

  const sign = rtl ? 1 : -1
  const canAdvance = next !== undefined && !nextInPlace
  const canRetreat = previous !== undefined
  const pan = Gesture.Pan()
    .enabled(!disableDrag && !paused && extent > 0)
    .maxPointers(1)
    .onBegin(event => {
      // Pan resets translation on activation. Measure from touch-down so the
      // activation distance still counts toward a short flick or quarter turn.
      touchStart.value = vertical ? event.absoluteY : event.absoluteX
    })
    .onTouchesDown((event, manager) => {
      // maxPointers alone only rejects multi-touch before activation.
      if (event.numberOfTouches > 1) {
        if (drag.value !== -1 && !settling.value) position.value = origin.value
        drag.value = -1
        manager.fail()
      }
    })
    .onStart(() => {
      drag.value = gestureRevision.value
    })
    .onUpdate(event => {
      if (drag.value < 0 || settling.value || effect === 'none') return
      const distance = sign * ((vertical ? event.absoluteY : event.absoluteX) - touchStart.value)
      const progress = Math.min(canAdvance ? 1 : 0, Math.max(canRetreat ? -1 : 0, distance / extent))
      position.value = origin.value + progress
    })
    .onFinalize((event, success) => {
      if (drag.value < 0) return
      const token = drag.value
      drag.value = -1
      const distance = sign * ((vertical ? event.absoluteY : event.absoluteX) - touchStart.value)
      const velocity = sign * (vertical ? event.velocityY : event.velocityX)
      const delta = success && shouldTurn(distance, velocity, extent) ? (distance > 0 ? 1 : -1) : 0
      const travel = settling.value ? 0 : Math.abs(position.value - origin.value)
      runOnJS(settle)(delta, travel, token)
    })
  if (vertical) pan.activeOffsetY([-10, 10]).failOffsetX([-16, 16])
  else pan.activeOffsetX([-10, 10]).failOffsetY([-16, 16])
  if (Platform.OS === 'ios') pan.hitSlop({ left: -24 })

  return { pan, effect, origin, position, turn: settle, reset }
}

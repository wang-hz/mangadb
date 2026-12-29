import { MinusOutlined, PlusOutlined } from '@ant-design/icons'
import { useCallback, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { FIT, imageZoom, pageTap, pinchFocus, type Point, type Zoom } from '../../utils/readerGestures'
import type { ReaderPreferences } from '../../utils/readerLayout'
import { pageDrag } from './pageDrag'
import type { PagedLayout } from './usePagedLayout'
import type { usePageTurn } from './usePageTurn'
import './zoom.css'

interface GestureOptions {
  pageIndex: number
  jumpRevision: number
  paused: boolean
  preferences: ReaderPreferences
  onToggleControls: (visible?: boolean) => void
  paging?: PagedLayout & ReturnType<typeof usePageTurn>
}

interface Gesture {
  image: HTMLImageElement | null
  points: Map<number, Point>
  sample: ReturnType<typeof pageDrag>
  pinched: boolean
  started: number
}

interface PendingTap extends Point {
  image: HTMLImageElement
  timer: number
}

export function useReaderGestures({
  pageIndex, jumpRevision, paused, preferences, onToggleControls, paging,
}: GestureOptions) {
  const { t } = useTranslation()
  const surface = useRef<HTMLElement>(null)
  const gesture = useRef<Gesture>()
  const pending = useRef<PendingTap>()
  const zooms = useRef(new Map<HTMLImageElement, Zoom>())
  const [zoomed, setZoomed] = useState(false)
  const { doubleTapZoomScale } = preferences
  const resetTurn = paging?.reset
  const vertical = paging?.vertical ?? preferences.scrollAxis === 'vertical'

  const cancelTap = useCallback(() => {
    clearTimeout(pending.current?.timer)
    pending.current = undefined
  }, [])

  const cancelInput = useCallback(() => {
    cancelTap()
    gesture.current = undefined
  }, [cancelTap])

  const cancel = useCallback(() => {
    cancelInput()
    resetTurn?.()
  }, [cancelInput, resetTurn])

  // Apply transforms to the images only. Their frames are the stable references
  // for scroll progress, and either page of a pair can be zoomed independently.
  const apply = useCallback((image: HTMLImageElement, zoom: Zoom, animate = false) => {
    image.classList.toggle('reader-zoom-animated', animate)
    zooms.current.delete(image)
    if (zoom.scale === 1) {
      image.style.removeProperty('transform')
    } else {
      zooms.current.set(image, zoom)
      image.style.transform = `translate(${zoom.x}px, ${zoom.y}px) scale(${zoom.scale})`
    }
    setZoomed(zooms.current.size > 0)
  }, [])

  const resetZoom = useCallback((animate = false) => {
    cancelInput()
    for (const image of zooms.current.keys()) apply(image, FIT, animate)
  }, [apply, cancelInput])

  useLayoutEffect(() => {
    resetTurn?.()
    resetZoom()
  }, [jumpRevision, resetZoom, resetTurn, vertical, paging?.spreads, preferences.pagedDirection, preferences.pagedFit])

  useLayoutEffect(() => {
    const resize = () => { resetTurn?.(); resetZoom() }
    const hide = () => { if (document.hidden) cancel() }
    window.addEventListener('resize', resize)
    window.visualViewport?.addEventListener('resize', cancel)
    window.addEventListener('blur', cancel)
    window.addEventListener('pagehide', cancel)
    document.addEventListener('visibilitychange', hide)
    return () => {
      window.removeEventListener('resize', resize)
      window.visualViewport?.removeEventListener('resize', cancel)
      window.removeEventListener('blur', cancel)
      window.removeEventListener('pagehide', cancel)
      document.removeEventListener('visibilitychange', hide)
      cancel()
    }
  }, [cancel, resetTurn, resetZoom, paused, doubleTapZoomScale])

  const currentImage = () => surface.current?.querySelector<HTMLImageElement>(`img[data-page="${pageIndex}"]`) ?? null
  const changeScale = (delta: number) => {
    cancel()
    if (!delta) return resetZoom(true)
    const image = [...zooms.current.keys()].pop() ?? currentImage()
    if (!image) return
    const frame = image.parentElement!.getBoundingClientRect()
    const center = {
      x: (Math.max(0, frame.left) + Math.min(window.innerWidth, frame.right)) / 2,
      y: (Math.max(0, frame.top) + Math.min(window.innerHeight, frame.bottom)) / 2,
    }
    const zoom = zooms.current.get(image) ?? FIT
    apply(image, imageZoom(zoom, zoom.scale + delta, frame, center), true)
  }

  useLayoutEffect(() => {
    if (paused) return
    const key = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey ||
        (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable]'))) return
      if (event.key === '+' || event.key === '=') changeScale(1)
      else if (event.key === '-') changeScale(-1)
      else if (event.key === '0' || (zoomed && event.key === 'Escape')) changeScale(0)
      else if (zoomed && event.key.startsWith('Arrow')) {
        const image = [...zooms.current.keys()].pop()!
        const zoom = zooms.current.get(image)!
        const x = event.key === 'ArrowLeft' ? 80 : event.key === 'ArrowRight' ? -80 : 0
        const y = event.key === 'ArrowUp' ? 80 : event.key === 'ArrowDown' ? -80 : 0
        apply(image, imageZoom(zoom, zoom.scale, image.parentElement!.getBoundingClientRect(), FIT, { x, y }))
      } else return
      event.preventDefault()
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  })

  function tap(point: Point, image: HTMLImageElement | null) {
    const single = () => {
      pending.current = undefined
      if (!paging || zooms.current.size || !surface.current) return onToggleControls()
      const rect = surface.current.getBoundingClientRect()
      const position = vertical ? (point.y - rect.top) / rect.height : (point.x - rect.left) / rect.width
      const action = pageTap(position, paging.rtl)
      if (action === 'controls') return onToggleControls()
      if (paging[action] === undefined) return onToggleControls(true)
      paging.turn(action === 'next')
    }
    if (!doubleTapZoomScale || !image) return single()
    const previous = pending.current
    cancelTap()
    if (previous?.image === image && Math.hypot(point.x - previous.x, point.y - previous.y) <= 24) {
      resetTurn?.()
      const frame = image.parentElement!.getBoundingClientRect()
      apply(image, zooms.current.has(image) ? FIT : imageZoom(FIT, doubleTapZoomScale, frame, point), true)
      return
    }
    pending.current = { ...point, image, timer: window.setTimeout(single, 260) }
  }

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    if (paused || event.button !== 0 || (window.visualViewport?.scale ?? 1) > 1) return
    const root = event.currentTarget
    const point = { x: event.clientX, y: event.clientY }
    if (event.isPrimary) {
      const image = event.target instanceof HTMLImageElement ? event.target : currentImage()
      const previous = pending.current
      if (previous?.image === image && Math.hypot(point.x - previous.x, point.y - previous.y) <= 24) {
        clearTimeout(previous.timer)
      }
      const extent = vertical ? root.clientHeight : root.clientWidth
      gesture.current = {
        image, points: new Map(), pinched: false, started: event.timeStamp,
        sample: pageDrag(event, vertical, paging?.rtl ?? false, extent),
      }
    } else if (gesture.current) {
      cancelTap()
      resetTurn?.()
      gesture.current.pinched = true
    }
    if (!gesture.current) return
    root.setPointerCapture(event.pointerId)
    gesture.current.points.set(event.pointerId, point)
  }

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    const active = gesture.current
    if (!active || paused) return
    const { points, image } = active
    const from = points.get(event.pointerId)
    if (!from) return
    const to = { x: event.clientX, y: event.clientY }
    points.set(event.pointerId, to)
    const step = active.sample(event)
    if (!step.tap) cancelTap()
    if (!active.pinched && !zooms.current.size) return paging?.drag(step, false)
    if (!image || points.size > 2) return
    const frame = image.parentElement!.getBoundingClientRect()
    const zoom = zooms.current.get(image) ?? FIT
    if (points.size === 2) {
      const other = [...points.values()].find(point => point !== to)!
      const start = pinchFocus(from, other)
      const end = pinchFocus(to, other)
      const scale = zoom.scale * end.distance / Math.max(1, start.distance)
      apply(image, imageZoom(zoom, scale, frame, start, end))
    } else if (zoom.scale > 1 && !step.tap) {
      apply(image, imageZoom(zoom, zoom.scale, frame, from, to))
    }
  }

  const onPointerUp = (event: PointerEvent<HTMLElement>) => {
    const active = gesture.current
    if (!active?.points.delete(event.pointerId) || active.points.size || paused) return
    gesture.current = undefined
    const { image } = active
    if (active.pinched) {
      if (image && (zooms.current.get(image)?.scale ?? 1) < 1.05) apply(image, FIT, true)
      return
    }
    const step = active.sample(event)
    if (step.tap) {
      if (event.timeStamp - active.started > 500) return cancelTap()
      tap({ x: event.clientX, y: event.clientY }, image)
    } else if (!zooms.current.size) paging?.drag(step, true)
  }

  const controls = (
    <div className="reader-zoom" data-zoomed={zoomed}>
      <button aria-label={t('reader.zoomIn')} title={t('reader.zoomIn')} onClick={() => changeScale(1)}>
        <PlusOutlined />
      </button>
      {zoomed && (
        <>
          <button aria-label={t('reader.resetZoom')} title={t('reader.resetZoom')} onClick={() => changeScale(0)}>1:1</button>
          <button aria-label={t('reader.zoomOut')} title={t('reader.zoomOut')} onClick={() => changeScale(-1)}>
            <MinusOutlined />
          </button>
        </>
      )}
    </div>
  )

  return {
    surface, controls, zoomed, resetZoom, cancelTap,
    handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: cancel },
  }
}

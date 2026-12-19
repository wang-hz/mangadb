import { useLayoutEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { horizontalPageBounds, visibleReaderPage } from '../../progress/reader'
import { scrollImageSize, type ReaderPreferences } from '../../utils/readerLayout'
import { onImgError } from './image'

interface ScrollingReaderProps {
  uuid: string
  pageCount: number
  pageIndex: number
  onPageChange: (index: number) => void
  preferences: ReaderPreferences
  toolbarHeight: number
  paused: boolean
}

export function ScrollingReader({
  uuid, pageCount, pageIndex, onPageChange, preferences, toolbarHeight, paused,
}: ScrollingReaderProps) {
  const { t } = useTranslation()
  const surface = useRef<HTMLElement>(null)
  const anchor = useRef(pageIndex)
  const jump = useRef<(index: number) => void>()
  const callback = useRef(onPageChange)
  const settingsOpen = useRef(paused)
  callback.current = onPageChange
  settingsOpen.current = paused
  const { scrollAxis, scrollDirection, scrollGap, scrollSize } = preferences
  const horizontal = scrollAxis === 'horizontal'
  const rtl = horizontal && scrollDirection === 'rtl'
  // CSS limits the other dimension to 100% of the available reading area.
  const limit = scrollSize === 'full' ? undefined : scrollImageSize(Infinity, 800, scrollSize)

  useLayoutEffect(() => {
    const root = surface.current
    if (!root || !pageCount) return
    const scroller = horizontal ? root : window
    const inset = horizontal ? 0 : toolbarHeight
    const sign = rtl ? -1 : 1
    let frame = 0
    let anchorOffset = 0
    let lastScroll = 0
    const position = () => horizontal ? root.scrollLeft : window.scrollY
    const extent = () => horizontal ? root.clientWidth : window.innerHeight
    const maxOffset = () => (horizontal ? root.scrollWidth : root.scrollHeight) - extent()
    const measure = (index: number) => {
      const rect = root.children[index].getBoundingClientRect()
      return horizontal ? horizontalPageBounds(rect, extent(), rtl) : rect
    }

    // Keep the logical page in place while earlier lazy images acquire their
    // intrinsic dimensions. A layout correction must never write progress.
    const align = () => {
      const { top, bottom } = measure(anchor.current)
      const delta = top - inset - anchorOffset * (bottom - top)
      if (Math.abs(delta) > 0.5) {
        if (horizontal) root.scrollBy(sign * delta, 0)
        else window.scrollBy(0, delta)
      }
      lastScroll = position()
    }
    jump.current = index => {
      anchor.current = index
      anchorOffset = 0
      align()
    }
    const record = (index: number) => {
      const { top, bottom } = measure(index)
      const offset = (top - inset) / Math.max(1, bottom - top)
      anchorOffset = index === pageCount - 1 ? Math.min(0, offset) : offset
      if (index === anchor.current) return
      anchor.current = index
      callback.current(index)
    }
    const update = () => {
      frame = 0
      if (settingsOpen.current || position() === lastScroll) return
      // Shrinking content can clamp the scroll offset before ResizeObserver
      // runs. Treat that movement as reflow even if it lands at the very end.
      if (sign * lastScroll > maxOffset() + 1) {
        align()
        return
      }
      lastScroll = position()
      const index = visibleReaderPage({ length: pageCount, measure }, extent(), inset)
      if (index !== null) record(index)
    }
    const onScroll = () => {
      if (!settingsOpen.current && !frame && position() !== lastScroll) frame = requestAnimationFrame(update)
    }
    // After restoring a short page the reader may already be at the scroll
    // limit. Only an explicit attempt to advance should then finish the book.
    const checkEdge = (delta: number) => {
      const offset = sign * position()
      if (delta > 0 && offset >= maxOffset() - 1) record(pageCount - 1)
      if (delta < 0 && offset <= 1) record(0)
    }
    let start: Touch | undefined
    const onTouchStart = (event: TouchEvent) => {
      start = event.touches.length === 1 ? event.touches[0] : undefined
    }
    const onTouchMove = (event: TouchEvent) => {
      if (!start || settingsOpen.current || event.touches.length !== 1 || (window.visualViewport?.scale ?? 1) > 1) return
      const dx = start.clientX - event.touches[0].clientX
      const dy = start.clientY - event.touches[0].clientY
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 32) return
      start = undefined
      if (horizontal === (Math.abs(dx) > Math.abs(dy))) checkEdge(horizontal ? sign * dx : dy)
    }
    const onWheel = (event: WheelEvent) => {
      // Native horizontal touchpad gestures and browser zoom keep their own behavior.
      if (settingsOpen.current || event.ctrlKey || event.metaKey || event.shiftKey) return
      if (Math.abs(event.deltaX) >= Math.abs(event.deltaY)) {
        if (horizontal) checkEdge(sign * event.deltaX)
        return
      }
      checkEdge(event.deltaY)
      if (!horizontal) return
      event.preventDefault()
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? extent() : 1
      root.scrollBy(sign * event.deltaY * unit, 0)
    }
    const onKey = (event: KeyboardEvent) => {
      if (settingsOpen.current || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey ||
        (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable]')) ||
        (event.key === ' ' && event.target instanceof HTMLButtonElement)) return
      const step = extent() * 0.85
      const offsets: Record<string, number> = {
        ArrowLeft: horizontal ? -sign * 80 : 0, ArrowRight: horizontal ? sign * 80 : 0,
        ArrowUp: -80, ArrowDown: 80, Home: -root.scrollWidth, End: root.scrollWidth,
        PageUp: -step, PageDown: step, ' ': event.shiftKey ? -step : step,
      }
      const delta = offsets[event.key]
      if (typeof delta !== 'number') return
      checkEdge(delta)
      if (!horizontal) return
      event.preventDefault()
      root.scrollBy(sign * delta, 0)
    }
    const resize = new ResizeObserver(() => {
      if (!frame) align()
    })
    for (const page of root.children) resize.observe(page)
    align()
    window.addEventListener('resize', align)
    scroller.addEventListener('scroll', onScroll, { passive: true })
    root.addEventListener('touchstart', onTouchStart, { passive: true })
    root.addEventListener('touchmove', onTouchMove, { passive: true })
    root.addEventListener('wheel', onWheel, { passive: !horizontal })
    window.addEventListener('keydown', onKey)
    return () => {
      cancelAnimationFrame(frame)
      resize.disconnect()
      window.removeEventListener('resize', align)
      scroller.removeEventListener('scroll', onScroll)
      root.removeEventListener('touchstart', onTouchStart)
      root.removeEventListener('touchmove', onTouchMove)
      root.removeEventListener('wheel', onWheel)
      window.removeEventListener('keydown', onKey)
      jump.current = undefined
    }
  }, [horizontal, rtl, toolbarHeight, pageCount, scrollGap, scrollSize, uuid])

  useLayoutEffect(() => {
    if (pageIndex !== anchor.current) jump.current?.(pageIndex)
  }, [pageIndex])

  return (
    <main
      ref={surface}
      dir={rtl ? 'rtl' : 'ltr'}
      style={{
        display: 'flex', alignItems: 'center', background: '#141414', gap: scrollGap,
        overflowAnchor: 'none',
        // Use window scrolling vertically so mobile browsers can collapse their toolbars.
        ...(horizontal
          ? {
              position: 'fixed', inset: `${toolbarHeight}px 0 0`, overflowX: 'auto',
              overflowY: 'hidden', overscrollBehaviorX: 'contain', justifyContent: 'safe center',
            }
          : { flexDirection: 'column', paddingTop: toolbarHeight, minHeight: '100vh' }),
      }}
    >
      {Array.from({ length: pageCount }, (_, index) => (
        <img
          key={index}
          src={`/api/file/mangas/${uuid}/pages/${index}`}
          alt={`${t('reader.pageLabel')} ${index + 1}`}
          loading={index === pageIndex ? 'eager' : 'lazy'}
          style={{
            display: 'block', flex: 'none', aspectRatio: 'auto 2 / 3',
            ...(horizontal ? { height: '100%', maxHeight: limit } : { width: '100%', maxWidth: limit }),
          }}
          onError={onImgError}
        />
      ))}
    </main>
  )
}

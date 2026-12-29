import { useLayoutEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { horizontalPageBounds, visibleReaderPage } from '../../progress/reader'
import { scrollImageSize, type ReaderPreferences } from '../../utils/readerLayout'
import { onImgError } from './image'
import { useReaderGestures } from './useReaderGestures'

interface ScrollingReaderProps {
  uuid: string
  pageCount: number
  pageIndex: number
  onPageChange: (index: number) => void
  preferences: ReaderPreferences
  paused: boolean
  onToggleControls: (visible?: boolean) => void
  jumpRevision: number
}

export function ScrollingReader({
  uuid, pageCount, pageIndex, onPageChange, preferences, paused, onToggleControls, jumpRevision,
}: ScrollingReaderProps) {
  const { t } = useTranslation()
  const { surface, handlers, controls, zoomed, cancelTap } = useReaderGestures({
    pageIndex, jumpRevision, paused, preferences, onToggleControls,
  })
  const lastJump = useRef(jumpRevision)
  const anchor = useRef(pageIndex)
  const jump = useRef<(index: number) => void>()
  const callback = useRef(onPageChange)
  const blocked = useRef(paused || zoomed)
  const toggle = useRef(onToggleControls)
  callback.current = onPageChange
  blocked.current = paused || zoomed
  toggle.current = onToggleControls
  const { scrollAxis, scrollDirection, scrollGap, scrollSize } = preferences
  const horizontal = scrollAxis === 'horizontal'
  const rtl = horizontal && scrollDirection === 'rtl'
  // CSS limits the other dimension to 100% of the available reading area.
  const limit = scrollSize === 'full' ? undefined : scrollImageSize(Infinity, 900, scrollSize)

  useLayoutEffect(() => {
    const root = surface.current
    if (!root || !pageCount) return
    const scroller = horizontal ? root : window
    // Window scrolling includes the vertical padding. The horizontal scroller
    // has its own viewport, which may start away from the edge of the screen.
    const style = getComputedStyle(root)
    const inset = () => horizontal ? 0 : parseFloat(style.paddingTop)
    const sign = rtl ? -1 : 1
    let frame = 0
    let anchorOffset = 0
    let lastScroll = 0
    const position = () => horizontal ? root.scrollLeft : window.scrollY
    const extent = () => horizontal ? root.clientWidth : window.innerHeight
    const maxOffset = () => Math.max(0, (horizontal ? root.scrollWidth : root.scrollHeight) - extent())
    const measure = (index: number) => {
      const rect = root.children[index].getBoundingClientRect()
      return horizontal ? horizontalPageBounds(rect, root.getBoundingClientRect(), rtl) : rect
    }

    // Keep the logical page in place while earlier lazy images acquire their
    // intrinsic dimensions. A layout correction must never write progress.
    const align = () => {
      const { top, bottom } = measure(anchor.current)
      const delta = top - inset() - anchorOffset * (bottom - top)
      // iOS can apply a relative scroll twice during layout changes. Clamp the
      // absolute target so a short last page can settle above the home indicator.
      const current = sign * position()
      const target = Math.min(maxOffset(), Math.max(0, current + delta))
      if (Math.abs(target - current) > 0.5) {
        if (horizontal) root.scrollTo(sign * target, 0)
        else window.scrollTo(0, target)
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
      const offset = (top - inset()) / Math.max(1, bottom - top)
      anchorOffset = index === pageCount - 1 ? Math.min(0, offset) : offset
      if (index === anchor.current) return
      anchor.current = index
      callback.current(index)
    }
    const update = () => {
      frame = 0
      if (blocked.current || position() === lastScroll) return
      // Shrinking content can clamp the scroll offset before ResizeObserver
      // runs. Treat that movement as reflow even if it lands at the very end.
      if (sign * lastScroll > maxOffset() + 1) {
        align()
        return
      }
      lastScroll = position()
      cancelTap()
      toggle.current(false)
      const end = horizontal ? extent() : extent() - parseFloat(style.paddingBottom)
      const index = visibleReaderPage({ length: pageCount, measure }, end, inset())
      if (index !== null) record(index)
    }
    const onScroll = () => {
      if (!blocked.current && !frame && position() !== lastScroll) frame = requestAnimationFrame(update)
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
      // Keep a two-finger pinch with the image, even when both fingers move
      // in the direction of the browser's native single-finger scroll.
      if (event.touches.length > 1) {
        if (event.cancelable) event.preventDefault()
        return
      }
      if (!start || blocked.current || (window.visualViewport?.scale ?? 1) > 1) return
      const dx = start.clientX - event.touches[0].clientX
      const dy = start.clientY - event.touches[0].clientY
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 32) return
      start = undefined
      if (horizontal === (Math.abs(dx) > Math.abs(dy))) checkEdge(horizontal ? sign * dx : dy)
    }
    const onWheel = (event: WheelEvent) => {
      // Native horizontal touchpad gestures and browser zoom keep their own behavior.
      if (event.ctrlKey || event.metaKey) return
      if (blocked.current) return event.preventDefault()
      if (event.shiftKey) return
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
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey ||
        (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable], [role=dialog]')) ||
        (event.key === ' ' && event.target instanceof HTMLButtonElement)) return
      const step = extent() * 0.85
      const offsets: Record<string, number> = {
        ArrowLeft: horizontal ? -sign * 80 : 0, ArrowRight: horizontal ? sign * 80 : 0,
        ArrowUp: -80, ArrowDown: 80, Home: -root.scrollWidth, End: root.scrollWidth,
        PageUp: -step, PageDown: step, ' ': event.shiftKey ? -step : step,
      }
      const delta = offsets[event.key]
      if (typeof delta !== 'number') return
      if (blocked.current) return event.preventDefault()
      checkEdge(delta)
      if (!horizontal) return
      event.preventDefault()
      root.scrollBy(sign * delta, 0)
    }
    const resize = new ResizeObserver(() => {
      if (!frame) align()
    })
    resize.observe(root, { box: 'border-box' })
    for (const page of root.children) resize.observe(page)
    align()
    window.addEventListener('resize', align)
    scroller.addEventListener('scroll', onScroll, { passive: true })
    root.addEventListener('touchstart', onTouchStart, { passive: true })
    root.addEventListener('touchmove', onTouchMove, { passive: false })
    root.addEventListener('wheel', onWheel, { passive: false })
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
  }, [horizontal, rtl, pageCount, scrollGap, scrollSize, uuid, cancelTap])

  useLayoutEffect(() => {
    if (pageIndex !== anchor.current || lastJump.current !== jumpRevision) jump.current?.(pageIndex)
    lastJump.current = jumpRevision
  }, [pageIndex, jumpRevision])

  return (
    <>
      <main
        ref={surface}
        dir={rtl ? 'rtl' : 'ltr'}
        className={horizontal ? 'reader-scroll-horizontal' : 'reader-scroll-vertical'}
        style={{ gap: scrollGap, touchAction: zoomed ? 'none' : horizontal ? 'pan-x' : 'pan-y' }}
        {...handlers}
      >
        {Array.from({ length: pageCount }, (_, index) => (
          <div
            key={index} className="reader-image"
            style={horizontal ? { height: '100%', maxHeight: limit } : { width: '100%', maxWidth: limit }}
          >
            <img
              data-page={index} draggable={false}
              src={`/api/file/mangas/${uuid}/pages/${index}`}
              alt={`${t('reader.pageLabel')} ${index + 1}`}
              loading={index === pageIndex ? 'eager' : 'lazy'}
              style={{ aspectRatio: 'auto 2 / 3', [horizontal ? 'height' : 'width']: '100%' }}
              onError={onImgError}
            />
          </div>
        ))}
      </main>
      {controls}
    </>
  )
}

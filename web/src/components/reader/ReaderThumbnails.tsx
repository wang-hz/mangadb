import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

const ITEM_WIDTH = 72

interface ReaderThumbnailsProps {
  uuid: string
  pageIndex: number
  pageCount: number
  rtl: boolean
  onJump: (index: number) => void
  onInteracting: (active: boolean) => void
}

export function ReaderThumbnails({
  uuid, pageIndex, pageCount, rtl, onJump, onInteracting,
}: ReaderThumbnailsProps) {
  const { t } = useTranslation()
  const strip = useRef<HTMLElement>(null)
  const [start, setStart] = useState(0)
  const [length, setLength] = useState(0)
  const centered = useRef(0)
  const holding = useRef(false)
  const release = useRef<number>()

  // Keep one strip's worth of extra thumbnails on each side. Logical offsets
  // start at the first page even when the browser reports a negative scrollLeft.
  const measure = (node: HTMLElement) => {
    const width = Math.ceil(node.clientWidth / ITEM_WIDTH)
    setStart(Math.max(0, Math.floor(Math.abs(node.scrollLeft) / ITEM_WIDTH) - width))
    setLength(width * 3 + 1)
  }

  useLayoutEffect(() => {
    const node = strip.current!
    const center = () => {
      if (!node.clientWidth) return
      node.scrollLeft = (rtl ? -1 : 1) * ((pageIndex + 0.5) * ITEM_WIDTH - node.clientWidth / 2)
      centered.current = node.scrollLeft
      measure(node)
    }
    center()
    const resize = new ResizeObserver(center)
    resize.observe(node)
    return () => resize.disconnect()
  }, [pageIndex, pageCount, rtl])

  useEffect(() => {
    const node = strip.current!
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return
      // On very short screens the panel itself needs the wheel to reveal its controls.
      const panel = node.parentElement!
      if (panel.scrollHeight > panel.clientHeight || node.scrollWidth <= node.clientWidth) return
      event.preventDefault()
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? node.clientWidth : 1
      node.scrollBy((rtl ? -1 : 1) * event.deltaY * unit, 0)
    }
    const reset = () => {
      holding.current = false
      window.clearTimeout(release.current)
      onInteracting(false)
    }
    node.addEventListener('wheel', onWheel, { passive: false })
    document.addEventListener('visibilitychange', reset)
    return () => {
      node.removeEventListener('wheel', onWheel)
      document.removeEventListener('visibilitychange', reset)
      reset()
    }
  }, [onInteracting, rtl])

  // A touch can hand off to native scrolling (pointercancel) before momentum ends.
  const finish = () => {
    holding.current = false
    window.clearTimeout(release.current)
    release.current = window.setTimeout(() => onInteracting(false), 150)
  }

  return (
    <nav
      className="reader-thumbnails" aria-label={t('reader.thumbnails')}
      ref={strip} dir={rtl ? 'rtl' : 'ltr'}
      onPointerDown={() => {
        holding.current = true
        window.clearTimeout(release.current)
        onInteracting(true)
      }}
      onPointerUp={finish} onPointerCancel={finish} onPointerLeave={finish}
      onScroll={event => {
        const node = event.currentTarget
        measure(node)
        if (node.scrollLeft === centered.current || holding.current) return
        onInteracting(true)
        finish()
      }}
    >
      <div style={{ width: pageCount * ITEM_WIDTH, paddingInlineStart: start * ITEM_WIDTH }}>
        {Array.from({ length: Math.min(pageCount - start, length) }, (_, offset) => {
          const page = start + offset
          return (
            <button
              key={`${uuid}:${page}`} type="button" style={{ width: ITEM_WIDTH }}
              aria-label={t('reader.jumpToPage', { page: page + 1 })}
              aria-current={page === pageIndex ? 'page' : undefined}
              tabIndex={page === pageIndex ? 0 : -1}
              onClick={() => onJump(page)}
            >
              <span>
                {page + 1}
                <img
                  alt="" src={`/api/file/mangas/${uuid}/pages/${page}?thumb=1`}
                  draggable={false} decoding="async" loading="lazy"
                  onError={event => { event.currentTarget.hidden = true }}
                />
              </span>
              {page + 1}
            </button>
          )
        })}
      </div>
    </nav>
  )
}

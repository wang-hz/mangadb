import { useEffect, useLayoutEffect, type MutableRefObject } from 'react'
import { useTranslation } from 'react-i18next'
import type { ReaderPreferences } from '../../utils/readerLayout'
import { onImgError } from './image'
import type { PagedLayout } from './usePagedLayout'
import { usePageTurn } from './usePageTurn'
import { useReaderGestures } from './useReaderGestures'

interface PagedReaderProps {
  uuid: string
  pageIndex: number
  preferences: ReaderPreferences
  paused: boolean
  onPageChange: (index: number) => void
  onToggleControls: (visible?: boolean) => void
  jumpRevision: number
  turnRef: MutableRefObject<((forward: boolean) => void) | null>
  layout: PagedLayout
}

export function PagedReader({
  uuid, pageIndex, preferences, paused, onPageChange, onToggleControls, jumpRevision, turnRef, layout,
}: PagedReaderProps) {
  const { t } = useTranslation()
  const { pagedDirection, pagedFit } = preferences
  const { index, spreads, vertical, rtl } = layout
  const first = Math.max(0, index - 1)
  const paging = usePageTurn({ ...layout, pageIndex, preferences, paused, onPageChange })
  const { surface, handlers, controls, zoomed, resetZoom } = useReaderGestures({
    pageIndex, jumpRevision, preferences, paused, onToggleControls, paging: { ...layout, ...paging },
  })

  useLayoutEffect(() => {
    turnRef.current = forward => {
      resetZoom()
      paging.turn(forward)
    }
    return () => { turnRef.current = null }
  }, [turnRef, paging.turn, resetZoom])

  useEffect(() => {
    if (paused || zoomed) return
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey ||
        (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable]'))) return
      let forward: boolean
      switch (event.key) {
        case 'ArrowLeft': forward = rtl; break
        case 'ArrowRight': forward = !rtl; break
        case 'ArrowUp': case 'PageUp': forward = false; break
        case 'ArrowDown': case 'PageDown': forward = true; break
        default: return
      }
      event.preventDefault()
      turnRef.current?.(forward)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [paused, zoomed, rtl, turnRef])

  return (
    <div className="reader-paged">
      <main
        ref={surface}
        className={vertical ? 'reader-surface vertical' : 'reader-surface'}
        {...handlers}
        style={{ touchAction: 'none' }}
      >
        {spreads.slice(first, index + 2).map((spread, offset) => {
          const images = pagedDirection === 'rtl' ? [...spread].reverse() : spread
          const key = first + offset
          return (
            <div
              key={key}
              ref={key === index ? paging.currentSpread : undefined}
              className="reader-spread"
              aria-hidden={key !== index}
            >
              {images.map((page, column) => (
                <div key={page} className="reader-image" style={{ width: `${100 / images.length}%` }}>
                  <img
                    data-page={page} draggable={false}
                    src={`/api/file/mangas/${uuid}/pages/${page}`}
                    alt={`${t('reader.pageLabel')} ${page + 1}`}
                    style={{
                      width: '100%', height: '100%', objectFit: pagedFit,
                      objectPosition: images.length === 1 ? 'center' : column === 0 ? 'right' : 'left',
                    }}
                    onError={onImgError}
                  />
                </div>
              ))}
            </div>
          )
        })}
      </main>
      {controls}
    </div>
  )
}

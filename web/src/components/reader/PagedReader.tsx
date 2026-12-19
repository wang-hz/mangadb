import { DownOutlined, LeftOutlined, RightOutlined, UpOutlined } from '@ant-design/icons'
import { Button } from 'antd'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  buildSpreads, isDoublePage, pageForTurn, spreadIndexForPage, type ReaderPreferences,
} from '../../utils/readerLayout'
import { onImgError } from './image'
import { usePageTurn } from './usePageTurn'

interface PagedReaderProps {
  uuid: string
  pageIndex: number
  pageCount: number
  preferences: ReaderPreferences
  paused: boolean
  onPageChange: (index: number) => void
}

export function PagedReader({ uuid, pageIndex, pageCount, preferences, paused, onPageChange }: PagedReaderProps) {
  const { t } = useTranslation()
  const [viewport, setViewport] = useState(() => [window.innerWidth, window.innerHeight])
  const [draft, setDraft] = useState<string | null>(null)
  const { pagedAxis, pagedLayout, firstPageAlone, pagedDirection, pagedFit } = preferences
  const vertical = pagedAxis === 'vertical'
  const rtl = !vertical && pagedDirection === 'rtl'
  const doublePage = isDoublePage(pagedLayout, viewport[0], viewport[1])
  const spreads = useMemo(() => buildSpreads(pageCount, doublePage, firstPageAlone),
    [pageCount, doublePage, firstPageAlone])
  const index = spreadIndexForPage(pageIndex, doublePage, firstPageAlone)
  const pages = spreads[index]
  const first = Math.max(0, index - 1)
  const previous = spreads[index - 1]?.[0]
  const next = spreads[index + 1] ? pageForTurn(spreads[index + 1], pageCount)
    : pageIndex < pageCount - 1 ? pageCount - 1 : undefined
  const target = (forward: boolean) => forward ? next : previous
  const { turn, reset, currentSpread, surface } = usePageTurn({
    pageIndex, previous, next, vertical, rtl, preferences, paused, onPageChange,
  })

  useEffect(() => {
    const resize = () => setViewport([window.innerWidth, window.innerHeight])
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [])

  useEffect(() => {
    if (paused) return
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
      turn(forward)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [paused, rtl, turn])

  const arrow = (end: boolean) => vertical
    ? (end ? <DownOutlined /> : <UpOutlined />)
    : (end ? <RightOutlined /> : <LeftOutlined />)
  const navigation = (end: boolean) => {
    const forward = end !== rtl
    const label = t(forward ? 'reader.nextPage' : 'reader.prevPage')
    return (
      <Button
        type="text" aria-label={label} disabled={target(forward) === undefined}
        onClick={() => turn(forward)}
      >
        {!end && arrow(end)}
        <span className="reader-button-text">{label}</span>
        {end && arrow(end)}
      </Button>
    )
  }
  const range = pages.map(page => page + 1).join('–')
  return (
    <div className="reader-paged">
      <main
        className={vertical ? 'reader-surface vertical' : 'reader-surface'}
        {...surface}
        style={{ touchAction: vertical ? 'pan-x pinch-zoom' : 'pan-y pinch-zoom' }}
      >
        {spreads.slice(first, index + 2).map((spread, offset) => {
          const images = pagedDirection === 'rtl' ? [...spread].reverse() : spread
          const key = first + offset
          return (
            <div
              key={key}
              ref={key === index ? currentSpread : undefined}
              className="reader-spread"
              aria-hidden={key !== index}
            >
              {images.map((page, column) => (
                <img
                  key={page} draggable={false}
                  src={`/api/file/mangas/${uuid}/pages/${page}`}
                  alt={`${t('reader.pageLabel')} ${page + 1}`}
                  style={{
                    width: `${100 / images.length}%`, height: '100%', objectFit: pagedFit,
                    objectPosition: images.length === 1 ? 'center' : column === 0 ? 'right' : 'left',
                  }}
                  onError={onImgError}
                />
              ))}
            </div>
          )
        })}
        {target(rtl) !== undefined && <span className="reader-guide start">{arrow(false)}</span>}
        {target(!rtl) !== undefined && <span className="reader-guide end">{arrow(true)}</span>}
      </main>
      <footer className="reader-footer">
        {navigation(false)}
        <div className="reader-position">
          <input
            aria-label={t('reader.jump')} title={t('reader.jump')} inputMode="numeric"
            value={draft ?? range}
            style={{ width: `${Math.max(5, range.length + 2)}ch` }}
            onFocus={event => {
              reset()
              setDraft(String(pageIndex + 1))
              const input = event.currentTarget
              requestAnimationFrame(() => { if (document.activeElement === input) input.select() })
            }}
            onChange={event => { if (/^\d*$/.test(event.target.value)) setDraft(event.target.value) }}
            onKeyDown={event => {
              if (event.key === 'Enter') event.currentTarget.blur()
              if (event.key === 'Escape') {
                event.stopPropagation()
                event.currentTarget.value = ''
                event.currentTarget.blur()
              }
            }}
            onBlur={event => {
              const requested = Number(event.currentTarget.value)
              if (requested >= 1) {
                reset()
                onPageChange(Math.min(pageCount, requested) - 1)
              }
              setDraft(null)
            }}
          />
          <span>/ {pageCount}</span>
        </div>
        {navigation(true)}
      </footer>
    </div>
  )
}

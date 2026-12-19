import { DownOutlined, LeftOutlined, RightOutlined, UpOutlined } from '@ant-design/icons'
import { Button } from 'antd'
import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { useTranslation } from 'react-i18next'
import {
  buildSpreads, isDoublePage, pageForTurn, spreadIndexForPage, type ReaderPreferences,
} from '../../utils/readerLayout'
import { onImgError } from './image'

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
  const pointer = useRef<{ id: number; x: number; y: number } | null>(null)
  const { pagedAxis, pagedLayout, firstPageAlone, pagedDirection, pagedFit } = preferences
  const vertical = pagedAxis === 'vertical'
  const rtl = !vertical && pagedDirection === 'rtl'
  const doublePage = isDoublePage(pagedLayout, viewport[0], viewport[1])
  const spreads = useMemo(() => buildSpreads(pageCount, doublePage, firstPageAlone),
    [pageCount, doublePage, firstPageAlone])
  const index = spreadIndexForPage(pageIndex, doublePage, firstPageAlone)
  const pages = spreads[index]
  const images = pagedDirection === 'rtl' ? [...pages].reverse() : pages
  const previous = spreads[index - 1]?.[0]
  const next = spreads[index + 1] ? pageForTurn(spreads[index + 1], pageCount)
    : pageIndex < pageCount - 1 ? pageCount - 1 : undefined
  const target = (forward: boolean) => forward ? next : previous
  const turn = (forward: boolean) => {
    const page = target(forward)
    if (page !== undefined) onPageChange(page)
  }

  useEffect(() => {
    const resize = () => {
      pointer.current = null
      setViewport([window.innerWidth, window.innerHeight])
    }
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
  }, [paused, rtl, previous, next, onPageChange])

  // Handle taps and swipes once, on pointer release. Never turn during a pinch or browser zoom.
  const start = (event: PointerEvent<HTMLElement>) => {
    pointer.current = null
    if (paused || !event.isPrimary || event.button !== 0 || (window.visualViewport?.scale ?? 1) > 1) return
    event.currentTarget.setPointerCapture(event.pointerId)
    pointer.current = { id: event.pointerId, x: event.clientX, y: event.clientY }
  }
  const finish = (event: PointerEvent<HTMLElement>) => {
    const origin = pointer.current
    pointer.current = null
    if (!origin || origin.id !== event.pointerId || paused || (window.visualViewport?.scale ?? 1) > 1) return
    const dx = event.clientX - origin.x
    const dy = event.clientY - origin.y
    const distance = vertical ? dy : dx
    const cross = vertical ? dx : dy
    if (Math.abs(distance) >= 40 && Math.abs(distance) > Math.abs(cross)) {
      turn((distance < 0) !== rtl)
    } else if (Math.hypot(dx, dy) < 8) {
      const rect = event.currentTarget.getBoundingClientRect()
      const side = vertical ? event.clientY - rect.top > rect.height / 2 : event.clientX - rect.left > rect.width / 2
      turn(side !== rtl)
    }
  }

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
        onPointerDown={start} onPointerUp={finish} onPointerCancel={() => { pointer.current = null }}
        style={{ touchAction: vertical ? 'pan-x pinch-zoom' : 'pan-y pinch-zoom' }}
      >
        {images.map((page, column) => (
          <img
            key={page} draggable={false}
            src={`/api/file/mangas/${uuid}/pages/${page}`}
            alt={`${t('reader.pageLabel')} ${page + 1}`}
            style={{
              width: `${100 / pages.length}%`, height: '100%', objectFit: pagedFit,
              objectPosition: pages.length === 1 ? 'center' : column === 0 ? 'right' : 'left',
            }}
            onError={onImgError}
          />
        ))}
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
              if (requested >= 1) onPageChange(Math.min(pageCount, requested) - 1)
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

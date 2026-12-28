import { DownOutlined, LeftOutlined, RightOutlined, UpOutlined } from '@ant-design/icons'
import { Modal } from 'antd'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { ReaderPreferences } from '../../utils/readerLayout'
import { ReaderThumbnails } from './ReaderThumbnails'
import type { PagedLayout } from './usePagedLayout'
import './controls.css'

interface ReaderControlsProps {
  uuid: string
  pageIndex: number
  pageCount: number
  preferences: ReaderPreferences
  layout?: PagedLayout
  visible: boolean
  onJump: (index: number) => void
  onTurn: (forward: boolean) => void
  onInteracting: (active: boolean) => void
  onJumpOpenChange: (open: boolean) => void
}

export function ReaderControls({
  uuid, pageIndex, pageCount, preferences, layout, visible, onJump, onTurn, onInteracting, onJumpOpenChange,
}: ReaderControlsProps) {
  const { t } = useTranslation()
  const [preview, setPreview] = useState<number | null>(null)
  const [browsing, setBrowsing] = useState(false)
  const [draft, setDraft] = useState<string | null>(null)
  const [invalid, setInvalid] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const rtl = layout?.rtl ?? (preferences.scrollAxis === 'horizontal' && preferences.scrollDirection === 'rtl')
  const spread = layout?.spreads[layout.index]
  const shownPage = (preview ?? pageIndex) + 1
  const label = preview === null && spread ? spread.map(index => index + 1).join('–') : String(shownPage)
  const jumpOpen = draft !== null
  const interacting = browsing || preview !== null || jumpOpen

  useEffect(() => { onInteracting(interacting) }, [interacting, onInteracting])
  useEffect(() => { onJumpOpenChange(jumpOpen) }, [jumpOpen, onJumpOpenChange])
  useEffect(() => () => {
    onInteracting(false)
    onJumpOpenChange(false)
  }, [onInteracting, onJumpOpenChange])

  useEffect(() => {
    const reset = () => {
      setPreview(null)
      setDraft(null)
    }
    reset()
    document.addEventListener('visibilitychange', reset)
    return () => document.removeEventListener('visibilitychange', reset)
  }, [uuid, pageCount, rtl, visible])

  const arrow = (end: boolean) => {
    if (!layout) return null
    const forward = end !== rtl
    return (
      <button
        type="button" className="reader-turn"
        aria-label={t(forward ? 'reader.nextPage' : 'reader.prevPage')}
        disabled={(forward ? layout.next : layout.previous) === undefined}
        onClick={() => onTurn(forward)}
      >
        {layout.vertical
          ? end ? <DownOutlined /> : <UpOutlined />
          : end ? <RightOutlined /> : <LeftOutlined />}
      </button>
    )
  }

  return (
    <>
      <footer className="reader-controls" hidden={!visible} aria-hidden={!visible}>
        <ReaderThumbnails
          uuid={uuid} pageIndex={pageIndex} pageCount={pageCount} rtl={rtl}
          onJump={onJump} onInteracting={setBrowsing}
        />
        <div className="reader-progress">
          {arrow(false)}
          <input
            type="range" min={1} max={pageCount} value={shownPage}
            aria-label={t('reader.progress')} aria-valuetext={`${label} / ${pageCount}`}
            disabled={pageCount <= 1} dir={rtl ? 'rtl' : 'ltr'}
            onPointerDown={event => {
              if (!event.isPrimary || event.button !== 0) return
              event.currentTarget.setPointerCapture(event.pointerId)
              setPreview(pageIndex)
            }}
            onChange={event => {
              const index = event.currentTarget.valueAsNumber - 1
              if (preview === null) onJump(index) // keyboard and assistive technology
              else setPreview(index)
            }}
            onPointerUp={event => {
              if (!event.isPrimary || preview === null) return
              setPreview(null)
              onJump(event.currentTarget.valueAsNumber - 1)
            }}
            onPointerCancel={() => setPreview(null)}
            onBlur={() => setPreview(null)}
          />
          <button
            type="button" className="reader-jump-button" aria-label={t('reader.jump')}
            aria-describedby="reader-page-counter"
            aria-haspopup="dialog" onClick={() => { setDraft(String(pageIndex + 1)); setInvalid(false) }}
          >
            {/* Keep the slider width stable while the preview crosses a digit boundary. */}
            <span aria-hidden="true">{spread?.length === 2 && `${pageCount}–`}{pageCount} / {pageCount}</span>
            <span id="reader-page-counter">{label} / {pageCount}</span>
          </button>
          {arrow(true)}
        </div>
      </footer>
      <Modal
        title={t('reader.jump')} open={jumpOpen} className="reader-jump-dialog"
        centered width={360} closable={false} footer={null}
        onCancel={() => setDraft(null)} afterOpenChange={open => { if (open) input.current?.select() }}
      >
        <form onSubmit={event => {
          event.preventDefault()
          const page = Number(draft)
          if (!draft || !/^\d+$/.test(draft) || page < 1 || page > pageCount) {
            setInvalid(true)
            return
          }
          setDraft(null)
          onJump(page - 1)
        }}>
          <input
            ref={input} value={draft ?? ''} inputMode="numeric" enterKeyHint="go" autoComplete="off"
            aria-label={t('reader.targetPage')} aria-invalid={invalid} aria-describedby="reader-page-range"
            onChange={event => { setDraft(event.currentTarget.value); setInvalid(false) }}
          />
          <p id="reader-page-range" role={invalid ? 'alert' : undefined}>{t('reader.pageRange', { count: pageCount })}</p>
          <div>
            <button type="button" onClick={() => setDraft(null)}>{t('common.cancel')}</button>
            <button type="submit">{t('reader.jumpConfirm')}</button>
          </div>
        </form>
      </Modal>
    </>
  )
}

import { InfoCircleOutlined, LeftOutlined, ReloadOutlined, SettingOutlined } from '@ant-design/icons'
import { Alert, Button, ConfigProvider, message, Spin, theme } from 'antd'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { api } from '../api'
import { PagedReader } from '../components/reader/PagedReader'
import { ReaderControls } from '../components/reader/ReaderControls'
import { ReaderInfo } from '../components/reader/ReaderInfo'
import { ReaderSettings } from '../components/reader/ReaderSettings'
import { ScrollingReader } from '../components/reader/ScrollingReader'
import { usePagedLayout } from '../components/reader/usePagedLayout'
import { useReaderWakeLock } from '../components/reader/useReaderWakeLock'
import { useReaderPreferences } from '../hooks/useReaderPreferences'
import { useReaderProgress } from '../progress/useReaderProgress'
import type { Manga } from '../types'
import type { ReaderPreferences } from '../utils/readerLayout'

export default function ReaderPage() {
  const { uuid } = useParams<{ uuid: string }>()
  const navigate = useNavigate()
  const { state } = useLocation()
  const { t } = useTranslation()
  const [manga, setManga] = useState<Manga | null>(null)
  const { preferences, update } = useReaderPreferences()
  const [sheet, setSheet] = useState<'settings' | 'info' | null>(null)
  const [jumpOpen, setJumpOpen] = useState(false)
  const [jumpRevision, setJumpRevision] = useState(0)
  const [visible, setVisible] = useState(true)
  const [interacting, setInteracting] = useState(false)
  const [keyboardFocus, setKeyboardFocus] = useState(false)
  const turnRef = useRef<((forward: boolean) => void) | null>(null)
  const header = useRef<HTMLElement>(null)
  const { readingRun, mode, currentPage, ready, error, completed, goToPage, changeMode, restart, saveBeforeReturn } =
    useReaderProgress(manga, preferences.defaultMode)
  const totalPages = manga?.pages.length ?? 0
  const layout = usePagedLayout(currentPage, mode === 'flip' ? totalPages : 0, preferences)
  const wakeLockUnavailable = useReaderWakeLock(ready && totalPages > 0 && preferences.keepAwake)
  const modalOpen = sheet !== null || jumpOpen
  const paused = modalOpen || interacting
  const back = () => {
    if (state?.readerFrom === 'detail' || state?.readerFrom === 'recent') navigate(-1)
    else navigate(`/mangas/${uuid}`, { replace: true })
  }

  function returnFromInfo(destination: 'detail' | 'list') {
    // Pop only entries we know came from the library, tags or reading history.
    if (destination === 'detail') {
      if (state?.readerFrom === 'detail') navigate(-1)
      else navigate(`/mangas/${uuid}`, {
        replace: true, state: state?.readerFrom === 'recent' ? { from: '/recent' } : null,
      })
    } else if (state?.readerFrom === 'detail' && state.hasList) navigate(-2)
    else if (state?.readerFrom === 'recent') navigate(-1)
    else navigate('/mangas', { replace: true })
  }

  const toggleControls = useCallback((show?: boolean) => {
    setVisible(current => show ?? !current)
  }, [])

  function focusControls() {
    setVisible(true)
    requestAnimationFrame(() => header.current?.querySelector('button')?.focus())
  }

  useEffect(() => {
    const delay = preferences.controlsAutoHideMs
    if (!ready || !visible || paused || keyboardFocus || delay === null) return
    const timer = window.setTimeout(() => setVisible(false), delay)
    return () => window.clearTimeout(timer)
  }, [ready, visible, paused, keyboardFocus, currentPage, jumpRevision, preferences.controlsAutoHideMs])

  useLayoutEffect(() => {
    const root = document.documentElement
    const theme = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    const appColor = root.style.getPropertyValue('--header-bg')
    const setHeaderColor = (color: string) => {
      root.style.setProperty('--header-bg', color)
      if (theme) theme.content = color
    }
    setHeaderColor('#111113')
    return () => setHeaderColor(appColor)
  }, [])

  useEffect(() => {
    if (!uuid) return
    let active = true
    setManga(null)
    api.getManga(uuid)
      .then(m => { if (active) setManga(m) })
      .catch(() => { if (active) { message.error(t('reader.loadError')); back() } })
    return () => { active = false }
  }, [uuid])

  useEffect(() => {
    const dismiss = () => setSheet(null)
    const hide = () => { if (document.hidden) dismiss() }
    window.addEventListener('orientationchange', dismiss)
    document.addEventListener('visibilitychange', hide)
    return () => {
      window.removeEventListener('orientationchange', dismiss)
      document.removeEventListener('visibilitychange', hide)
    }
  }, [])

  useEffect(() => {
    if (modalOpen) return
    const handler = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return
      if (event.key === 'Escape') back()
      if (event.key === 'Tab' && !visible) {
        event.preventDefault()
        focusControls()
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [uuid, state, modalOpen, visible])

  const changePreferences = (patch: Partial<ReaderPreferences>) => {
    if (!update(patch)) return false
    if (patch.defaultMode) changeMode(patch.defaultMode === 'paged' ? 'flip' : 'scroll')
    return true
  }

  function jump(page: number, reread = false) {
    // A deliberate jump resets zoom and aligns even the already active page.
    setJumpRevision(value => value + 1)
    if (reread) restart()
    else goToPage(page)
    setVisible(true)
  }

  if (!manga || manga.uuid !== uuid || (!ready && !error)) {
    return <div className="reader-loading"><Spin size="large" /></div>
  }
  if (!ready || !totalPages) {
    return (
      <div className="reader-notice">
        {!ready
          ? <Alert type="error" message={t('progress.storageError')} action={<Button onClick={() => window.location.reload()}>{t('common.retry')}</Button>} />
          : <Alert message={t('progress.emptyPages')} action={<Button onClick={back}>{t('common.back')}</Button>} />}
      </div>
    )
  }

  const selected = mode === 'flip' ? 'paged' : 'scroll'
  const surface = {
    uuid, pageCount: totalPages, pageIndex: currentPage, onPageChange: goToPage, preferences,
    paused, jumpRevision, onToggleControls: toggleControls,
  }
  const scrollKey = [uuid, readingRun, preferences.scrollAxis, preferences.scrollDirection, preferences.scrollSize, preferences.scrollGap].join(':')

  return (
    <ConfigProvider theme={{ algorithm: theme.darkAlgorithm }}>
      <div
        className="reader-screen"
        onFocusCapture={event => setKeyboardFocus(event.target.matches(':focus-visible'))}
        onBlurCapture={() => setKeyboardFocus(false)}
      >
        {!visible && (
          <button type="button" className="reader-show-controls" onClick={focusControls}>
            {t('reader.showControls')}
          </button>
        )}
        <header className="reader-header" hidden={!visible} ref={header}>
          <Button aria-label={t('common.back')} type="text" icon={<LeftOutlined />} onClick={back} />
          <span className="reader-title">{manga.displayTitle}</span>
          {completed && (
            <Button
              type="text" aria-label={t('progress.restart')} title={t('progress.restart')}
              icon={<ReloadOutlined />} onClick={() => jump(0, true)}
            />
          )}
          <Button
            type="text" aria-label={t('reader.info')} title={t('reader.info')}
            icon={<InfoCircleOutlined />} onClick={() => setSheet('info')}
          />
          <Button
            type="text" aria-label={t('reader.settings')} title={t('reader.settings')}
            icon={<SettingOutlined />} onClick={() => setSheet('settings')}
          />
        </header>
        {error && <span className="reader-error" role="alert">{t('progress.storageError')}</span>}
        {mode === 'flip'
          ? <PagedReader key={uuid} {...surface} layout={layout} turnRef={turnRef} />
          : <ScrollingReader key={scrollKey} {...surface} />}
        <ReaderControls
          uuid={uuid} pageCount={totalPages} pageIndex={currentPage} preferences={preferences}
          layout={mode === 'flip' ? layout : undefined} visible={visible}
          onJump={jump} onTurn={forward => turnRef.current?.(forward)}
          onInteracting={setInteracting} onJumpOpenChange={setJumpOpen}
        />
        <ReaderSettings
          open={sheet === 'settings'} onClose={() => setSheet(null)}
          mode={selected} preferences={preferences} onChange={changePreferences} wakeLockUnavailable={wakeLockUnavailable}
        />
        <ReaderInfo
          manga={manga} open={sheet === 'info'} onClose={() => setSheet(null)}
          saveBeforeReturn={saveBeforeReturn} onReturn={returnFromInfo}
        />
      </div>
    </ConfigProvider>
  )
}

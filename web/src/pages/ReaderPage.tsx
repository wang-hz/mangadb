import { LeftOutlined, ReloadOutlined, SettingOutlined } from '@ant-design/icons'
import { Alert, Button, ConfigProvider, message, Spin, theme } from 'antd'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router-dom'
import { api } from '../api'
import { PagedReader } from '../components/reader/PagedReader'
import { ReaderControls } from '../components/reader/ReaderControls'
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
  const { t } = useTranslation()
  const [manga, setManga] = useState<Manga | null>(null)
  const { preferences, update } = useReaderPreferences()
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [jumpOpen, setJumpOpen] = useState(false)
  const [jumpRevision, setJumpRevision] = useState(0)
  const [visible, setVisible] = useState(true)
  const [interacting, setInteracting] = useState(false)
  const [keyboardFocus, setKeyboardFocus] = useState(false)
  const turnRef = useRef<((forward: boolean) => void) | null>(null)
  const header = useRef<HTMLElement>(null)
  const { readingRun, mode, currentPage, ready, error, completed, goToPage, changeMode, restart } =
    useReaderProgress(manga, preferences.defaultMode)
  const totalPages = manga?.pages.length ?? 0
  const layout = usePagedLayout(currentPage, mode === 'flip' ? totalPages : 0, preferences)
  const wakeLockUnavailable = useReaderWakeLock(ready && totalPages > 0 && preferences.keepAwake)
  const modalOpen = settingsOpen || jumpOpen
  const paused = modalOpen || interacting
  const back = () => navigate(`/mangas/${uuid}`, { replace: true })
  const toggleControls = useCallback((show?: boolean) => {
    setVisible(current => show ?? !current)
  }, [])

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
    if (modalOpen) return
    const handler = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return
      if (event.key === 'Escape') back()
      if (event.key === 'Tab' && !visible) {
        event.preventDefault()
        setVisible(true)
        requestAnimationFrame(() => header.current?.querySelector('button')?.focus())
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [uuid, modalOpen, visible])

  const changePreferences = (patch: Partial<ReaderPreferences>) => {
    if (update(patch) && patch.defaultMode) {
      changeMode(patch.defaultMode === 'paged' ? 'flip' : 'scroll')
    }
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
            type="text" aria-label={t('reader.settings')} title={t('reader.settings')}
            icon={<SettingOutlined />} onClick={() => setSettingsOpen(true)}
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
          open={settingsOpen} onClose={() => setSettingsOpen(false)}
          mode={selected} preferences={preferences} onChange={changePreferences} wakeLockUnavailable={wakeLockUnavailable}
        />
      </div>
    </ConfigProvider>
  )
}

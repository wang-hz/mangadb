import { ArrowLeftOutlined, ReloadOutlined, SettingOutlined } from '@ant-design/icons'
import { Alert, Button, ConfigProvider, message, Spin, theme } from 'antd'
import { useEffect, useLayoutEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router-dom'
import { api } from '../api'
import { PagedReader } from '../components/reader/PagedReader'
import { ReaderSettings } from '../components/reader/ReaderSettings'
import { ScrollingReader } from '../components/reader/ScrollingReader'
import '../components/reader/reader.css'
import { useReaderProgress } from '../progress/useReaderProgress'
import type { Manga } from '../types'
import { READING_OPTIONS, type ReaderPreferences } from '../utils/readerLayout'
import { loadReaderPreferences, saveReaderPreferences } from '../utils/readerPreferences'

export default function ReaderPage() {
  const { uuid } = useParams<{ uuid: string }>()
  const navigate = useNavigate()
  const { t } = useTranslation()
  const [manga, setManga] = useState<Manga | null>(null)
  const [preferences, setPreferences] = useState(loadReaderPreferences)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const { readingRun, mode, currentPage, ready, error, completed, goToPage, changeMode, restart } =
    useReaderProgress(manga, preferences.defaultMode)
  const totalPages = manga?.pages.length ?? 0
  const back = () => navigate(`/mangas/${uuid}`, { replace: true })

  useLayoutEffect(() => {
    const root = document.documentElement
    const theme = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    const appColor = root.style.getPropertyValue('--header-bg')
    const setHeaderColor = (color: string) => {
      root.style.setProperty('--header-bg', color)
      if (theme) theme.content = color
    }
    setHeaderColor('#19191c')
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
    if (settingsOpen) return
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) back()
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [uuid, settingsOpen])

  const update = (patch: Partial<ReaderPreferences>) => {
    const next = { ...preferences, ...patch }
    try {
      saveReaderPreferences(next)
    } catch {
      message.error(t('reader.saveError'))
      return
    }
    setPreferences(next)
    if (patch.defaultMode) changeMode(patch.defaultMode === 'paged' ? 'flip' : 'scroll')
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
  const axis = mode === 'flip' ? preferences.pagedAxis : preferences.scrollAxis
  const option = READING_OPTIONS.find(item => item.mode === selected && item.axis === axis)!
  const surface = { uuid, pageCount: totalPages, pageIndex: currentPage, onPageChange: goToPage, preferences, paused: settingsOpen }
  const scrollKey = [uuid, readingRun, axis, preferences.scrollDirection, preferences.scrollSize, preferences.scrollGap].join(':')

  return (
    <ConfigProvider theme={{ algorithm: theme.darkAlgorithm }}>
      <div className="reader-screen">
        <header className="reader-header">
          <Button aria-label={t('common.back')} type="text" icon={<ArrowLeftOutlined />} onClick={back} />
          <span className="reader-title">{manga.displayTitle}</span>
          {error && <span className="reader-error" role="alert">{t('progress.storageError')}</span>}
          {completed && (
            <Button type="text" aria-label={t('progress.restart')} icon={<ReloadOutlined />} onClick={restart}>
              <span className="reader-button-text">{t('progress.restart')}</span>
            </Button>
          )}
          {mode === 'scroll' && <span className="reader-count">{currentPage + 1} / {totalPages}</span>}
          <Button aria-label={t('reader.settings')} icon={<SettingOutlined />} onClick={() => setSettingsOpen(true)}>
            <span className="reader-button-text">{t('reader.' + option.id)}</span>
          </Button>
        </header>
        {mode === 'flip'
          ? <PagedReader key={uuid} {...surface} />
          : <ScrollingReader key={scrollKey} {...surface} />}
        <ReaderSettings
          open={settingsOpen} onClose={() => setSettingsOpen(false)}
          mode={selected} preferences={preferences} onChange={update}
        />
      </div>
    </ConfigProvider>
  )
}

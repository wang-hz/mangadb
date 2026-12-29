import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useParams, useSearchParams } from 'react-router-dom'
import type { Manga } from '../types'
import { useProgress } from './ProgressProvider'
import { clampReaderPage, resolveReaderPosition } from './reader'

export function useReaderProgress(manga: Manga | null, defaultMode: 'paged' | 'scroll') {
  const { store, sync } = useProgress()
  const [params, setParams] = useSearchParams()
  const { state } = useLocation()
  const { uuid } = useParams()
  const initialParams = useRef({ uuid, params, defaultMode })
  if (initialParams.current.uuid !== uuid) initialParams.current = { uuid, params, defaultMode }
  const [readingRun, setReadingRun] = useState(0)
  const [restored, setRestored] = useState<{ uuid: string; page: number; mode: 'flip' | 'scroll'; completed: boolean } | null>(null)
  const [error, setError] = useState(false)
  const latest = useRef(restored)
  const confirmed = useRef(restored)
  const ready = Boolean(manga && restored?.uuid === manga.uuid)

  const save = useCallback((book: Manga, position: NonNullable<typeof restored>) =>
    store.write(book, book.pages.length, {
      pageIndex: position.page, mode: position.mode === 'flip' ? 'paged' : 'scroll',
      state: position.completed ? 'completed' : 'reading',
    }), [store])

  useEffect(() => {
    if (!manga) return
    let active = true
    let timer: ReturnType<typeof setTimeout>
    setError(false)
    const restore = async () => {
      await Promise.race([sync(true), new Promise<void>(resolve => { timer = setTimeout(resolve, 1200) })])
      clearTimeout(timer!)
      const state = await store.read()
      if (!active) return
      const saved = state.records[manga.uuid]
      const position = resolveReaderPosition(initialParams.current.params, saved, manga.pages.length, initialParams.current.defaultMode)
      const completed = manga.pages.length > 0 && position.page === manga.pages.length - 1
      const next = { uuid: manga.uuid, ...position, completed }
      latest.current = next
      confirmed.current = next
      setRestored(next)
      // Opening a manga counts as a reading visit, and unhides it from recent.
      await save(manga, next)
    }
    void restore().catch(() => { if (active) setError(true) })
    return () => {
      active = false
      latest.current = null
      clearTimeout(timer!)
      void sync(true)
    }
  }, [manga?.uuid, store, sync, save])

  const change = useCallback((page: number, mode: 'flip' | 'scroll', restart = false) => {
    if (!manga || latest.current?.uuid !== manga.uuid) return
    const clamped = clampReaderPage(page, manga.pages.length)
    const previous = latest.current
    if (!restart && previous.page === clamped && previous.mode === mode) return
    const completed = !restart && manga.pages.length > 0 && clamped === manga.pages.length - 1
      && (previous.page !== clamped || previous.completed)
    const next = { uuid: manga.uuid, page: clamped, mode, completed }
    // Respond immediately to swipes and mode changes. Publish the URL only
    // after IndexedDB has committed the position and pending sync operation.
    latest.current = next
    setRestored(next)
    if (restart) setReadingRun(value => value + 1)
    void save(manga, next).then(() => {
      if (latest.current?.uuid !== next.uuid) return
      confirmed.current = next
      if (latest.current !== next) return
      setParams(previous => {
        previous.set('page', String(clamped)); previous.set('mode', mode)
        return previous
      }, { replace: true, state })
      setError(false)
    }).catch(() => {
      if (latest.current !== next) return
      latest.current = confirmed.current
      setRestored(confirmed.current)
      setError(true)
    })
  }, [manga, save, setParams, state])

  // An explicit return waits for IndexedDB, including the offline upload queue.
  // Retrying the action can recover from a failed local transaction.
  const saveBeforeReturn = async () => {
    const current = latest.current
    if (!manga || current?.uuid !== manga.uuid) return false
    await save(manga, current)
    return latest.current === current
  }
  return {
    readingRun, ready, error, mode: restored?.mode ?? 'flip', currentPage: restored?.page ?? 0,
    completed: ready && Boolean(restored?.completed),
    saveBeforeReturn,
    goToPage: (page: number) => change(page, latest.current?.mode ?? 'flip'),
    changeMode: (mode: 'flip' | 'scroll') => change(latest.current?.page ?? 0, mode),
    restart: () => change(0, latest.current?.mode ?? 'flip', true),
  }
}

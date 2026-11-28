import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { FavoriteClockError, getFavorites, postFavorite, type FavoriteKind, type FavoriteOperation } from '../api/favorites'
import { createOperationId } from '../utils/operationId'

type FavoriteEntries = Record<FavoriteKind, ReadonlySet<string>>

interface Session {
  controller: AbortController
  read: AbortController | null
  pending: Set<string>
  offset: number | null
  lastWrite: number
}

interface FavoritesContextValue {
  userUuid: string
  entries: FavoriteEntries | null
  pending: ReadonlySet<string>
  loadError: boolean
  refresh: () => Promise<void>
  setFavorite: (kind: FavoriteKind, uuid: string, favorite: boolean) => Promise<void>
}

const Context = createContext<FavoritesContextValue | null>(null)

function reconcile(current: ReadonlySet<string> | undefined, uuids: string[]): ReadonlySet<string> {
  return current?.size === uuids.length && uuids.every(uuid => current.has(uuid)) ? current : new Set(uuids)
}

function calibrate(session: Session, serverTime: string) {
  const timestamp = Date.parse(serverTime)
  if (!Number.isFinite(timestamp)) throw new Error('Invalid favorites server time')
  session.offset = timestamp - Date.now()
  return timestamp
}

function operationTime(session: Session): string {
  session.lastWrite = Math.max(Date.now() + (session.offset ?? 0), session.lastWrite + 1)
  return new Date(session.lastWrite).toISOString()
}

export function FavoritesProvider({ userUuid, children }: { userUuid: string; children: ReactNode }) {
  const { pathname } = useLocation()
  const [entries, setEntries] = useState<FavoriteEntries | null>(null)
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set())
  const [loadError, setLoadError] = useState(false)
  const sessionRef = useRef<Session | null>(null)

  const refresh = useCallback(async () => {
    const session = sessionRef.current
    if (!session || session.controller.signal.aborted || session.read || session.pending.size) return
    const read = new AbortController()
    session.read = read
    try {
      const snapshot = await getFavorites(userUuid, read.signal)
      if (read.signal.aborted) return
      calibrate(session, snapshot.serverTime)
      setEntries(previous => {
        const manga = reconcile(previous?.manga, snapshot.mangaUuids)
        const tag = reconcile(previous?.tag, snapshot.tagUuids)
        return previous?.manga === manga && previous.tag === tag ? previous : { manga, tag }
      })
      setLoadError(false)
    } catch {
      if (!read.signal.aborted) setLoadError(true)
    } finally {
      if (session.read === read) session.read = null
    }
  }, [userUuid])

  useEffect(() => {
    const session: Session = {
      controller: new AbortController(),
      read: null,
      pending: new Set(),
      offset: null,
      lastWrite: 0,
    }
    sessionRef.current = session
    const resumed = () => { if (!document.hidden) void refresh() }
    window.addEventListener('focus', resumed)
    window.addEventListener('online', resumed)
    document.addEventListener('visibilitychange', resumed)
    const interval = window.setInterval(resumed, 15_000)
    return () => {
      session.controller.abort()
      session.read?.abort()
      sessionRef.current = null
      window.clearInterval(interval)
      window.removeEventListener('focus', resumed)
      window.removeEventListener('online', resumed)
      document.removeEventListener('visibilitychange', resumed)
    }
  }, [refresh])

  useEffect(() => { void refresh() }, [pathname, refresh])

  const setFavorite = useCallback(async (kind: FavoriteKind, uuid: string, favorite: boolean) => {
    const session = sessionRef.current
    const key = `${kind}:${uuid}`
    if (!session || session.offset === null || session.controller.signal.aborted || session.pending.has(key)) return
    const signal = session.controller.signal
    session.pending.add(key)
    setPending(new Set(session.pending))
    // A snapshot started before this write can contain the previous favorite state.
    session.read?.abort()
    session.read = null
    try {
      const operation: FavoriteOperation = {
        kind, uuid, favorite, updatedAt: operationTime(session), operationId: createOperationId(),
      }
      const result = await postFavorite(userUuid, operation, signal).catch(error => {
        if (!(error instanceof FavoriteClockError) || signal.aborted) throw error
        const serverTimestamp = calibrate(session, error.serverTime)
        session.lastWrite = Math.min(session.lastWrite, serverTimestamp)
        return postFavorite(userUuid, { ...operation, updatedAt: operationTime(session) }, signal)
      })
      if (signal.aborted) return
      calibrate(session, result.serverTime)
      const saved = result.items.find(item => item.kind === kind && item.uuid === uuid)
      const isMissing = result.missing.some(item => item.kind === kind && item.uuid === uuid)
      if (saved || isMissing) {
        setEntries(previous => {
          if (!previous || previous[kind].has(uuid) === Boolean(saved?.favorite)) return previous
          const updated = new Set(previous[kind])
          if (saved?.favorite) updated.add(uuid)
          else updated.delete(uuid)
          return { ...previous, [kind]: updated }
        })
      }
      if (saved?.favorite !== favorite) throw new Error('Favorite change was not applied')
    } catch (error) {
      if (!signal.aborted) throw error
    } finally {
      if (!signal.aborted) {
        session.pending.delete(key)
        setPending(new Set(session.pending))
        void refresh()
      }
    }
  }, [refresh, userUuid])

  const value = useMemo(() => ({ userUuid, entries, pending, loadError, refresh, setFavorite }), [userUuid, entries, pending, loadError, refresh, setFavorite])
  return <Context.Provider value={value}>{children}</Context.Provider>
}

export function useFavorites(): FavoritesContextValue {
  const value = useContext(Context)
  if (!value) throw new Error('FavoritesProvider is missing')
  return value
}

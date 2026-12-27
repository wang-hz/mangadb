import { focusManager, onlineManager, useQueryClient } from '@tanstack/react-query'
import {
  createContext,
  type PropsWithChildren,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { createFavoritesApi, type FavoriteFolder, type FavoriteKind } from '@/api/favorites'
import { isRecord } from '@/api/validation'
import { useSession } from '@/session/SessionContext'
import { createFavoritesStore, favoriteIdentity, type FavoriteState } from '@/storage/favorites'
import { applyMemberships, FavoritesSynchronizer } from '@/sync/favorites'

interface FavoritesValue {
  isFavorite: (kind: FavoriteKind, uuid: string) => boolean
  isPendingRemoval: (kind: FavoriteKind, uuid: string) => boolean
  folders?: FavoriteFolder[]
  saveFolder: (name: string, uuid?: string) => Promise<string>
  deleteFolder: (uuid: string) => Promise<void>
  setFavorite: (kind: FavoriteKind, uuid: string, favorite: boolean, folderUuids?: string[]) => Promise<void>
  refresh: () => Promise<void>
  loaded: boolean
  supported: boolean | undefined
  pending: boolean
}

const FavoritesContext = createContext<FavoritesValue | null>(null)
const REFRESH_INTERVAL_MS = 15_000

export function FavoritesProvider({ children }: PropsWithChildren) {
  const { api, auth, serverUrl } = useSession()
  const queryClient = useQueryClient()
  const userUuid = auth?.user.uuid
  const identity = serverUrl && userUuid ? favoriteIdentity(serverUrl, userUuid) : null
  const [loaded, setLoaded] = useState<{ identity: string, state?: FavoriteState }>()
  const activeRef = useRef<{ identity: string, sync: FavoritesSynchronizer } | null>(null)

  useEffect(() => {
    if (!identity || !api || !serverUrl || !userUuid) return
    const store = createFavoritesStore(identity)
    let previous: FavoriteState | undefined
    let active = true
    const onChange = (state: FavoriteState) => {
      if (!active) return
      const before = previous
      previous = state
      const foldersChanged = !sameFolders(before?.folders, state.folders)
      const mangasChanged = !before || foldersChanged || !sameIds(before.confirmed.manga, state.confirmed.manga)
      const tagsChanged = !before || !sameIds(before.confirmed.tag, state.confirmed.tag)
      const supportChanged = before?.supported !== state.supported
      if (!before || mangasChanged || tagsChanged || supportChanged || !sameIds(before.legacy, state.legacy) ||
        before.pending.length !== state.pending.length || before.pending.some(({ operation }, index) =>
          state.pending[index]?.operation.operationId !== operation.operationId)) {
        setLoaded({ identity, state })
      }
      if (state.supported !== true) return
      const changed = new Set<string>()
      if (supportChanged || mangasChanged) changed.add('mangas')
      if (supportChanged || tagsChanged) changed.add('tags')
      if (changed.size) {
        void queryClient.invalidateQueries({ predicate: ({ queryKey }) => {
          const [resource, server, user, filters] = queryKey
          return typeof resource === 'string' && changed.has(resource) && server === serverUrl &&
            user === userUuid && isRecord(filters) && filters.favoriteOnly === true
        } })
      }
    }
    const sync = new FavoritesSynchronizer(store, createFavoritesApi(api, userUuid), onChange,
      () => onlineManager.isOnline())
    activeRef.current = { identity, sync }

    void store.read().then(state => {
      if (!previous) onChange(state)
    }, () => {
      if (active && !previous) setLoaded({ identity })
    })
    const run = () => { void sync.refresh().catch(() => {}) }
    const interval = setInterval(() => { if (focusManager.isFocused()) run() }, REFRESH_INTERVAL_MS)
    const unsubscribeFocus = focusManager.subscribe(focused => { if (focused) run() })
    const unsubscribeOnline = onlineManager.subscribe(online => { if (online) run() })
    run()
    return () => {
      active = false
      if (activeRef.current?.sync === sync) activeRef.current = null
      sync.stop()
      unsubscribeFocus()
      unsubscribeOnline()
      clearInterval(interval)
    }
  }, [api, identity, queryClient, serverUrl, userUuid])

  const local = loaded?.identity === identity ? loaded : undefined
  const state = local?.state
  const selections = useMemo(() => {
    const favorites = { manga: new Set(state?.confirmed.manga), tag: new Set(state?.confirmed.tag) }
    const removals = { manga: new Set<string>(), tag: new Set<string>() }
    for (const uuid of state?.legacy ?? []) favorites.manga.add(uuid)
    for (const { operation } of state?.pending ?? []) {
      if (operation.favorite) favorites[operation.kind].add(operation.uuid)
      else {
        favorites[operation.kind].delete(operation.uuid)
        removals[operation.kind].add(operation.uuid)
      }
    }
    const folders = applyMemberships(state?.folders, state?.pending.map(entry => entry.operation) ?? [])
    return { favorites, removals, folders }
  }, [state])

  const currentSync = useCallback(() => {
    const active = activeRef.current
    if (!active || active.identity !== identity) throw new Error('收藏需要登录')
    return active.sync
  }, [identity])

  const refresh = useCallback(async () => {
    const active = activeRef.current
    if (active && active.identity === identity) await active.sync.refresh().catch(() => {})
  }, [identity])

  const value = useMemo<FavoritesValue>(() => ({
    isFavorite: (kind, uuid) => selections.favorites[kind].has(uuid),
    isPendingRemoval: (kind, uuid) => selections.removals[kind].has(uuid),
    folders: selections.folders,
    saveFolder: (name, uuid) => currentSync().saveFolder(name, uuid),
    deleteFolder: uuid => currentSync().deleteFolder(uuid),
    setFavorite: (kind, uuid, favorite, folderUuids) => currentSync().setFavorite(kind, uuid, favorite, folderUuids),
    refresh,
    loaded: Boolean(local),
    supported: state?.supported,
    pending: Boolean(state?.pending.length),
  }), [local, state, selections, currentSync, refresh])

  return <FavoritesContext.Provider value={value}>{children}</FavoritesContext.Provider>
}

export function useFavorites() {
  const context = useContext(FavoritesContext)
  if (!context) throw new Error('useFavorites must be used inside FavoritesProvider')
  return context
}

function sameIds(first: string[], second: string[]): boolean {
  return first.length === second.length && first.every((id, index) => id === second[index])
}

function sameFolders(first?: FavoriteFolder[], second?: FavoriteFolder[]): boolean {
  if (!first || !second) return first === second
  return first.length === second.length && first.every((folder, index) => {
    const other = second[index]
    return folder.uuid === other?.uuid && folder.name === other.name && folder.updatedAt === other.updatedAt &&
      sameIds(folder.mangaUuids, other.mangaUuids)
  })
}

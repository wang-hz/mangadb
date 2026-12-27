import AsyncStorage from '@react-native-async-storage/async-storage'
import {
  isFavoriteFolders,
  isFavoriteIds,
  isFavoriteOperation,
  isFavoriteUuid,
  type FavoriteFolder,
  type FavoriteKind,
  type FavoriteOperation,
} from '@/api/favorites'
import { isRecord } from '@/api/validation'

interface PendingFavorite {
  operation: FavoriteOperation
  uncalibrated: boolean
}

interface StoredFavorites {
  folders?: FavoriteFolder[]
  confirmed: Record<FavoriteKind, string[]>
  pending: PendingFavorite[]
  supported?: boolean
  clockOffset: number | null
  lastOperationTime: number
  imported: boolean
}

export interface FavoriteState extends StoredFavorites {
  legacy: string[]
}

const writeQueues = new Map<string, Promise<unknown>>()

export function favoriteIdentity(serverUrl: string, userUuid: string): string {
  return `${encodeURIComponent(serverUrl)}:${encodeURIComponent(userUuid)}`
}

export function createFavoritesStore(identity: string) {
  const key = `mangadb.favorites.v2:${identity}`
  const legacyKey = `mangadb.favorites.v1:${identity}`

  const readState = async (): Promise<FavoriteState> => {
    const decoded = parseStored(await AsyncStorage.getItem(key))
    const stored = normalizeStored(decoded)
    const legacy = stored.imported ? [] : parseStored(await AsyncStorage.getItem(legacyKey))
    return { ...stored, legacy: Array.isArray(legacy) ? [...new Set(legacy.filter(isFavoriteUuid))] : [] }
  }

  return {
    async read(): Promise<FavoriteState> {
      await writeQueues.get(identity)?.catch(() => {})
      return readState()
    },
    async update(
      apply: (current: FavoriteState) => FavoriteState,
      signal?: AbortSignal,
    ): Promise<FavoriteState | undefined> {
      const queued = (writeQueues.get(identity) ?? Promise.resolve()).catch(() => {}).then(async () => {
        const current = await readState()
        if (signal?.aborted) return
        const next = apply(current)
        if (next !== current) {
          const { legacy: _legacy, ...persisted } = next
          await AsyncStorage.setItem(key, JSON.stringify(persisted))
          if (!current.imported && next.imported) await AsyncStorage.removeItem(legacyKey).catch(() => {})
        }
        return next
      })
      writeQueues.set(identity, queued)
      void queued.finally(() => {
        if (writeQueues.get(identity) === queued) writeQueues.delete(identity)
      }).catch(() => {})
      return queued
    },
  }
}

export type FavoritesStore = ReturnType<typeof createFavoritesStore>

function parseStored(raw: string | null): unknown {
  if (!raw) return null
  try { return JSON.parse(raw) } catch { return null }
}

function normalizeStored(value: unknown): StoredFavorites {
  const stored = isRecord(value) ? value : {}
  const confirmed = isRecord(stored.confirmed) ? stored.confirmed : {}
  return {
    folders: isFavoriteFolders(stored.folders) ? stored.folders : undefined,
    confirmed: {
      manga: isFavoriteIds(confirmed.manga) ? confirmed.manga : [],
      tag: isFavoriteIds(confirmed.tag) ? confirmed.tag : [],
    },
    pending: Array.isArray(stored.pending) ? stored.pending.filter(isPendingFavorite) : [],
    supported: typeof stored.supported === 'boolean' ? stored.supported : undefined,
    clockOffset: typeof stored.clockOffset === 'number' && Number.isFinite(stored.clockOffset)
      ? stored.clockOffset : null,
    lastOperationTime: typeof stored.lastOperationTime === 'number' && Number.isFinite(stored.lastOperationTime)
      ? stored.lastOperationTime : 0,
    imported: stored.imported === true,
  }
}

function isPendingFavorite(value: unknown): value is PendingFavorite {
  return isRecord(value) && isFavoriteOperation(value.operation) && typeof value.uncalibrated === 'boolean'
}

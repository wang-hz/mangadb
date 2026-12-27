import { ApiError, type ApiClient } from './client'
import { isRecord } from './validation'

export type FavoriteKind = 'manga' | 'tag'

export interface FavoriteTarget {
  kind: FavoriteKind
  uuid: string
}

export interface FavoriteOperation extends FavoriteTarget {
  favorite: boolean
  folderUuids?: string[]
  updatedAt: string
  operationId: string
}

export interface FavoriteFolder {
  uuid: string
  name: string
  createdAt: string
  updatedAt: string
  mangaUuids: string[]
}

export interface FavoriteSnapshot {
  folders?: FavoriteFolder[]
  mangaUuids: string[]
  tagUuids: string[]
  serverTime: string
}

export interface FavoriteResult {
  items: FavoriteOperation[]
  missing: FavoriteTarget[]
  serverTime: string
}

export const FAVORITE_BATCH_SIZE = 100
const BASE = '/api/mangadb/favorites'
const UUID = /^(?:[\da-f]{8}-[\da-f]{4}-[1-8][\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$/i

export function isFavoriteUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID.test(value)
}

export function isFavoriteTime(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value))
}

function isFavoriteTarget(value: unknown): value is FavoriteTarget {
  return isRecord(value) && (value.kind === 'manga' || value.kind === 'tag') && isFavoriteUuid(value.uuid)
}

export function isFavoriteOperation(value: unknown): value is FavoriteOperation {
  return isRecord(value) && isFavoriteTarget(value) && typeof value.favorite === 'boolean' &&
    isFavoriteTime(value.updatedAt) && isFavoriteUuid(value.operationId) &&
    (value.folderUuids === undefined || (value.kind === 'manga' && isFavoriteIds(value.folderUuids) &&
      value.favorite === (value.folderUuids.length > 0)))
}

export function isFavoriteIds(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(isFavoriteUuid)
}

function isFolder(value: unknown): value is Omit<FavoriteFolder, 'mangaUuids'> {
  return isRecord(value) && isFavoriteUuid(value.uuid) && typeof value.name === 'string' &&
    isFavoriteTime(value.createdAt) && isFavoriteTime(value.updatedAt)
}

export function isFavoriteFolders(value: unknown): value is FavoriteFolder[] {
  return Array.isArray(value) && value.every(item => isRecord(item) && isFavoriteIds(item.mangaUuids) && isFolder(item))
}

export function createFavoritesApi(client: ApiClient, userUuid: string) {
  const headers = { 'X-MangaDB-User': userUuid, 'Content-Type': 'application/json' }
  return {
    async get(signal: AbortSignal): Promise<FavoriteSnapshot> {
      const data = await client.request<unknown>(BASE, { headers, signal })
      if (!isRecord(data) || !isFavoriteIds(data.mangaUuids) || !isFavoriteIds(data.tagUuids) ||
        (data.folders !== undefined && !isFavoriteFolders(data.folders)) || !isFavoriteTime(data.serverTime)) {
        throw new ApiError('服务器返回了无效的收藏列表', 502)
      }
      return { mangaUuids: data.mangaUuids, tagUuids: data.tagUuids, serverTime: data.serverTime, folders: data.folders }
    },
    async saveFolder(name: string, uuid: string | undefined, signal: AbortSignal) {
      const data = await client.request<unknown>(`${BASE}/folders${uuid ? '/' + uuid : ''}`, {
        method: uuid ? 'PATCH' : 'POST', headers, signal, body: JSON.stringify({ name }),
      })
      if (!isFolder(data)) throw new ApiError('服务器返回了无效的收藏夹', 502)
      return data.uuid
    },
    async deleteFolder(uuid: string, signal: AbortSignal) {
      await client.request<void>(`${BASE}/folders/${uuid}`, { method: 'DELETE', headers, signal })
    },
    async submit(operations: FavoriteOperation[], signal: AbortSignal): Promise<FavoriteResult> {
      const data = await client.request<unknown>(BASE, {
        method: 'POST', headers, signal, body: JSON.stringify({ operations }),
      })
      if (!isRecord(data) || !Array.isArray(data.items) || !data.items.every(isFavoriteOperation) ||
        !Array.isArray(data.missing) || !data.missing.every(isFavoriteTarget) || !isFavoriteTime(data.serverTime)) {
        throw new ApiError('服务器返回了无效的收藏更新结果', 502)
      }
      return { items: data.items, missing: data.missing, serverTime: data.serverTime }
    },
    async importLegacy(mangaUuids: string[], signal: AbortSignal): Promise<void> {
      await client.request<void>(`${BASE}/import`, {
        method: 'POST', headers, signal, body: JSON.stringify({ mangaUuids }),
      })
    },
  }
}

export type FavoritesApi = ReturnType<typeof createFavoritesApi>

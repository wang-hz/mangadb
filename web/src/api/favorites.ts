import { RequestError, requestForUser } from './request'

const BASE = '/api/mangadb/favorites'

export type FavoriteKind = 'manga' | 'tag'

export interface FavoriteFolder {
  uuid: string
  name: string
  createdAt: string
  updatedAt: string
  mangaUuids: string[]
}

interface FavoriteSnapshot {
  folders: FavoriteFolder[]
  mangaUuids: string[]
  tagUuids: string[]
  serverTime: string
}

interface FavoriteTarget { kind: FavoriteKind; uuid: string }

export interface FavoriteOperation extends FavoriteTarget {
  favorite: boolean
  folderUuids?: string[]
  updatedAt: string
  operationId: string
}

interface FavoriteResult {
  items: FavoriteOperation[]
  missing: FavoriteTarget[]
  serverTime: string
}

export class FavoriteClockError extends Error {
  constructor(readonly serverTime: string) {
    super('Favorite clock out of sync')
  }
}

export function getFavorites(userUuid: string, signal: AbortSignal): Promise<FavoriteSnapshot> {
  return requestForUser(BASE, userUuid, { signal })
}

export async function postFavorite(userUuid: string, operation: FavoriteOperation, signal: AbortSignal): Promise<FavoriteResult> {
  try {
    return await requestForUser(BASE, userUuid, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ operations: [operation] }),
      signal,
    })
  } catch (error) {
    if (error instanceof RequestError && error.status === 409) {
      const result = JSON.parse(error.body) as { serverTime?: string }
      if (result.serverTime && Number.isFinite(Date.parse(result.serverTime))) {
        throw new FavoriteClockError(result.serverTime)
      }
    }
    throw error
  }
}

export function saveFolder(userUuid: string, signal: AbortSignal, name: string, uuid?: string) {
  return requestForUser<Omit<FavoriteFolder, 'mangaUuids'>>(`${BASE}/folders${uuid ? '/' + uuid : ''}`, userUuid, {
    method: uuid ? 'PATCH' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
    signal,
  })
}

export function deleteFolder(userUuid: string, signal: AbortSignal, uuid: string) {
  return requestForUser<void>(`${BASE}/folders/${uuid}`, userUuid, { method: 'DELETE', signal })
}

import { RequestError, requestForUser } from './request'

const BASE = '/api/mangadb/favorites'

export type FavoriteKind = 'manga' | 'tag'

interface FavoriteSnapshot {
  mangaUuids: string[]
  tagUuids: string[]
  serverTime: string
}

interface FavoriteTarget { kind: FavoriteKind; uuid: string }

export interface FavoriteOperation extends FavoriteTarget {
  favorite: boolean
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

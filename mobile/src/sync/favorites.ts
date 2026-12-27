import * as Crypto from 'expo-crypto'
import { ApiError } from '@/api/client'
import {
  FAVORITE_BATCH_SIZE,
  isFavoriteTime,
  isFavoriteUuid,
  type FavoriteFolder,
  type FavoriteKind,
  type FavoriteOperation,
  type FavoriteResult,
  type FavoriteTarget,
  type FavoritesApi,
} from '@/api/favorites'
import { isRecord } from '@/api/validation'
import type { FavoriteState, FavoritesStore } from '@/storage/favorites'

const MAX_FUTURE_MS = 60_000

export class FavoritesSynchronizer {
  private controller = new AbortController()
  private flight: Promise<void> | null = null
  private queuedWhileSyncing = false

  constructor(
    private store: FavoritesStore,
    private api: FavoritesApi,
    private onChange: (state: FavoriteState) => void,
    private isOnline: () => boolean,
  ) {}

  stop() {
    this.controller.abort()
  }

  async saveFolder(name: string, uuid?: string) {
    const saved = await this.api.saveFolder(name, uuid, this.controller.signal)
    await this.refreshFolders()
    return saved
  }

  async deleteFolder(uuid: string) {
    await this.api.deleteFolder(uuid, this.controller.signal)
    await this.refreshFolders()
  }

  private async refreshFolders() {
    // A fetch that started before the folder edit may still be in flight.
    await this.flight?.catch(() => {})
    await this.refresh()
  }

  async setFavorite(kind: FavoriteKind, uuid: string, favorite: boolean, folderUuids?: string[]) {
    if (!isFavoriteUuid(uuid)) throw new Error('无效的收藏标识')
    const saved = await this.update(state => {
      const timestamp = Math.max(Date.now() + (state.clockOffset ?? 0), state.lastOperationTime + 1)
      const operation = {
        kind, uuid, favorite, folderUuids, updatedAt: new Date(timestamp).toISOString(), operationId: Crypto.randomUUID(),
      }
      return {
        ...state,
        pending: [
          ...state.pending.filter(entry => favoriteKey(entry.operation) !== favoriteKey(operation)),
          { operation, uncalibrated: state.clockOffset === null },
        ],
        lastOperationTime: timestamp,
      }
    })
    if (!saved) throw new Error('收藏会话已切换')
    if (this.flight) this.queuedWhileSyncing = true
    else void this.refresh().catch(() => {})
  }

  refresh(): Promise<void> {
    if (this.controller.signal.aborted || !this.isOnline()) return Promise.resolve()
    if (this.flight) return this.flight
    this.flight = this.syncWithClockRetry().then(() => {
      const queued = this.queuedWhileSyncing
      this.finishSync()
      if (queued) void this.refresh().catch(() => {})
    }, error => {
      this.finishSync()
      throw error
    })
    return this.flight
  }

  private finishSync() {
    this.flight = null
    this.queuedWhileSyncing = false
  }

  private async syncWithClockRetry() {
    try {
      await this.sync()
    } catch (error) {
      if (!this.controller.signal.aborted && error instanceof ApiError && error.status === 409 &&
        isRecord(error.body) && isFavoriteTime(error.body.serverTime)) {
        const serverTime = error.body.serverTime
        await this.update(state => calibrateClock(state, serverTime))
        await this.sync()
        return
      }
      throw error
    }
  }

  private async sync() {
    const signal = this.controller.signal
    if (signal.aborted) return
    let snapshot
    try {
      snapshot = await this.api.get(signal)
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        await this.update(state => state.supported === false ? state : { ...state, supported: false })
        return
      }
      throw error
    }
    if (signal.aborted) return
    const { legacy } = await this.store.read()
    for (let offset = 0; offset < legacy.length; offset += FAVORITE_BATCH_SIZE) {
      if (signal.aborted) return
      await this.api.importLegacy(legacy.slice(offset, offset + FAVORITE_BATCH_SIZE), signal)
    }
    if (legacy.length && !signal.aborted) snapshot = await this.api.get(signal)
    const { mangaUuids, tagUuids, serverTime, folders } = snapshot
    const state = await this.update(current => ({
      ...calibrateClock(pruneDeletedFolders(current, folders), serverTime),
      folders,
      confirmed: { manga: [...new Set(mangaUuids)].sort(), tag: [...new Set(tagUuids)].sort() },
      imported: true,
      legacy: [],
      supported: true,
    }))
    if (!state) return
    const pending = state.pending.map(entry => entry.operation)
      .filter(op => folders || op.folderUuids === undefined)
    for (let offset = 0; offset < pending.length; offset += FAVORITE_BATCH_SIZE) {
      if (signal.aborted) return
      const operations = pending.slice(offset, offset + FAVORITE_BATCH_SIZE)
      const result = await this.api.submit(operations, signal)
      await this.update(current => applyResult(current, operations, result))
      // A legacy add can create Default. Fetch its server-assigned UUID immediately.
      if (folders && operations.some(op => op.kind === 'manga' && op.favorite && !op.folderUuids)) {
        this.queuedWhileSyncing = true
      }
    }
  }

  private async update(apply: (state: FavoriteState) => FavoriteState) {
    const signal = this.controller.signal
    const state = await this.store.update(apply, signal)
    if (state && !signal.aborted) this.onChange(state)
    return state
  }
}

function pruneDeletedFolders(state: FavoriteState, folders?: FavoriteFolder[]): FavoriteState {
  if (!folders) return state
  const existing = new Set(folders.map(folder => folder.uuid))
  const pending = state.pending.flatMap(entry => {
    const { operation } = entry
    if (!operation.folderUuids?.length) return [entry]
    const folderUuids = operation.folderUuids.filter(id => existing.has(id))
    // Losing every destination while offline must not become a global unfavorite.
    return folderUuids.length ? [{ ...entry, operation: { ...operation, folderUuids } }] : []
  })
  return { ...state, pending }
}

export function applyMemberships(folders: FavoriteFolder[] | undefined, changes: FavoriteOperation[]) {
  const selections = new Map(changes.filter(item => item.kind === 'manga' && (!item.favorite || item.folderUuids))
    .map(item => [item.uuid, new Set(item.folderUuids)]))
  if (!selections.size) return folders
  return folders?.map(folder => {
    const mangas = new Set(folder.mangaUuids)
    for (const [uuid, selected] of selections) {
      if (selected.has(folder.uuid)) mangas.add(uuid)
      else mangas.delete(uuid)
    }
    return { ...folder, mangaUuids: [...mangas].sort() }
  })
}

function favoriteKey(target: FavoriteTarget): string {
  return `${target.kind}:${target.uuid}`
}

function calibrateClock(state: FavoriteState, serverTime: string): FavoriteState {
  const serverTimestamp = Date.parse(serverTime)
  const offset = serverTimestamp - Date.now()
  const futureLimit = serverTimestamp + MAX_FUTURE_MS
  const pending = state.pending.map(entry => {
    const timestamp = Date.parse(entry.operation.updatedAt)
    if (!entry.uncalibrated && timestamp <= futureLimit) return entry
    const corrected = Math.min(serverTimestamp, timestamp + offset - (state.clockOffset ?? 0))
    return {
      operation: { ...entry.operation, updatedAt: new Date(corrected).toISOString() },
      uncalibrated: false,
    }
  })
  const previousTime = state.clockOffset !== null && state.lastOperationTime <= futureLimit
    ? state.lastOperationTime : 0
  const lastOperationTime = pending.reduce((latest, entry) =>
    Math.max(latest, Date.parse(entry.operation.updatedAt)), Math.max(previousTime, serverTimestamp))
  return { ...state, pending, lastOperationTime, clockOffset: offset }
}

function applyResult(state: FavoriteState, sent: FavoriteOperation[], result: FavoriteResult): FavoriteState {
  const sentIds = new Map(sent.map(operation => [favoriteKey(operation), operation.operationId]))
  const acknowledged = new Set<string>()
  const confirmed = { manga: new Set(state.confirmed.manga), tag: new Set(state.confirmed.tag) }
  for (const item of result.items) {
    const key = favoriteKey(item)
    if (!sentIds.has(key)) continue
    if (item.favorite) confirmed[item.kind].add(item.uuid)
    else confirmed[item.kind].delete(item.uuid)
    acknowledged.add(key)
  }
  for (const item of result.missing) {
    const key = favoriteKey(item)
    if (!sentIds.has(key)) continue
    confirmed[item.kind].delete(item.uuid)
    acknowledged.add(key)
  }
  const pending = state.pending.filter(({ operation }) => {
    const key = favoriteKey(operation)
    return !acknowledged.has(key) || sentIds.get(key) !== operation.operationId
  })
  return calibrateClock({
    ...state,
    pending,
    folders: applyMemberships(state.folders, [
      ...result.items,
      ...sent.filter(op => result.missing.some(item => favoriteKey(item) === favoriteKey(op)))
        .map(op => ({ ...op, favorite: false, folderUuids: [] })),
    ]),
    confirmed: { manga: [...confirmed.manga].sort(), tag: [...confirmed.tag].sort() },
  }, result.serverTime)
}

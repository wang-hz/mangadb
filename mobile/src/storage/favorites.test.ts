import AsyncStorage from '@react-native-async-storage/async-storage'
import { ApiError } from '@/api/client'
import type { FavoriteOperation, FavoriteResult, FavoritesApi, FavoriteSnapshot } from '@/api/favorites'
import { FavoritesSynchronizer } from '@/sync/favorites'
import { createFavoritesStore, favoriteIdentity } from './favorites'

jest.mock('expo-crypto', () => ({ randomUUID: require('node:crypto').randomUUID }))

const server = 'https://manga.example'
const identity = favoriteIdentity(server, 'reader')
const legacyKey = `mangadb.favorites.v1:${identity}`
const manga = uuid(1)
const tag = uuid(2)

let entries: Map<string, string>
let store: ReturnType<typeof createFavoritesStore>

beforeEach(() => {
  entries = new Map()
  store = createFavoritesStore(identity)
  jest.mocked(AsyncStorage.getItem).mockImplementation(async key => entries.get(key) ?? null)
  jest.mocked(AsyncStorage.setItem).mockImplementation(async (key, value) => { entries.set(key, value) })
  jest.mocked(AsyncStorage.removeItem).mockImplementation(async key => { entries.delete(key) })
})

it('restores identity-scoped favorites, coalescing edits by type and UUID', async () => {
  entries.set(legacyKey, JSON.stringify([manga, '', 4, manga, 'not-a-uuid']))
  const sync = new FavoritesSynchronizer(store, mockApi(), jest.fn(), () => false)
  await Promise.all([
    sync.setFavorite('manga', manga, true),
    sync.setFavorite('tag', manga, true),
    sync.setFavorite('manga', manga, false),
  ])

  const restarted = await createFavoritesStore(identity).read()
  expect(restarted.legacy).toEqual([manga])
  expect(restarted.pending.map(({ operation }) => operation)).toEqual([
    expect.objectContaining({ kind: 'tag', uuid: manga, favorite: true }),
    expect.objectContaining({ kind: 'manga', uuid: manga, favorite: false }),
  ])
  expect(await createFavoritesStore(favoriteIdentity(server, 'another-reader')).read())
    .toMatchObject({ legacy: [], pending: [] })
  expect(await createFavoritesStore(favoriteIdentity('https://another.example', 'reader')).read())
    .toMatchObject({ legacy: [], pending: [] })
})

it('retains legacy data and queued edits on an old server and restores capability after upgrade', async () => {
  entries.set(legacyKey, JSON.stringify([manga]))
  const api = mockApi()
  api.get.mockRejectedValueOnce(new ApiError('Not Found', 404))
  const sync = new FavoritesSynchronizer(store, api, jest.fn(), () => true)
  await sync.refresh()
  expect(await createFavoritesStore(identity).read()).toMatchObject({ supported: false, legacy: [manga] })
  expect(api.importLegacy).not.toHaveBeenCalled()

  await sync.setFavorite('tag', tag, true)
  await sync.refresh()
  expect(api.importLegacy).toHaveBeenCalledWith([manga], expect.anything())
  expect(await createFavoritesStore(identity).read())
    .toMatchObject({ supported: true, confirmed: { tag: [tag] }, pending: [], legacy: [] })
})

it('retries interrupted migration, then uses the server snapshot instead of the legacy set', async () => {
  const identifiers = Array.from({ length: 101 }, (_, index) => uuid(index + 1))
  entries.set(legacyKey, JSON.stringify(identifiers))
  const api = mockApi()
  api.importLegacy.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new ApiError('Offline', 0))
  const sync = new FavoritesSynchronizer(store, api, jest.fn(), () => true)
  await expect(sync.refresh()).rejects.toMatchObject({ status: 0 })
  expect((await store.read()).legacy).toEqual(identifiers)
  expect(entries.has(legacyKey)).toBe(true)

  api.get.mockResolvedValue({ mangaUuids: [identifiers[100]!], tagUuids: [], serverTime: now() })
  await sync.refresh()
  expect(api.importLegacy.mock.calls.map(([batch]) => batch.length)).toEqual([100, 1, 100, 1])
  expect(await store.read()).toMatchObject({
    imported: true, confirmed: { manga: [identifiers[100]!] }, legacy: [],
  })
  expect(entries.has(legacyKey)).toBe(false)
})

it('preserves an edit made while a prior edit is in flight', async () => {
  const api = mockApi()
  let online = false
  const sync = new FavoritesSynchronizer(store, api, jest.fn(), () => online)
  await sync.setFavorite('manga', manga, true)

  const uploadStarted = deferred()
  const finishFirstUpload = deferred()
  const nextSnapshot = deferred()
  api.get.mockImplementationOnce(async () => snapshot()).mockImplementationOnce(async () => {
    await nextSnapshot.promise
    return snapshot([manga])
  })
  api.submit.mockImplementationOnce(async operations => {
    uploadStarted.resolve()
    await finishFirstUpload.promise
    return { items: operations, missing: [], serverTime: now() }
  })

  online = true
  const first = sync.refresh()
  await uploadStarted.promise
  await sync.setFavorite('manga', manga, false)
  finishFirstUpload.resolve()
  await first

  expect(await store.read()).toMatchObject({
    confirmed: { manga: [manga] }, pending: [{ operation: { favorite: false } }],
  })
  nextSnapshot.resolve()
  await sync.refresh()
  expect(await store.read()).toMatchObject({ confirmed: { manga: [] }, pending: [] })
})

it('retains a failed upload across restart and clears a missing target on retry', async () => {
  const api = mockApi()
  let online = false
  const sync = new FavoritesSynchronizer(store, api, jest.fn(), () => online)
  await sync.setFavorite('manga', manga, true)
  const operationId = (await store.read()).pending[0]?.operation.operationId

  online = true
  api.submit.mockRejectedValueOnce(new ApiError('Offline', 0))
  await expect(sync.refresh()).rejects.toMatchObject({ status: 0 })
  const reopened = createFavoritesStore(identity)
  expect((await reopened.read()).pending[0]?.operation.operationId).toBe(operationId)

  api.submit.mockResolvedValueOnce({ items: [], missing: [{ kind: 'manga', uuid: manga }], serverTime: now() })
  await new FavoritesSynchronizer(reopened, api, jest.fn(), () => true).refresh()
  expect(await reopened.read()).toMatchObject({ confirmed: { manga: [] }, pending: [] })
  expect(api.submit.mock.calls.map(([operations]) => operations[0]?.operationId)).toEqual([operationId, operationId])
})

it('does not publish a snapshot or upload a queue after the session stops', async () => {
  const api = mockApi()
  const onChange = jest.fn()
  let online = false
  const sync = new FavoritesSynchronizer(store, api, onChange, () => online)
  await sync.setFavorite('manga', manga, true)
  onChange.mockClear()

  const finishFetch = deferred()
  api.get.mockImplementationOnce(async () => {
    await finishFetch.promise
    return snapshot([manga])
  })
  online = true
  const refresh = sync.refresh()
  sync.stop()
  finishFetch.resolve()
  await refresh

  expect(onChange).not.toHaveBeenCalled()
  expect(api.submit).not.toHaveBeenCalled()
  expect(await store.read()).toMatchObject({ confirmed: { manga: [] }, pending: [{ operation: { favorite: true } }] })
})

it('recalibrates a rejected future timestamp and retries the same operation', async () => {
  const api = mockApi()
  let online = false
  const sync = new FavoritesSynchronizer(store, api, jest.fn(), () => online)
  await sync.setFavorite('tag', tag, true)

  const serverTime = new Date(Date.now() - 30 * 60_000).toISOString()
  api.get.mockImplementationOnce(async () => snapshot()).mockResolvedValue({ ...snapshot(), serverTime })
  api.submit.mockRejectedValueOnce(new ApiError('Future operation', 409, { serverTime }))
  online = true
  await sync.refresh()

  const first = api.submit.mock.calls[0]?.[0][0] as FavoriteOperation
  const retry = api.submit.mock.calls[1]?.[0][0] as FavoriteOperation
  expect(retry.operationId).toBe(first.operationId)
  expect(Date.parse(retry.updatedAt)).toBeLessThan(Date.parse(first.updatedAt))
  expect(Date.parse(retry.updatedAt)).toBeLessThanOrEqual(Date.parse(serverTime))
  expect(await store.read()).toMatchObject({ confirmed: { tag: [tag] }, pending: [] })
})

function uuid(index: number) {
  return `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`
}

function now() {
  return new Date().toISOString()
}

function snapshot(mangaUuids: string[] = []): FavoriteSnapshot {
  return { mangaUuids, tagUuids: [], serverTime: now() }
}

function mockApi(): jest.Mocked<FavoritesApi> {
  return {
    get: jest.fn(async (_signal: AbortSignal) => snapshot()),
    saveFolder: jest.fn(async (_name: string, _uuid: string | undefined, _signal: AbortSignal) => uuid(3)),
    deleteFolder: jest.fn(async (_uuid: string, _signal: AbortSignal) => {}),
    submit: jest.fn(async (operations: FavoriteOperation[], _signal: AbortSignal): Promise<FavoriteResult> =>
      ({ items: operations, missing: [], serverTime: now() })),
    importLegacy: jest.fn(async (_mangaUuids: string[], _signal: AbortSignal) => {}),
  }
}

function deferred() {
  let resolve!: () => void
  const promise = new Promise<void>(done => { resolve = done })
  return { promise, resolve }
}

it('keeps multi-folder choices across restart and skips deleted destinations on reconnect', async () => {
  const api = mockApi()
  const folder = { uuid: uuid(3), name: 'Default', createdAt: now(), updatedAt: now(), mangaUuids: [] }
  const other = { ...folder, uuid: uuid(4), name: 'Later' }
  api.get.mockResolvedValueOnce({ ...snapshot(), folders: [folder, other] })
  let online = true
  const sync = new FavoritesSynchronizer(store, api, jest.fn(), () => online)
  await sync.refresh()
  online = false
  await sync.setFavorite('manga', manga, true, [folder.uuid, other.uuid])
  await sync.setFavorite('manga', uuid(5), true, [other.uuid])
  await sync.setFavorite('tag', tag, true)
  const reopened = createFavoritesStore(identity)
  expect((await reopened.read()).pending[0]?.operation.folderUuids).toEqual([folder.uuid, other.uuid])
  api.get.mockResolvedValue({ ...snapshot(), folders: [folder] })
  await new FavoritesSynchronizer(reopened, api, jest.fn(), () => true).refresh()
  expect(api.submit.mock.calls[0]?.[0]).toEqual([
    expect.objectContaining({ uuid: manga, folderUuids: [folder.uuid] }),
    expect.objectContaining({ uuid: tag, kind: 'tag' }),
  ])
  expect(await reopened.read()).toMatchObject({
    confirmed: { manga: [manga], tag: [tag] }, folders: [{ ...folder, mangaUuids: [manga] }], pending: [],
  })
})

it('refreshes folder metadata after creation, rename and deletion', async () => {
  const api = mockApi()
  const folder = { uuid: uuid(3), name: 'Later', createdAt: now(), updatedAt: now(), mangaUuids: [] }
  const sync = new FavoritesSynchronizer(store, api, jest.fn(), () => true)
  api.get.mockResolvedValueOnce({ ...snapshot(), folders: [folder] })
    .mockResolvedValueOnce({ ...snapshot(), folders: [{ ...folder, name: 'Read' }] })
    .mockResolvedValueOnce({ ...snapshot(), folders: [] })
  expect(await sync.saveFolder(folder.name)).toBe(folder.uuid)
  expect((await store.read()).folders).toEqual([folder])
  await sync.saveFolder('Read', folder.uuid)
  expect((await store.read()).folders?.[0]?.name).toBe('Read')
  await sync.deleteFolder(folder.uuid)
  expect((await store.read()).folders).toEqual([])
})

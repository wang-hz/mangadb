import assert from 'node:assert/strict'
import { it } from 'node:test'
import {
  calibrate, emptySyncState, mergeRemote, ProgressSynchronizer, queueOperation,
  type ProgressOperation, type RemoteProgress, type SyncRequest, type SyncStore,
} from '../progress/protocol'

const operation: ProgressOperation = {
  mangaUuid: 'manga', operationId: 'one', pageIndex: 4, mode: 'paged', state: 'reading',
  hiddenFromRecent: false, deleted: false, updatedAt: '2026-01-02T00:00:00.000Z',
}
const remote: RemoteProgress = {
  ...operation, pageCount: 10, manga: {
    uuid: 'manga', displayTitle: 'Manga', originalTitle: 'Manga', cover: 0, publishDate: null,
    createAt: operation.updatedAt, updateAt: operation.updatedAt,
  },
}

it('retains a newer local edit and accepts a newer deletion', () => {
  const state = emptySyncState()
  queueOperation(state, operation)
  assert.equal(mergeRemote(state, { ...remote, updatedAt: '2026-01-01T00:00:00.000Z' }), false)
  assert.equal(mergeRemote(state, { ...remote, deleted: true, updatedAt: '2026-01-03T00:00:00.000Z' }), true)
  assert.equal(state.records.manga.deleted, true)
})

it('calibrates offline operations and their local records only once', t => {
  const updatedAt = '2026-01-02T01:00:00.000Z'
  t.mock.method(Date, 'now', () => Date.parse(updatedAt))
  const state = emptySyncState()
  state.records.manga = { ...remote, updatedAt }
  queueOperation(state, { ...operation, updatedAt })
  calibrate(state, operation.updatedAt)
  assert.equal(state.pending.manga.updatedAt, operation.updatedAt)
  assert.equal(state.records.manga.updatedAt, operation.updatedAt)
  calibrate(state, '2026-01-02T00:00:05.000Z')
  assert.equal(state.pending.manga.updatedAt, operation.updatedAt)
})

it('corrects future pending timestamps after a clock jump without changing earlier edits', t => {
  const updatedAt = '2030-01-02T00:00:00.000Z'
  t.mock.method(Date, 'now', () => Date.parse(updatedAt))
  const state = emptySyncState()
  state.calibrated = true
  const earlier = { ...operation, mangaUuid: 'earlier', updatedAt: '2026-01-01T00:00:00.000Z' }
  queueOperation(state, { ...earlier })
  queueOperation(state, { ...operation, updatedAt })
  calibrate(state, operation.updatedAt)
  assert.equal(state.pending.manga.updatedAt, operation.updatedAt)
  assert.deepEqual(state.pending.earlier, earlier)
})

const emptyPage = { items: [], next: null, serverTime: operation.updatedAt }
const acknowledgement = { items: [remote], missing: [], serverTime: operation.updatedAt }

function fixture(...responses: unknown[]) {
  const applied: Parameters<SyncStore['apply']>[] = []
  const calls: Parameters<SyncRequest>[] = []
  const store: SyncStore = {
    calibrate: async () => {},
    pending: async () => [operation],
    apply: async (...args) => { applied.push(args) },
  }
  const request = async <T>(...args: Parameters<SyncRequest>): Promise<T> => {
    calls.push(args)
    const response = responses.shift()
    if (response instanceof Error) throw response
    return response as T
  }
  return { sync: new ProgressSynchronizer(store, request), applied, calls }
}

it('paginates a single in-flight sync and acknowledges the submitted snapshot', async () => {
  const { sync, calls, applied } = fixture({ ...emptyPage, items: [remote], next: 'next' }, emptyPage, acknowledgement)
  const first = sync.sync()
  assert.equal(sync.sync(), first)
  await first
  assert.equal(calls[1][0], '/api/mangadb/reading-progress?after=next')
  assert.equal(calls[2][1]?.method, 'POST')
  assert.equal(calls[2][1]?.body, JSON.stringify({ operations: [operation] }))
  assert.equal(applied.length, 3)
  assert.deepEqual(applied[0][0], [remote])
  assert.deepEqual(applied[1][0], [])
  assert.deepEqual(applied[2], [[remote], [operation], []])
})

it('does not apply a late response after the account synchronizer stops', async () => {
  const { sync, calls, applied } = fixture({ ...emptyPage, items: [remote] })
  const flight = sync.sync()
  sync.stop()
  await flight
  assert.equal(calls[0][1]?.signal?.aborted, true)
  assert.deepEqual(applied, [])
})

it('keeps operations on a failed upload and retries the same payload', async () => {
  const { sync, calls, applied } = fixture(emptyPage, new Error('offline'), emptyPage, acknowledgement)
  await assert.rejects(sync.sync(), /offline/)
  assert.equal(applied.length, 1)
  assert.equal(applied[0][1], undefined)
  await sync.sync(true)
  assert.equal(calls[1][1]?.body, calls[3][1]?.body)
  assert.deepEqual(applied[2], [[remote], [operation], []])
})

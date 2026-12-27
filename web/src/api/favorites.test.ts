import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { deleteFolder, FavoriteClockError, getFavorites, postFavorite, saveFolder, type FavoriteOperation } from './favorites';
import { api } from './index';

const userUuid = 'c51d8133-967e-43ed-914c-18d48f23793d';
const operation: FavoriteOperation = {
  kind: 'tag',
  uuid: '59b03599-f133-4264-84c5-6aeb03b5ab08',
  favorite: true,
  operationId: '44e7aa06-10cc-4542-8bbe-47eeb48bdb46',
  updatedAt: '2026-09-01T00:00:01.000Z',
};
const serverTime = '2026-09-01T00:00:02.000Z';
const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
let signedInUser: string;

beforeEach(() => {
  signedInUser = userUuid;
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: () => JSON.stringify({ uuid: signedInUser }) },
  });
});

afterEach(() => {
  mock.restoreAll();
  if (originalStorage) Object.defineProperty(globalThis, 'localStorage', originalStorage);
  else Reflect.deleteProperty(globalThis, 'localStorage');
});

test('favorites requests use the current account and bypass the browser cache', async () => {
  const snapshot = { mangaUuids: [], tagUuids: [operation.uuid], serverTime };
  const submitted = { items: [operation], missing: [], serverTime };
  const fetcher = mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    assert.equal(url, '/api/mangadb/favorites');
    assert.equal(options.cache, 'no-store');
    assert.equal(options.credentials, 'include');
    assert.equal(new Headers(options.headers).get('X-MangaDB-User'), userUuid);
    if (options.method !== 'POST') return Response.json(snapshot);
    assert.equal(new Headers(options.headers).get('Content-Type'), 'application/json');
    assert.deepEqual(JSON.parse(options.body as string), { operations: [operation] });
    return Response.json(submitted);
  });

  const signal = new AbortController().signal;
  assert.deepEqual(await getFavorites(userUuid, signal), snapshot);
  assert.deepEqual(await postFavorite(userUuid, operation, signal), submitted);
  assert.equal(fetcher.mock.callCount(), 2);
});

test('favorites writes expose the server clock conflict for retry', async () => {
  mock.method(globalThis, 'fetch', async () => Response.json({ serverTime }, { status: 409 }));
  await assert.rejects(postFavorite(userUuid, operation, new AbortController().signal), error => {
    return error instanceof FavoriteClockError && error.serverTime === serverTime;
  });
});

test('account changes before sending a favorite edit prevent the request', async () => {
  const fetcher = mock.method(globalThis, 'fetch');
  signedInUser = 'different-user';
  await assert.rejects(postFavorite(userUuid, operation, new AbortController().signal), /Session changed/);
  await assert.rejects(api.getMangas({ page: 1, limit: 10, favoriteOnly: true }, userUuid), /Session changed/);
  assert.equal(fetcher.mock.callCount(), 0);
});

test('an account change while decoding favorites discards the response', async () => {
  mock.method(globalThis, 'fetch', async () => {
    const response = Response.json({ mangaUuids: [], tagUuids: [operation.uuid], serverTime });
    const read = response.json.bind(response);
    response.json = async () => {
      signedInUser = 'different-user';
      return read();
    };
    return response;
  });
  await assert.rejects(getFavorites(userUuid, new AbortController().signal), /Session changed/);
});

test('favorites catalog queries preserve search, sorting, pagination and tag type', async () => {
  const requests: URL[] = [];
  mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    requests.push(new URL(url, 'https://mangadb.example'));
    assert.equal(options.cache, 'no-store');
    assert.equal(new Headers(options.headers).get('X-MangaDB-User'), userUuid);
    return Response.json({ items: [], total: 0, page: 3, limit: 12 });
  });
  const filters = { page: 3, limit: 12, search: '青少年 漫画', sortBy: 'createAt', sortOrder: 'asc', favoriteOnly: true };
  await api.getMangas(filters, userUuid);
  await api.getTags({ ...filters, tagTypeName: '作者' }, userUuid);

  assert.deepEqual(requests.map(url => url.pathname), ['/api/mangadb/mangas', '/api/mangadb/tags']);
  const expected = { page: '3', limit: '12', search: '青少年 漫画', sortBy: 'createAt', sortOrder: 'asc', favoriteOnly: 'true' };
  assert.deepEqual(Object.fromEntries(requests[0].searchParams), expected);
  assert.deepEqual(Object.fromEntries(requests[1].searchParams), { ...expected, tagTypeName: '作者' });
});

test('unfiltered catalog requests keep their existing cache behavior', async () => {
  const fetcher = mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    assert.equal(url, '/api/mangadb/mangas?page=1&limit=10');
    assert.equal(options.cache, undefined);
    assert.equal(new Headers(options.headers).get('X-MangaDB-User'), null);
    return Response.json({ items: [], total: 0, page: 1, limit: 10 });
  });
  await api.getMangas({ page: 1, limit: 10, favoriteOnly: false });
  assert.equal(fetcher.mock.callCount(), 1);
});

test('folder writes send only names, and folder filters use the signed-in account', async () => {
  const signal = new AbortController().signal;
  const folder = { uuid: operation.uuid, name: 'Books', createdAt: serverTime, updatedAt: serverTime };
  const base = '/api/mangadb/favorites/folders';
  const requests: unknown[] = [];
  mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    assert.equal(new Headers(options.headers).get('X-MangaDB-User'), userUuid);
    assert.equal(options.cache, 'no-store');
    requests.push([url, options.method, options.body && JSON.parse(options.body as string)]);
    return options.method === 'DELETE' ? new Response(null, { status: 204 }) : Response.json(folder);
  });
  await saveFolder(userUuid, signal, folder.name);
  await saveFolder(userUuid, signal, 'New', folder.uuid);
  await api.getMangas({ page: 1, limit: 10, favoriteFolderUuid: folder.uuid }, userUuid);
  await deleteFolder(userUuid, signal, folder.uuid);
  assert.deepEqual(requests, [
    [base, 'POST', { name: 'Books' }],
    [base + '/' + folder.uuid, 'PATCH', { name: 'New' }],
    ['/api/mangadb/mangas?page=1&limit=10&favoriteOnly=true&favoriteFolderUuid=' + folder.uuid, undefined, undefined],
    [base + '/' + folder.uuid, 'DELETE', undefined],
  ]);
});

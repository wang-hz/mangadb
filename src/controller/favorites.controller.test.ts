import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { it } from 'node:test';
import express from 'express';
import jwt from 'jsonwebtoken';
import prisma from '@/config/database';
import { JWT_SECRET } from '@/config/env';
import { requireAuth } from '@/middleware/auth';
import router from '@/route/mangadb.route';
import type { FavoriteOperation } from '@/type/favorites';

// Run only against a disposable, migrated database.
it('syncs manga and tag favorites across sessions, isolates accounts and filters catalogs', {
  skip: process.env.FAVORITES_INTEGRATION !== '1',
}, async () => {
  const userUuid = randomUUID();
  const otherUserUuid = randomUUID();
  const marker = randomUUID();
  const mangaUuid = randomUUID();
  const otherMangaUuid = randomUUID();
  const tagUuid = randomUUID();
  const otherTagUuid = randomUUID();
  const tagTypeUuid = randomUUID();
  const missingUuid = randomUUID();
  const app = express();
  app.use(express.json());
  app.use('/api/mangadb', requireAuth, router);
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const base = `http://127.0.0.1:${address.port}/api/mangadb`;
  const headersFor = (uuid: string) => ({
    Authorization: `Bearer ${jwt.sign({ sub: uuid, uuid, role: 'user', jti: randomUUID() }, JWT_SECRET, { expiresIn: '1h' })}`,
    'Content-Type': 'application/json',
    'X-MangaDB-User': uuid,
  });
  const firstDevice = headersFor(userUuid);
  const secondDevice = headersFor(userUuid);
  const otherAccount = headersFor(otherUserUuid);
  const now = Date.now();
  const operation = (kind: FavoriteOperation['kind'], uuid: string): FavoriteOperation => ({
    kind, uuid, favorite: true, updatedAt: new Date(now - 1000).toISOString(), operationId: randomUUID(),
  });
  const manga = operation('manga', mangaUuid);
  const otherManga = operation('manga', otherMangaUuid);
  const tag = operation('tag', tagUuid);
  const otherTag = operation('tag', otherTagUuid);
  const missing = operation('tag', missingUuid);
  const post = (path: string, headers: ReturnType<typeof headersFor>, body: unknown) =>
    fetch(`${base}${path}`, { headers, method: 'POST', body: JSON.stringify(body) });
  const submit = (headers: ReturnType<typeof headersFor>, operations: FavoriteOperation[]) =>
    post('/favorites', headers, { operations });
  const list = async (headers: ReturnType<typeof headersFor>) => {
    const response = await fetch(`${base}/favorites`, { headers });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    assert.match(response.headers.get('vary') ?? '', /X-MangaDB-User/i);
    const { mangaUuids, tagUuids, serverTime } = await response.json();
    assert.ok(Number.isFinite(Date.parse(serverTime)));
    return { mangaUuids, tagUuids };
  };

  try {
    await prisma.user.createMany({ data: [userUuid, otherUserUuid].map(uuid => ({ uuid, username: uuid, passwordHash: 'fixture' })) });
    await prisma.manga.createMany({ data: [mangaUuid, otherMangaUuid].map((uuid, index) => ({
      uuid, fullname: uuid, displayTitle: `${marker}-${index}`, originalTitle: marker, pages: ['1.jpg'],
    })) });
    await prisma.tagType.create({ data: { uuid: tagTypeUuid, name: marker } });
    await prisma.tag.createMany({ data: [tagUuid, otherTagUuid].map((uuid, index) => ({
      uuid, name: `${marker}-${index}`, tagTypeUuid,
    })) });
    await prisma.mangaTag.create({ data: { mangaUuid, tagUuid } });

    assert.equal((await fetch(`${base}/favorites`)).status, 401);
    const staleHeaders = { ...firstDevice, 'X-MangaDB-User': otherUserUuid };
    assert.equal((await submit(staleHeaders, [manga])).status, 403);
    assert.equal((await fetch(`${base}/mangas?favoriteOnly=true`, { headers: staleHeaders })).status, 403);
    assert.equal((await fetch(`${base}/tags?favoriteOnly=true`, { headers: staleHeaders })).status, 403);
    assert.equal((await post('/favorites', firstDevice, { operations: [] })).status, 400);
    const rejected = await submit(firstDevice, [manga, { ...tag, updatedAt: new Date(now + 90_000).toISOString() }]);
    assert.equal(rejected.status, 409);
    assert.ok(Number.isFinite(Date.parse((await rejected.json()).serverTime)));
    assert.deepEqual(await list(firstDevice), { mangaUuids: [], tagUuids: [] });

    const imported = await post('/favorites/import', firstDevice, { mangaUuids: [mangaUuid, missingUuid] });
    assert.equal(imported.status, 204);
    assert.deepEqual(await list(secondDevice), { mangaUuids: [mangaUuid], tagUuids: [] });
    const foldersPath = '/favorites/folders';
    const folders = async (headers: ReturnType<typeof headersFor>) =>
      (await fetch(base + foldersPath, { headers })).json();
    const [initial] = await folders(secondDevice);
    assert.equal(initial.name, 'Default');
    assert.deepEqual(initial.mangaUuids, [mangaUuid]);
    const response = await submit(firstDevice, [manga, tag, missing]);
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.deepEqual(result.items, [manga, tag]);
    assert.deepEqual(result.missing, [{ kind: 'tag', uuid: missingUuid }]);
    assert.deepEqual(await list(secondDevice), { mangaUuids: [mangaUuid], tagUuids: [tagUuid] });
    assert.equal((await submit(otherAccount, [otherManga, otherTag])).status, 200);
    assert.deepEqual(await list(otherAccount), { mangaUuids: [otherMangaUuid], tagUuids: [otherTagUuid] });

    const mangaList = `${base}/mangas?view=summary&search=${marker}&limit=1`;
    const mangaFiltered = await fetch(`${mangaList}&favoriteOnly=true&tagUuids=${tagUuid}`, { headers: secondDevice });
    assert.equal(mangaFiltered.headers.get('cache-control'), 'private, no-store');
    const mangaPage = await mangaFiltered.json();
    assert.equal(mangaPage.total, 1);
    assert.deepEqual(mangaPage.items.map(({ uuid }: { uuid: string }) => uuid), [mangaUuid]);
    const mangaUnfiltered = await fetch(`${mangaList}&favoriteOnly=false`, { headers: secondDevice });
    assert.equal((await mangaUnfiltered.json()).total, 2);
    const tagList = `${base}/tags?search=${marker}&tagTypeName=${marker}&favoriteOnly=true&limit=1`;
    const tagPage = await (await fetch(tagList, { headers: secondDevice })).json();
    assert.equal(tagPage.total, 1);
    assert.deepEqual(tagPage.items.map(({ uuid }: { uuid: string }) => uuid), [tagUuid]);
    assert.equal(tagPage.items[0].mangaCount, 1);
    assert.deepEqual((await (await fetch(`${tagList}&page=2`, { headers: secondDevice })).json()).items, []);

    const byCount = `${base}/tags?search=${marker}&sortBy=mangaCount&limit=1`;
    const mostUsed = await (await fetch(`${byCount}&sortOrder=desc`, { headers: secondDevice })).json();
    const leastUsed = await (await fetch(`${byCount}&sortOrder=asc`, { headers: secondDevice })).json();
    assert.equal(mostUsed.items[0].uuid, tagUuid);
    assert.equal(leastUsed.items[0].uuid, otherTagUuid);
    assert.equal(leastUsed.items[0].mangaCount, 0);

    const removed = { ...manga, favorite: false, updatedAt: new Date(now).toISOString(), operationId: randomUUID() };
    const low = { ...tag, operationId: '00000000-0000-4000-8000-000000000001' };
    const high = { ...tag, favorite: false, operationId: 'ffffffff-ffff-4fff-8fff-ffffffffffff' };
    const writes = await Promise.all([
      submit(firstDevice, [tag, low, removed, manga]),
      submit(secondDevice, [high, manga]),
    ]);
    assert.ok(writes.every(write => write.status === 200));
    const retry = await submit(secondDevice, [manga, low]);
    assert.deepEqual((await retry.json()).items, [removed, high]);
    assert.equal((await post('/favorites/import', secondDevice, { mangaUuids: [mangaUuid] })).status, 204);
    assert.deepEqual(await list(firstDevice), { mangaUuids: [], tagUuids: [] });
    assert.deepEqual(await list(otherAccount), { mangaUuids: [otherMangaUuid], tagUuids: [otherTagUuid] });
    assert.equal((await (await fetch(`${mangaList}&favoriteOnly=true`, { headers: secondDevice })).json()).total, 0);
    assert.equal((await (await fetch(tagList, { headers: secondDevice })).json()).total, 0);

    assert.deepEqual((await folders(firstDevice))[0].mangaUuids, []);
    assert.equal((await post(foldersPath, firstDevice, { name: 'Default' })).status, 409);
    assert.equal((await post(foldersPath, firstDevice, { name: 'A', createdAt: new Date() })).status, 400);
    const created = await post(foldersPath, firstDevice, { name: '  A  ' });
    assert.equal(created.status, 201);
    const folder = await created.json();
    assert.equal(folder.name, 'A');
    assert.ok(Number.isFinite(Date.parse(folder.createdAt)));
    const url = base + foldersPath + '/' + folder.uuid;
    const change = (headers: ReturnType<typeof headersFor>, name: string, fields = {}) =>
      fetch(url, { headers, method: 'PATCH', body: JSON.stringify({ name, ...fields }) });
    assert.equal((await change(secondDevice, 'B', { updatedAt: new Date() })).status, 400);
    assert.equal((await change(secondDevice, 'Default')).status, 409);
    const renamed = await (await change(secondDevice, 'B')).json();
    assert.equal(renamed.name, 'B');
    assert.equal(renamed.createdAt, folder.createdAt);
    assert.ok(Date.parse(renamed.updatedAt) > Date.parse(folder.updatedAt));
    assert.equal((await fetch(url, { headers: staleHeaders })).status, 403);
    assert.equal((await fetch(url, { headers: otherAccount })).status, 404);
    assert.equal((await change(otherAccount, 'C')).status, 404);
    assert.equal((await fetch(url, { headers: otherAccount, method: 'DELETE' })).status, 404);

    const selection = { ...operation('manga', mangaUuid), updatedAt: new Date(Date.now() + 1000).toISOString(),
      folderUuids: [initial.uuid, folder.uuid] };
    assert.equal((await submit(otherAccount, [selection])).status, 404);
    assert.deepEqual((await list(otherAccount)).mangaUuids, [otherMangaUuid]);
    const assigned = await submit(firstDevice, [selection]);
    assert.equal(assigned.status, 200);
    assert.deepEqual((await assigned.json()).items[0].folderUuids, [...selection.folderUuids].sort());
    assert.equal((await submit(secondDevice, [removed])).status, 200);
    assert.deepEqual((await list(secondDevice)).mangaUuids, [mangaUuid]);
    assert.deepEqual((await (await fetch(url, { headers: firstDevice })).json()).mangaUuids, [mangaUuid]);
    const query = mangaList + '&favoriteFolderUuid=' + folder.uuid;
    assert.equal((await fetch(query, { headers: staleHeaders })).status, 403);
    assert.equal((await (await fetch(query, { headers: otherAccount })).json()).total, 0);
    assert.equal((await (await fetch(query, { headers: secondDevice })).json()).total, 1);
    const removeFolder = (uuid: string) => fetch(base + foldersPath + '/' + uuid, {
      headers: secondDevice, method: 'DELETE',
    });
    assert.equal((await removeFolder(initial.uuid)).status, 204);
    assert.deepEqual((await list(firstDevice)).mangaUuids, [mangaUuid]);
    assert.equal((await removeFolder(folder.uuid)).status, 204);
    assert.deepEqual(await folders(firstDevice), []);
    assert.equal((await submit(firstDevice, [selection])).status, 200);
    await post('/favorites/import', secondDevice, { mangaUuids: [mangaUuid] });
    assert.deepEqual((await list(firstDevice)).mangaUuids, []);
    assert.equal((await fetch(base + '/mangas/' + mangaUuid, { headers: firstDevice })).status, 200);

    await prisma.manga.delete({ where: { uuid: otherMangaUuid } });
    await prisma.tag.delete({ where: { uuid: otherTagUuid } });
    assert.deepEqual(await list(otherAccount), { mangaUuids: [], tagUuids: [] });
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    await prisma.manga.deleteMany({ where: { uuid: { in: [mangaUuid, otherMangaUuid] } } });
    await prisma.tag.deleteMany({ where: { uuid: { in: [tagUuid, otherTagUuid] } } });
    await prisma.tagType.deleteMany({ where: { uuid: tagTypeUuid } });
    await prisma.user.deleteMany({ where: { uuid: { in: [userUuid, otherUserUuid] } } });
    await prisma.$disconnect();
  }
});

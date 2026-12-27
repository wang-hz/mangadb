import prisma from '@/config/database';
import { Prisma } from '@/generated/prisma/client';
import { applyFolderChanges, listFolders, lockFavorites, serializeFolder } from '@/service/favorite-folder.service';
import type { FavoriteOperation } from '@/type/favorites';

type FavoriteRecord = Omit<FavoriteOperation, 'kind' | 'updatedAt'> & { updatedAt: Date };

const favoriteTables = {
  manga: { target: Prisma.sql`manga`, relation: Prisma.sql`manga_favorite`, column: Prisma.sql`manga_uuid` },
  tag: { target: Prisma.sql`tag`, relation: Prisma.sql`tag_favorite`, column: Prisma.sql`tag_uuid` },
};

function latestByUuid(operations: FavoriteOperation[]) {
  const latest = new Map<string, FavoriteOperation>();
  for (const operation of operations) {
    const previous = latest.get(operation.uuid);
    if (!previous || operation.updatedAt > previous.updatedAt || (
      operation.updatedAt === previous.updatedAt && operation.operationId > previous.operationId
    )) {
      latest.set(operation.uuid, operation);
    }
  }
  return [...latest.values()];
}

async function mergeKind(
  tx: Prisma.TransactionClient,
  userUuid: string,
  kind: FavoriteOperation['kind'],
  operations: FavoriteOperation[],
) {
  if (operations.length === 0) return [];

  const { target, relation, column } = favoriteTables[kind];
  // Lock targets in UUID order so concurrent batches and deletions can finish safely.
  const accepted = await tx.$queryRaw<{ uuid: string }[]>`
    INSERT INTO ${relation} (user_uuid, ${column}, favorite, updated_at, operation_id)
    SELECT ${userUuid}, target.uuid, operation.favorite, operation."updatedAt", operation."operationId"
    FROM jsonb_to_recordset(${JSON.stringify(operations)}::jsonb)
      AS operation(uuid text, favorite boolean, "updatedAt" timestamptz, "operationId" text)
    JOIN ${target} AS target ON target.uuid = operation.uuid
    ORDER BY target.uuid
    FOR KEY SHARE OF target
    ON CONFLICT (user_uuid, ${column}) DO UPDATE SET
      favorite = EXCLUDED.favorite, updated_at = EXCLUDED.updated_at, operation_id = EXCLUDED.operation_id
    WHERE ${relation}.operation_id = '' OR
      (${relation}.updated_at, ${relation}.operation_id COLLATE "C")
      < (EXCLUDED.updated_at, EXCLUDED.operation_id COLLATE "C")
    RETURNING ${column} AS uuid
  `;

  if (kind === 'manga') {
    const applied = new Set(accepted.map(row => row.uuid));
    await applyFolderChanges(tx, userUuid, operations.filter(op => applied.has(op.uuid)));
  }

  const withFolders = operations.some(op => op.folderUuids !== undefined);
  const folders = withFolders ? Prisma.sql`, ARRAY(
    SELECT i.folder_uuid FROM favorite_folder_item i
    WHERE i.user_uuid = manga_favorite.user_uuid AND i.manga_uuid = manga_favorite.manga_uuid
    ORDER BY i.folder_uuid
  ) AS "folderUuids"` : Prisma.empty;
  const records = await tx.$queryRaw<FavoriteRecord[]>`
    SELECT ${column} AS uuid, favorite, updated_at AS "updatedAt", operation_id AS "operationId"${folders}
    FROM ${relation}
    WHERE user_uuid = ${userUuid} AND ${column} IN (${Prisma.join(operations.map(({ uuid }) => uuid))})
  `;
  return records.map(record => ({ ...record, kind, updatedAt: record.updatedAt.toISOString() }));
}

export const favoritesService = {
  async list(userUuid: string) {
    const favorite = { userUuid, favorite: true };
    const [folders, mangas, tags] = await prisma.$transaction([
      listFolders(userUuid),
      prisma.mangaFavorite.findMany({ where: favorite, select: { mangaUuid: true }, orderBy: { mangaUuid: 'asc' } }),
      prisma.tagFavorite.findMany({ where: favorite, select: { tagUuid: true }, orderBy: { tagUuid: 'asc' } }),
    ], { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
    return {
      folders: folders.map(serializeFolder),
      mangaUuids: mangas.map(({ mangaUuid }) => mangaUuid),
      tagUuids: tags.map(({ tagUuid }) => tagUuid),
      serverTime: new Date().toISOString(),
    };
  },

  async submit(userUuid: string, operations: FavoriteOperation[]) {
    const futureLimit = Date.now() + 60_000;
    if (operations.some(operation => Date.parse(operation.updatedAt) > futureLimit)) {
      throw new RangeError('Favorite operation is ahead of server time');
    }

    const mangaOperations = latestByUuid(operations.filter(({ kind }) => kind === 'manga'));
    const tagOperations = latestByUuid(operations.filter(({ kind }) => kind === 'tag'));
    const items = await prisma.$transaction(async tx => {
      if (mangaOperations.length) await lockFavorites(tx, userUuid);
      return [
        ...await mergeKind(tx, userUuid, 'manga', mangaOperations),
        ...await mergeKind(tx, userUuid, 'tag', tagOperations),
      ];
    });

    const found = new Set(items.map(({ kind, uuid }) => `${kind}:${uuid}`));
    const missing = [...mangaOperations, ...tagOperations]
      .filter(({ kind, uuid }) => !found.has(`${kind}:${uuid}`))
      .map(({ kind, uuid }) => ({ kind, uuid }));
    return { items, missing, serverTime: new Date().toISOString() };
  },

  async importMangas(userUuid: string, mangaUuids: string[]) {
    // An empty operation ID marks imported favorites so any explicit change takes precedence.
    await prisma.$transaction(async tx => {
      await lockFavorites(tx, userUuid);
      const imported = await tx.$queryRaw<{ uuid: string }[]>`
        INSERT INTO manga_favorite (user_uuid, manga_uuid, favorite, updated_at, operation_id)
        SELECT ${userUuid}, manga.uuid, true, TIMESTAMPTZ '0001-01-01 00:00:00+00', ''
        FROM manga WHERE uuid IN (${Prisma.join(mangaUuids)})
        ORDER BY uuid
        FOR KEY SHARE
        ON CONFLICT (user_uuid, manga_uuid) DO NOTHING
        RETURNING manga_uuid AS uuid
      `;
      await applyFolderChanges(tx, userUuid, imported.map(({ uuid }) => ({ uuid, favorite: true })));
    });
  },
};

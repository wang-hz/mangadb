import { randomUUID } from 'node:crypto';
import prisma from '@/config/database';
import { Prisma } from '@/generated/prisma/client';
import type { FavoriteOperation } from '@/type/favorites';

const fields = { uuid: true, name: true, createdAt: true, updatedAt: true };
const folderSelect = {
  ...fields,
  items: { select: { mangaUuid: true }, orderBy: { mangaUuid: 'asc' } },
} satisfies Prisma.FavoriteFolderSelect;

export class FolderNotFoundError extends Error {}

// Keep the aggregate favorite and its folder memberships consistent during concurrent sync and deletion.
export async function lockFavorites(tx: Prisma.TransactionClient, userUuid: string) {
  await tx.$queryRaw`SELECT uuid FROM "user" WHERE uuid = ${userUuid} FOR NO KEY UPDATE`;
}

export function listFolders(userUuid: string, uuid?: string) {
  return prisma.favoriteFolder.findMany({
    where: { userUuid, uuid }, select: folderSelect, orderBy: [{ createdAt: 'asc' }, { uuid: 'asc' }],
  });
}

export function serializeFolder({ items, ...folder }: Prisma.FavoriteFolderGetPayload<{ select: typeof folderSelect }>) {
  return { ...folder, mangaUuids: items.map(item => item.mangaUuid) };
}

export const favoriteFolderService = {
  async list(userUuid: string, uuid?: string) {
    return (await listFolders(userUuid, uuid)).map(serializeFolder);
  },

  create(userUuid: string, name: string) {
    return prisma.favoriteFolder.create({ data: { userUuid, name }, select: fields });
  },

  rename(userUuid: string, uuid: string, name: string) {
    return prisma.favoriteFolder.update({ where: { userUuid, uuid }, data: { name }, select: fields });
  },

  async delete(userUuid: string, uuid: string) {
    await prisma.$transaction(async tx => {
      await lockFavorites(tx, userUuid);
      // Keep a removal record so an offline replay or legacy import cannot restore the last favorite.
      await tx.$executeRaw`
        UPDATE manga_favorite AS f
        SET favorite = false, updated_at = GREATEST(f.updated_at + INTERVAL '1 millisecond', ${new Date()}), operation_id = ${randomUUID()}
        FROM favorite_folder_item AS i
        WHERE i.user_uuid = ${userUuid} AND i.folder_uuid = ${uuid}
          AND f.user_uuid = i.user_uuid AND f.manga_uuid = i.manga_uuid
          AND NOT EXISTS (
            SELECT 1 FROM favorite_folder_item AS other
            WHERE other.user_uuid = i.user_uuid AND other.manga_uuid = i.manga_uuid
              AND other.folder_uuid <> i.folder_uuid
          )
      `;
      await tx.favoriteFolder.delete({ where: { uuid, userUuid } });
    });
  },
};

type FolderChange = Pick<FavoriteOperation, 'uuid' | 'favorite' | 'folderUuids'>;

export async function applyFolderChanges(tx: Prisma.TransactionClient, userUuid: string, changes: FolderChange[]) {
  if (!changes.length) return;
  const requested = new Set(changes.flatMap(change => change.folderUuids ?? []));
  if (requested.size && await tx.favoriteFolder.count({
    where: { userUuid, uuid: { in: [...requested] } },
  }) !== requested.size) throw new FolderNotFoundError();

  const previous = await tx.favoriteFolderItem.findMany({
    where: { userUuid, mangaUuid: { in: changes.map(change => change.uuid) } },
    select: { mangaUuid: true, folderUuid: true },
  });
  const byManga = new Map<string, Set<string>>();
  for (const { mangaUuid, folderUuid } of previous) {
    const folders = byManga.get(mangaUuid) ?? new Set<string>();
    folders.add(folderUuid);
    byManga.set(mangaUuid, folders);
  }

  let defaultUuid: string | undefined;
  const added: Prisma.FavoriteFolderItemCreateManyInput[] = [];
  const removed: Prisma.FavoriteFolderItemWhereInput[] = [];
  const touched = new Set<string>();
  for (const { uuid: mangaUuid, favorite, folderUuids } of changes) {
    const current = byManga.get(mangaUuid) ?? new Set<string>();
    const next = new Set(folderUuids);
    if (favorite && !folderUuids) {
      // Old clients only know the aggregate flag. Preserve existing assignments.
      if (current.size) continue;
      defaultUuid ??= (await tx.favoriteFolder.upsert({
        where: { userUuid_name: { userUuid, name: 'Default' } },
        create: { userUuid, name: 'Default' }, update: {}, select: { uuid: true },
      })).uuid;
      next.add(defaultUuid);
    }
    for (const folderUuid of next) {
      if (current.has(folderUuid)) continue;
      added.push({ userUuid, mangaUuid, folderUuid });
      touched.add(folderUuid);
    }
    for (const folderUuid of current) {
      if (next.has(folderUuid)) continue;
      removed.push({ mangaUuid, folderUuid });
      touched.add(folderUuid);
    }
  }
  if (removed.length) await tx.favoriteFolderItem.deleteMany({ where: { userUuid, OR: removed } });
  if (added.length) await tx.favoriteFolderItem.createMany({ data: added });
  if (touched.size) await tx.favoriteFolder.updateMany({
    where: { userUuid, uuid: { in: [...touched] } }, data: { updatedAt: new Date() },
  });
}

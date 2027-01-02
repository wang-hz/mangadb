import prisma from '@/config/database';
import type { Prisma } from '@/generated/prisma/client';
import type { SortOrder, TagListQuery } from '@/type';

const tagSelect = {
  uuid: true,
  name: true,
  createAt: true,
  updateAt: true,
  tagType: {
    select: {
      uuid: true,
      name: true,
    },
  },
};

const tagTypeSelect = {
  uuid: true,
  name: true,
  createAt: true,
  updateAt: true,
}

function buildWhere(search?: string) {
  if (!search) {
    return {};
  }
  return { name: { contains: search, mode: 'insensitive' as const } };
}

function buildOrderBy(
  sortBy: TagListQuery['sortBy'],
  sortOrder: SortOrder,
): Prisma.TagOrderByWithRelationInput[] {
  return [
    sortBy === 'mangaCount' ? { mangaTags: { _count: sortOrder } } : { [sortBy]: sortOrder },
    { pid: sortOrder },
  ];
}

export class TagService {
  async getTagsByType(tagType: string, page: number, limit: number) {
    const where = { tagType: { name: tagType } };
    return prisma.$transaction([
      prisma.tag.findMany({
        include: { tagType: { select: { name: true } } },
        where,
        orderBy: [
          { updateAt: 'desc' },
          { pid: 'desc' },
        ],
        skip: page * limit,
        take: limit,
      }),
      prisma.tag.count({ where }),
    ]);
  }

  async getTagByUuid(uuid: string) {
    return prisma.tag.findUnique({ select: tagSelect, where: { uuid } });
  }

  async getTagsByPage(
    page: number,
    limit: number,
    sortBy: TagListQuery['sortBy'] = 'createAt',
    sortOrder: SortOrder = 'desc',
    search?: string,
    tagTypeName?: string,
    favoriteUserUuid?: string,
  ) {
    const where = {
      ...buildWhere(search),
      ...(tagTypeName ? { tagType: { name: tagTypeName } } : {}),
      ...(favoriteUserUuid ? { favorites: { some: { userUuid: favoriteUserUuid, favorite: true } } } : {}),
    };
    const orderBy = buildOrderBy(sortBy, sortOrder);
    const [tags, total] = await prisma.$transaction([
      prisma.tag.findMany({
        select: { ...tagSelect, _count: { select: { mangaTags: true } } },
        where,
        orderBy,
        skip: page * limit,
        take: limit,
      }),
      prisma.tag.count({ where }),
    ], favoriteUserUuid ? { isolationLevel: 'RepeatableRead' } : undefined);
    return [tags.map(({ _count, ...tag }) => ({ ...tag, mangaCount: _count.mangaTags })), total] as const;
  }

  async createTag(name: string, tagTypeUuid: string) {
    return prisma.tag.create({ data: { name, tagTypeUuid } });
  }

  async updateTag(uuid: string, name?: string, tagTypeUuid?: string) {
    return prisma.tag.update({
      select: tagSelect,
      where: { uuid },
      data: {
        ...(name !== undefined ? { name } : {}),
        ...(tagTypeUuid !== undefined ? { tagTypeUuid } : {}),
      },
    });
  }

  async deleteTag(uuid: string) {
    return prisma.tag.delete({ where: { uuid } });
  }

  async getTagTypesByPage(page: number, limit: number) {
    return prisma.$transaction([
      prisma.tagType.findMany({
        select: tagTypeSelect,
        orderBy: { pid: 'asc' },
        skip: page * limit,
        take: limit,
      }),
      prisma.tagType.count(),
    ]);
  }

  async getAllTagTypes() {
    return prisma.tagType.findMany({ select: tagTypeSelect });
  }

  async getTagTypeByName(name: string) {
    return prisma.tagType.findUnique({
      select: tagTypeSelect,
      where: { name },
    });
  }
}

export const tagService = new TagService();

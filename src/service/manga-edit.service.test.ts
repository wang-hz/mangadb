import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { it } from 'node:test';
import prisma from '@/config/database';
import { mangaService } from './manga.service';

it('saves metadata and tag changes together and preserves unrelated tags', {
  skip: process.env.MANGA_EDIT_INTEGRATION !== '1',
}, async () => {
  const uuid = randomUUID();
  const tagTypeUuid = randomUUID();
  const [removed, added, untouched] = [randomUUID(), randomUUID(), randomUUID()];
  try {
    await prisma.tagType.create({
      data: {
        uuid: tagTypeUuid, name: tagTypeUuid,
        tags: { create: [removed, added, untouched].map(id => ({ uuid: id, name: id })) },
      },
    });
    await prisma.manga.create({
      data: {
        uuid, fullname: uuid, displayTitle: 'Original', originalTitle: uuid, pages: [],
        mangaTags: { create: [{ tagUuid: removed }, { tagUuid: untouched }] },
      },
    });
    await assert.rejects(mangaService.updateManga(uuid, {
      displayTitle: 'Invalid', tagChanges: { add: [randomUUID()], remove: [removed] },
    }), { code: 'P2003' });
    const original = await mangaService.getMangaByUuid(uuid);
    assert.equal(original?.displayTitle, 'Original');
    assert.deepEqual(original.mangaTags.map(mt => mt.tag.uuid).sort(), [removed, untouched].sort());

    const saved = await mangaService.updateManga(uuid, {
      displayTitle: 'Saved', tagChanges: { add: [added], remove: [removed] },
    });
    assert.equal(saved.displayTitle, 'Saved');
    assert.deepEqual(saved.mangaTags.map(mt => mt.tag.uuid).sort(), [added, untouched].sort());
  } finally {
    await prisma.manga.deleteMany({ where: { uuid } });
    await prisma.tag.deleteMany({ where: { tagTypeUuid } });
    await prisma.tagType.deleteMany({ where: { uuid: tagTypeUuid } });
    await prisma.$disconnect();
  }
});

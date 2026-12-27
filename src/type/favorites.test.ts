import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { favoriteBatchSchema, favoriteImportSchema, folderNameSchema } from './favorites';

const uuid = 'e013541e-8f7b-49d8-a819-07ed867f04a7';
const operation = {
  kind: 'manga',
  uuid,
  favorite: false,
  updatedAt: '2026-11-01T00:00:00.000Z',
  operationId: '7F16EC5B-344A-49AD-9258-EF25E3B65599',
};

describe('favorite requests', () => {
  it('accepts both kinds and normalizes operation IDs', () => {
    const result = favoriteBatchSchema.parse({ operations: [operation, { ...operation, kind: 'tag' }] });
    assert.deepEqual(result.operations.map(({ kind }) => kind), ['manga', 'tag']);
    assert.equal(result.operations[0].operationId, operation.operationId.toLowerCase());
  });

  it('rejects invalid operations and bounds batches', () => {
    assert.equal(favoriteBatchSchema.safeParse({ operations: [] }).success, false);
    assert.equal(favoriteBatchSchema.safeParse({ operations: Array(101).fill(operation) }).success, false);
    for (const invalid of [
      { kind: 'collection' },
      { uuid: 'missing' },
      { favorite: 'false' },
      { updatedAt: '2026-11-01T00:00:00Z' },
      { updatedAt: '2026-11-01T08:00:00.000+08:00' },
      { updatedAt: '0000-01-01T00:00:00.000Z' },
      { userUuid: uuid },
    ]) {
      assert.equal(favoriteBatchSchema.safeParse({ operations: [{ ...operation, ...invalid }] }).success, false);
    }
  });

  it('only accepts a non-empty folder name and trims surrounding spaces', () => {
    assert.deepEqual(folderNameSchema.parse({ name: '  待读  ' }), { name: '待读' });
    for (const name of ['', '   ', 'a'.repeat(101)]) assert.equal(folderNameSchema.safeParse({ name }).success, false);
    for (const key of ['userUuid', 'createdAt', 'updatedAt', 'uuid']) {
      assert.equal(folderNameSchema.safeParse({ name: 'Test', [key]: uuid }).success, false);
    }
  });

  it('only accepts consistent manga folder selections', () => {
    const valid = (props: object) => favoriteBatchSchema.safeParse({ operations: [{ ...operation, ...props }] }).success;
    assert.ok(valid({ favorite: true, folderUuids: [uuid] }));
    assert.ok(valid({ folderUuids: [] }));
    assert.ok(!valid({ favorite: true, folderUuids: [] }));
    assert.ok(!valid({ folderUuids: [uuid] }));
    assert.ok(!valid({ favorite: true, folderUuids: ['invalid'] }));
    assert.ok(!valid({ kind: 'tag', folderUuids: [] }));
  });

  it('accepts up to 100 legacy manga UUIDs and rejects additional fields', () => {
    assert.equal(favoriteImportSchema.safeParse({ mangaUuids: Array(100).fill(uuid) }).success, true);
    assert.equal(favoriteImportSchema.safeParse({ mangaUuids: Array(101).fill(uuid) }).success, false);
    assert.equal(favoriteImportSchema.safeParse({ mangaUuids: [] }).success, false);
    assert.equal(favoriteImportSchema.safeParse({ mangaUuids: [uuid], userUuid: uuid }).success, false);
  });
});

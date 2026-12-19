import assert from 'node:assert/strict';
import { it } from 'node:test';
import { clampReaderPage, horizontalPageBounds, resolveReaderPosition, visibleReaderPage } from '../progress/reader';

it('restores saved positions while honoring explicit URL overrides and unread tombstones', () => {
  const saved = { pageIndex: 7, mode: 'scroll' as const };
  assert.deepEqual(resolveReaderPosition(new URLSearchParams(), saved, 10), { page: 7, mode: 'scroll' });
  assert.deepEqual(resolveReaderPosition(new URLSearchParams('page=1&mode=flip'), saved, 10), { page: 1, mode: 'flip' });
  assert.deepEqual(resolveReaderPosition(new URLSearchParams(), { ...saved, deleted: true }, 10), { page: 0, mode: 'flip' });
  assert.equal(resolveReaderPosition(new URLSearchParams(), undefined, 10, 'scroll').mode, 'scroll');
  assert.equal(resolveReaderPosition(new URLSearchParams(), { ...saved, mode: 'paged' }, 10, 'scroll').mode, 'flip');
  assert.equal(resolveReaderPosition(new URLSearchParams(), { ...saved, deleted: true }, 10, 'scroll').mode, 'scroll');
  assert.equal(clampReaderPage(99, 5), 4);
  assert.equal(clampReaderPage(NaN, 5), 0);
  assert.equal(clampReaderPage(0, 0), 0);
});

it('tracks the visible scrolling page under the toolbar rather than URL state', () => {
  const bounds = [{ top: -900, bottom: 100 }, { top: 100, bottom: 1100 }, { top: 1100, bottom: 2100 }];
  assert.equal(visibleReaderPage(bounds, 800), 1);
  assert.equal(visibleReaderPage([], 800), null);
});

it('tracks identical source pages in both horizontal directions, including gaps', () => {
  const leftToRight = [{ left: -392, right: 192 }, { left: 208, right: 808 }, { left: 824, right: 1424 }];
  const rightToLeft = [{ left: 608, right: 1192 }, { left: -8, right: 592 }, { left: -624, right: -24 }];
  const forward = leftToRight.map(rect => horizontalPageBounds(rect, 800, false));
  const reversed = rightToLeft.map(rect => horizontalPageBounds(rect, 800, true));
  assert.deepEqual(reversed, forward);
  assert.equal(visibleReaderPage(reversed, 800, 0), 1);
});

it('handles short pages at both ends without prematurely completing', () => {
  assert.equal(visibleReaderPage([{ top: 48, bottom: 108 }, { top: 108, bottom: 1200 }], 800), 0);
  assert.equal(visibleReaderPage([{ top: -100, bottom: 750 }, { top: 750, bottom: 810 }], 800), 0);
  assert.equal(visibleReaderPage([{ top: -110, bottom: 740 }, { top: 740, bottom: 800 }], 800), 1);
  assert.equal(visibleReaderPage([{ top: 0, bottom: 60 }, { top: 60, bottom: 700 }], 800, 0), 0);
  assert.equal(visibleReaderPage([{ top: -800, bottom: -1 }], 800), null);
});

it('limits measurements in long scroll readers to a binary search', () => {
  let reads = 0;
  const page = visibleReaderPage({
    length: 4096,
    measure(index) {
      reads += 1;
      const top = (index - 1023) * 600;
      return { top, bottom: top + 600 };
    },
  }, 800, 0);
  assert.equal(page, 1023);
  assert.ok(reads < 20);
});

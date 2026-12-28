import assert from 'node:assert/strict'
import { it } from 'node:test'
import {
  buildSpreads, DEFAULT_LAYOUT, isDoublePage, modePatch, normalizeLayout, pageForTurn,
  scrollImageSize, spreadIndexForPage,
} from './readerLayout'

it('pairs source pages without losing the first or last image', () => {
  assert.deepEqual(buildSpreads(7, true, true), [[0], [1, 2], [3, 4], [5, 6]])
  assert.deepEqual(buildSpreads(6, true, true), [[0], [1, 2], [3, 4], [5]])
  assert.deepEqual(buildSpreads(3, true, false), [[0, 1], [2]])
  for (const double of [false, true]) {
    for (const cover of [false, true]) {
      for (let count = 0; count <= 9; count++) {
        const groups = buildSpreads(count, double, cover)
        assert.deepEqual(groups.flat(), Array.from({ length: count }, (_, i) => i))
        groups.forEach((group, index) => {
          for (const page of group) assert.equal(spreadIndexForPage(page, double, cover), index)
          assert.equal(pageForTurn(group, count), index === groups.length - 1 ? count - 1 : group[0])
        })
      }
    }
  }
})

it('uses the viewport only for automatic pairing and clamps both scroll axes to the available space', () => {
  assert.equal(isDoublePage('auto', 1024, 768), true)
  assert.equal(isDoublePage('auto', 500, 500), false)
  assert.equal(isDoublePage('double', 320, 568), true)
  assert.equal(isDoublePage('single', 1024, 768), false)
  assert.deepEqual((['default', 'narrow', 'wide', 'full'] as const).map(size =>
    scrollImageSize(1280, 800, size)), [800, 640, 1000, 1280])
  assert.equal(scrollImageSize(360, 900, 'wide'), 360)
})

it('normalizes each preference independently and preserves the axis for the inactive mode', () => {
  assert.deepEqual(normalizeLayout(null), DEFAULT_LAYOUT)
  assert.deepEqual(normalizeLayout({ pagedAxis: 'bad', firstPageAlone: 0, scrollGap: -1 }), DEFAULT_LAYOUT)
  const value = { ...DEFAULT_LAYOUT, ...modePatch('scroll', 'horizontal'), ...modePatch('paged', 'vertical') }
  assert.deepEqual(normalizeLayout(value), {
    ...DEFAULT_LAYOUT, defaultMode: 'paged', scrollAxis: 'horizontal', pagedAxis: 'vertical',
  })
})

it('upgrades saved layouts and distinguishes disabled gestures and timers from invalid choices', () => {
  const prior = { pagedDirection: 'rtl', pagedLayout: 'auto', scrollGap: 16 }
  assert.deepEqual(normalizeLayout(prior), {
    ...DEFAULT_LAYOUT, ...prior, controlsAutoHideMs: 3000, doubleTapZoomScale: 2, keepAwake: false,
  })
  assert.deepEqual(normalizeLayout({
    controlsAutoHideMs: 0, doubleTapZoomScale: 4, keepAwake: 'yes',
  }), DEFAULT_LAYOUT)
  for (const controlsAutoHideMs of [3000, 5000, null]) {
    for (const doubleTapZoomScale of [2, 3, null]) {
      const choices = { ...prior, controlsAutoHideMs, doubleTapZoomScale, keepAwake: true }
      assert.deepEqual(normalizeLayout(choices), { ...DEFAULT_LAYOUT, ...choices })
    }
  }
})

import { strict as assert } from 'node:assert'
import { it } from 'node:test'
import {
  DEFAULT_LAYOUT, normalizeLayout, PAGE_ANIMATIONS, PAGE_ANIMATION_DURATIONS,
  settleDuration, shouldTurn, turnFrame,
} from './readerLayout'

it('upgrades old preferences and validates effects and speeds independently', () => {
  const previous = normalizeLayout({ pagedLayout: 'double', pagedDirection: 'rtl' })
  assert.deepEqual(previous, {
    ...DEFAULT_LAYOUT, pagedLayout: 'double', pagedDirection: 'rtl', pageAnimation: 'slide', pageAnimationDuration: 250,
  })
  assert.equal(normalizeLayout({ pageAnimation: 'spread', pageAnimationDuration: 400 }).pageAnimation, 'slide')
  assert.equal(normalizeLayout({ pageAnimation: 'none', pageAnimationDuration: '150' }).pageAnimationDuration, 250)
  for (const pageAnimation of PAGE_ANIMATIONS) {
    for (const pageAnimationDuration of PAGE_ANIMATION_DURATIONS) {
      const prefs = { ...previous, pageAnimation, pageAnimationDuration }
      assert.deepEqual(normalizeLayout(prefs), prefs)
    }
  }
})

it('commits a quarter screen or a short, fast flick in the direction of travel', () => {
  for (const sign of [-1, 1]) {
    assert.equal(shouldTurn(sign * 99, 0, 400), false)
    assert.equal(shouldTurn(sign * 100, 0, 400), true)
    assert.equal(shouldTurn(sign * 24, sign * 600, 400), true)
    assert.equal(shouldTurn(sign * 23, sign * 1200, 400), false)
    assert.equal(shouldTurn(sign * 45, sign * 599, 400), false)
    assert.equal(shouldTurn(sign * 45, -sign * 1200, 400), false)
  }
  assert.equal(shouldTurn(0, 0, 0), false)
  assert.equal(settleDuration(400, 0.25), 100)
  assert.equal(settleDuration(150, 1.1), 150)
  assert.equal(settleDuration(250, -0.1), 0)
})

it('mirrors slide, cover and reveal without moving the stationary layer', () => {
  for (const side of [-1, 1] as const) {
    for (const effect of ['slide', 'cover', 'reveal'] as const) {
      const a = turnFrame(effect, 0.25, side, false)
      const b = turnFrame(effect, 0.25, side, true)
      assert.equal(a.offset, effect === 'cover' ? 0 : -0.25 * side)
      assert.equal(b.offset, effect === 'reveal' ? 0 : 0.75 * side)
      assert.equal(a.layer > b.layer, effect === 'reveal')
      assert.equal(a.shadow > 0, effect === 'reveal')
      assert.equal(b.shadow > 0, effect === 'cover')
      assert.equal(a.opacity, 1)
      assert.equal(b.opacity, 1)
    }
  }
})

it('crossfades over an opaque base and keeps instant turns still until committed', () => {
  for (const p of [0, 0.5, 1]) {
    const incoming = turnFrame('fade', p, 1, true)
    const outgoing = turnFrame('fade', p, 1, false)
    assert.ok(incoming.layer > outgoing.layer)
    assert.equal(incoming.offset, 0)
    assert.equal(incoming.opacity, p)
    assert.equal(outgoing.opacity, 1)
    assert.equal(turnFrame('none', p, 1, true).opacity, p === 1 ? 1 : 0)
    assert.equal(turnFrame('none', p, 1, false).opacity, p === 1 ? 0 : 1)
  }
})

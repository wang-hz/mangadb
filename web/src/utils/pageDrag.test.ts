import assert from 'node:assert/strict'
import { it } from 'node:test'
import { pageDrag } from '../components/reader/pageDrag'

const sample = (clientX: number, clientY: number, timeStamp: number) => ({ clientX, clientY, timeStamp })
const origin = sample(200, 200, 0)

it('follows the primary axis, reverses only horizontal RTL and caps drag progress', () => {
  const horizontal = pageDrag(origin, false, false, 400)
  const rtl = pageDrag(origin, false, true, 400)
  const vertical = pageDrag(origin, true, true, 800)
  assert.deepEqual(horizontal(sample(100, 205, 200)), { tap: false, forward: true, progress: 0.25, accepted: true })
  assert.equal(rtl(sample(100, 205, 200)).forward, false)
  assert.deepEqual(vertical(sample(180, 0, 200)), { tap: false, forward: true, progress: 0.25, accepted: true })
  assert.deepEqual(vertical(sample(200, 1100, 400)), { tap: false, forward: false, progress: 1, accepted: true })
})

it('accepts short fast flicks but rejects a hold or reversal before release', () => {
  const flick = pageDrag(origin, false, false, 400)
  assert.equal(flick(sample(170, 200, 35)).accepted, true)
  assert.equal(flick(sample(170, 200, 245)).accepted, false)

  const reverse = pageDrag(origin, false, false, 400)
  reverse(sample(80, 200, 200))
  assert.equal(reverse(sample(170, 200, 245)).accepted, false)
})

it('never converts a cross-axis drag or cancelled drag into a tap', () => {
  const drag = pageDrag(origin, false, false, 400)
  assert.equal(drag(sample(201, 201, 6)).tap, true)
  assert.deepEqual(drag(sample(100, 20, 125)), { tap: false })
  assert.deepEqual(drag(sample(200, 200, 250)), { tap: false })
})

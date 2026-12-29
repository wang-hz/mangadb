import assert from 'node:assert/strict'
import { it } from 'node:test'
import { FIT, imageZoom, pageTap, pinchFocus } from './readerGestures'

it('reserves the center 36% for controls and reverses only page turns in RTL', () => {
  const positions = [0, 0.319, 0.32, 0.5, 0.68, 0.681, 1]
  assert.deepEqual(positions.map(position => pageTap(position, false)),
    ['previous', 'previous', 'controls', 'controls', 'controls', 'next', 'next'])
  assert.deepEqual(positions.map(position => pageTap(position, true)),
    ['next', 'next', 'controls', 'controls', 'controls', 'previous', 'previous'])
})

const frame = { left: 200, top: -50, width: 200, height: 300 }
const center = { x: 300, y: 100 }

it('zooms around the tap or moving pinch center in an offset page', () => {
  const a = pinchFocus({ x: 230, y: 80 }, { x: 270, y: 80 })
  const b = pinchFocus({ x: 220, y: 100 }, { x: 300, y: 100 })
  assert.deepEqual(imageZoom(FIT, 2, frame, a), { x: 50, y: 20, scale: 2 })
  assert.deepEqual(imageZoom(FIT, b.distance / a.distance, frame, a, b), { x: 60, y: 40, scale: 2 })
})

it('limits pinch and pan to the page frame and returns cleanly to fit', () => {
  const zoom = imageZoom(FIT, 10, frame, center)
  assert.deepEqual(zoom, { x: 0, y: 0, scale: 4 })
  const pan = imageZoom(zoom, 4, frame, center, { x: -500, y: 700 })
  assert.deepEqual(pan, { x: -300, y: 450, scale: 4 })
  assert.deepEqual(imageZoom(pan, 0.5, frame, center), FIT)
})

import { shouldTurn } from '../../utils/readerLayout'

type Sample = Pick<PointerEvent, 'clientX' | 'clientY' | 'timeStamp'>

// Sample recent movement so a fast release can turn a page, but a short
// flick followed by a hold cannot. Keep taps distinct from drags back to zero.
export function pageDrag(origin: Sample, vertical: boolean, rtl: boolean, extent: number) {
  let moved = false
  let anchor = { time: origin.timeStamp, distance: 0 }
  let last = anchor
  return (event: Sample) => {
    const dx = origin.clientX - event.clientX
    const dy = origin.clientY - event.clientY
    const distance = vertical ? dy : rtl ? -dx : dx
    const cross = vertical ? dx : dy
    moved ||= Math.hypot(dx, dy) >= 8

    const time = event.timeStamp
    if (time - anchor.time > 100) anchor = last
    const elapsed = time - anchor.time
    const velocity = elapsed > 0 && elapsed <= 100 ? 1000 * (distance - anchor.distance) / elapsed : 0
    last = { time, distance }

    const travel = Math.abs(distance)
    if (!moved) return { tap: true } as const
    if (travel <= Math.abs(cross) || !extent) return { tap: false } as const
    return {
      tap: false,
      forward: distance > 0,
      progress: Math.min(1, travel / extent),
      accepted: shouldTurn(distance, velocity, extent),
    } as const
  }
}

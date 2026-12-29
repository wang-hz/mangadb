export interface Point {
  x: number
  y: number
}

export interface Zoom extends Point {
  scale: number
}

export const FIT: Zoom = { x: 0, y: 0, scale: 1 }

export function pageTap(position: number, rtl: boolean) {
  if (position >= 0.32 && position <= 0.68) return 'controls'
  return (position < 0.32) === rtl ? 'next' : 'previous'
}

export function pinchFocus(a: Point, b: Point) {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.hypot(a.x - b.x, a.y - b.y) }
}

// Keep the same image point under the fingers, even as their midpoint moves.
// Use the untransformed frame so zoom never changes the strip's page bounds.
export function imageZoom(
  current: Zoom, scale: number, frame: Pick<DOMRect, 'width' | 'height' | 'left' | 'top'>,
  from: Point, to: Point = from,
): Zoom {
  scale = Math.min(4, Math.max(1, scale))
  if (scale === 1) return FIT
  const offset = (previous: number, origin: number, target: number, start: number, size: number) => {
    const center = start + size / 2
    const limit = size * (scale - 1) / 2
    const displacement = target - center - (origin - center - previous) * scale / current.scale
    return Math.min(limit, Math.max(-limit, displacement))
  }
  return {
    scale,
    x: offset(current.x, from.x, to.x, frame.left, frame.width),
    y: offset(current.y, from.y, to.y, frame.top, frame.height),
  }
}

import type { SyntheticEvent } from 'react'

const IMG_FALLBACK =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 2 3'%3E%3Crect fill='%23282828' width='2' height='3'/%3E%3C/svg%3E"

export function onImgError(event: SyntheticEvent<HTMLImageElement>) {
  if (event.currentTarget.src !== IMG_FALLBACK) event.currentTarget.src = IMG_FALLBACK
}

// Only the reading mode is synced. Axis, page grouping and sizing belong to the device.
export type ReaderMode = 'paged' | 'scroll'
export type ReadingAxis = 'horizontal' | 'vertical'
export type PagedDirection = 'ltr' | 'rtl'
export type PagedFit = 'contain' | 'cover'
export type ScrollGap = 0 | 8 | 16
export const PAGE_ANIMATIONS = ['none', 'slide', 'cover', 'reveal', 'fade'] as const
export const PAGE_ANIMATION_DURATIONS = [150, 250, 400] as const
export type PageAnimation = typeof PAGE_ANIMATIONS[number]
export type PageAnimationDuration = typeof PAGE_ANIMATION_DURATIONS[number]

export interface ReaderPreferences {
  defaultMode: ReaderMode
  pagedAxis: ReadingAxis
  pagedDirection: PagedDirection
  pagedLayout: 'single' | 'double' | 'auto'
  firstPageAlone: boolean
  pagedFit: PagedFit
  pageAnimation: PageAnimation
  pageAnimationDuration: PageAnimationDuration
  scrollAxis: ReadingAxis
  scrollDirection: PagedDirection
  scrollSize: 'default' | 'narrow' | 'wide' | 'full'
  scrollGap: ScrollGap
  controlsAutoHideMs: 3000 | 5000 | null
  doubleTapZoomScale: 2 | 3 | null
  keepAwake: boolean
}

export const DEFAULT_LAYOUT: ReaderPreferences = {
  defaultMode: 'paged',
  pagedAxis: 'horizontal',
  pagedDirection: 'ltr',
  pagedLayout: 'single',
  firstPageAlone: true,
  pagedFit: 'contain',
  pageAnimation: 'slide',
  pageAnimationDuration: 250,
  scrollAxis: 'vertical',
  scrollDirection: 'ltr',
  scrollSize: 'default',
  scrollGap: 0,
  controlsAutoHideMs: 3000,
  doubleTapZoomScale: 2,
  keepAwake: false,
}

export function normalizeLayout(value: unknown): ReaderPreferences {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { ...DEFAULT_LAYOUT }
  const stored = value as Partial<ReaderPreferences>
  return {
    defaultMode: stored.defaultMode === 'scroll' ? 'scroll' : 'paged',
    pagedAxis: stored.pagedAxis === 'vertical' ? 'vertical' : 'horizontal',
    pagedDirection: stored.pagedDirection === 'rtl' ? 'rtl' : 'ltr',
    pagedLayout: stored.pagedLayout === 'double' || stored.pagedLayout === 'auto' ? stored.pagedLayout : 'single',
    firstPageAlone: stored.firstPageAlone !== false,
    pagedFit: stored.pagedFit === 'cover' ? 'cover' : 'contain',
    pageAnimation: PAGE_ANIMATIONS.find(effect => effect === stored.pageAnimation) ?? DEFAULT_LAYOUT.pageAnimation,
    pageAnimationDuration: PAGE_ANIMATION_DURATIONS.find(ms => ms === stored.pageAnimationDuration)
      ?? DEFAULT_LAYOUT.pageAnimationDuration,
    scrollAxis: stored.scrollAxis === 'horizontal' ? 'horizontal' : 'vertical',
    scrollDirection: stored.scrollDirection === 'rtl' ? 'rtl' : 'ltr',
    scrollSize: stored.scrollSize === 'narrow' || stored.scrollSize === 'wide' || stored.scrollSize === 'full'
      ? stored.scrollSize : 'default',
    scrollGap: stored.scrollGap === 8 || stored.scrollGap === 16 ? stored.scrollGap : 0,
    controlsAutoHideMs: stored.controlsAutoHideMs === null || stored.controlsAutoHideMs === 5000
      ? stored.controlsAutoHideMs : DEFAULT_LAYOUT.controlsAutoHideMs,
    doubleTapZoomScale: stored.doubleTapZoomScale === null || stored.doubleTapZoomScale === 3
      ? stored.doubleTapZoomScale : DEFAULT_LAYOUT.doubleTapZoomScale,
    keepAwake: stored.keepAwake === true,
  }
}

export const READING_OPTIONS = [
  { id: 'horizontalPages', mode: 'paged', axis: 'horizontal' },
  { id: 'verticalPages', mode: 'paged', axis: 'vertical' },
  { id: 'verticalScroll', mode: 'scroll', axis: 'vertical' },
  { id: 'horizontalScroll', mode: 'scroll', axis: 'horizontal' },
] as const

export function modePatch(mode: ReaderMode, axis: ReadingAxis): Partial<ReaderPreferences> {
  return mode === 'paged' ? { defaultMode: mode, pagedAxis: axis } : { defaultMode: mode, scrollAxis: axis }
}

export function isDoublePage(layout: ReaderPreferences['pagedLayout'], width: number, height: number) {
  return layout === 'double' || (layout === 'auto' && width > height)
}

// Build logical groups before applying visual order. A saved index always identifies a source image.
export function buildSpreads(count: number, doublePage: boolean, firstPageAlone: boolean): number[][] {
  const spreads: number[][] = []
  for (let index = 0; index < count;) {
    const pair = doublePage && (index > 0 || !firstPageAlone) && index + 1 < count
    spreads.push(pair ? [index, index + 1] : [index])
    index += pair ? 2 : 1
  }
  return spreads
}

export function spreadIndexForPage(page: number, doublePage: boolean, firstPageAlone: boolean) {
  return doublePage ? Math.floor((page + Number(firstPageAlone)) / 2) : page
}

// Only call for explicit turns. Restores, reflows and exact jumps keep their original index.
export function pageForTurn(spread: readonly number[], pageCount: number) {
  const last = spread[spread.length - 1]
  return last === pageCount - 1 ? last : spread[0] ?? 0
}

export function scrollImageSize(available: number, defaultLimit: number, preset: ReaderPreferences['scrollSize']) {
  if (preset === 'full') return available
  const factor = preset === 'narrow' ? 0.8 : preset === 'wide' ? 1.25 : 1
  return Math.min(available, defaultLimit * factor)
}

// Distance and velocity are signed along the same axis, in pixels and pixels/s.
export function shouldTurn(distance: number, velocity: number, extent: number) {
  const travel = Math.abs(distance)
  return extent > 0 && (travel >= extent * 0.25 ||
    (travel >= 24 && Math.sign(distance) * velocity >= 600))
}

export function settleDuration(duration: number, remaining: number) {
  return Math.round(duration * Math.min(1, Math.max(0, remaining)))
}

// One unit of offset is one whole spread. Positive entrySide means the
// destination enters from the right or bottom, independent of reading order.
export function turnFrame(effect: PageAnimation, progress: number, entrySide: 1 | -1, incoming: boolean) {
  const p = Math.min(1, Math.max(0, progress))
  const onTop = effect === 'reveal' ? !incoming : incoming
  const edge = onTop && (effect === 'cover' || effect === 'reveal')
  const moves = edge || effect === 'slide'
  // Fade an opaque destination over an opaque base to avoid a dark midpoint.
  let opacity = 1
  if (effect === 'fade' && incoming) opacity = p
  if (effect === 'none') opacity = (p === 1) === incoming ? 1 : 0
  return {
    offset: moves ? entrySide * (Number(incoming) - p) : 0,
    opacity,
    layer: onTop ? 2 : 1,
    shadow: edge ? 0.38 : 0,
  }
}

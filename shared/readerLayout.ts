// Only the reading mode is synced. Axis, page grouping and sizing belong to the device.
export type ReaderMode = 'paged' | 'scroll'
export type ReadingAxis = 'horizontal' | 'vertical'
export type PagedDirection = 'ltr' | 'rtl'
export type PagedFit = 'contain' | 'cover'
export type ScrollGap = 0 | 8 | 16

export interface ReaderPreferences {
  defaultMode: ReaderMode
  pagedAxis: ReadingAxis
  pagedDirection: PagedDirection
  pagedLayout: 'single' | 'double' | 'auto'
  firstPageAlone: boolean
  pagedFit: PagedFit
  scrollAxis: ReadingAxis
  scrollDirection: PagedDirection
  scrollSize: 'default' | 'narrow' | 'wide' | 'full'
  scrollGap: ScrollGap
}

export const DEFAULT_LAYOUT: ReaderPreferences = {
  defaultMode: 'paged',
  pagedAxis: 'horizontal',
  pagedDirection: 'ltr',
  pagedLayout: 'single',
  firstPageAlone: true,
  pagedFit: 'contain',
  scrollAxis: 'vertical',
  scrollDirection: 'ltr',
  scrollSize: 'default',
  scrollGap: 0,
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
    scrollAxis: stored.scrollAxis === 'horizontal' ? 'horizontal' : 'vertical',
    scrollDirection: stored.scrollDirection === 'rtl' ? 'rtl' : 'ltr',
    scrollSize: stored.scrollSize === 'narrow' || stored.scrollSize === 'wide' || stored.scrollSize === 'full'
      ? stored.scrollSize : 'default',
    scrollGap: stored.scrollGap === 8 || stored.scrollGap === 16 ? stored.scrollGap : 0,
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

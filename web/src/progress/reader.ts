export function clampReaderPage(page: number, count: number): number {
  return Math.max(0, Math.min(Number.isFinite(page) ? Math.trunc(page) : 0, count - 1))
}

export function resolveReaderPosition(
  params: URLSearchParams,
  saved: { pageIndex: number; mode: 'paged' | 'scroll'; deleted?: boolean } | undefined,
  count: number,
  defaultMode: 'paged' | 'scroll' = 'paged',
) {
  const history = saved?.deleted ? undefined : saved
  const mode = params.get('mode') ?? history?.mode ?? defaultMode
  return {
    page: clampReaderPage(params.has('page') ? Number(params.get('page')) : history?.pageIndex ?? 0, count),
    mode: mode === 'scroll' ? 'scroll' as const : 'flip' as const,
  }
}

type PageBounds = { top: number; bottom: number }

type HorizontalBounds = { left: number; right: number }

// Measure from the scroller's leading edge without reversing source indices.
export function horizontalPageBounds(rect: HorizontalBounds, viewport: HorizontalBounds, rtl: boolean): PageBounds {
  return rtl
    ? { top: viewport.right - rect.right, bottom: viewport.right - rect.left }
    : { top: rect.left - viewport.left, bottom: rect.right - viewport.left }
}

export function visibleReaderPage(
  bounds: readonly PageBounds[] | { length: number; measure: (index: number) => PageBounds },
  extent: number,
  toolbar = 48,
): number | null {
  if (!bounds.length || extent <= toolbar) return null
  const measure = 'measure' in bounds ? bounds.measure : (index: number) => bounds[index]
  const last = bounds.length - 1
  const firstPage = measure(0)
  const lastPage = measure(last)
  if (firstPage.top >= extent || lastPage.bottom <= toolbar) return null
  if (firstPage.top >= toolbar - 1) return 0
  // A short last image may never cross the reading line before scrolling stops.
  if (lastPage.bottom <= extent + 1) return last

  const line = toolbar + (extent - toolbar) * 0.25
  // Avoid forcing a layout read on every image for each scroll frame.
  let low = 0
  let high = last
  while (low < high) {
    const middle = Math.floor((low + high) / 2)
    if (measure(middle).bottom > line) high = middle
    else low = middle + 1
  }
  return measure(low).top < extent ? low : null
}

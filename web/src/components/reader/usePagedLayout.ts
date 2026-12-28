import { useMemo, useSyncExternalStore } from 'react'
import {
  buildSpreads, isDoublePage, pageForTurn, spreadIndexForPage, type ReaderPreferences,
} from '../../utils/readerLayout'

function subscribeToResize(onResize: () => void) {
  window.addEventListener('resize', onResize)
  return () => window.removeEventListener('resize', onResize)
}

// Use the same spread and turn targets for the images, page counter and controls.
export function usePagedLayout(pageIndex: number, pageCount: number, preferences: ReaderPreferences) {
  const { pagedAxis, pagedLayout, firstPageAlone, pagedDirection } = preferences
  const vertical = pagedAxis === 'vertical'
  const rtl = !vertical && pagedDirection === 'rtl'
  const doublePage = useSyncExternalStore(subscribeToResize,
    () => isDoublePage(pagedLayout, window.innerWidth, window.innerHeight))
  const spreads = useMemo(() => buildSpreads(pageCount, doublePage, firstPageAlone),
    [pageCount, doublePage, firstPageAlone])
  const index = spreadIndexForPage(pageIndex, doublePage, firstPageAlone)
  const previous = spreads[index - 1]?.[0]
  const next = spreads[index + 1] ? pageForTurn(spreads[index + 1], pageCount)
    : pageIndex < pageCount - 1 ? pageCount - 1 : undefined
  return { index, spreads, previous, next, vertical, rtl }
}

export type PagedLayout = ReturnType<typeof usePagedLayout>

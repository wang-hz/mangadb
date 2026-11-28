import { message } from 'antd'
import { type DependencyList, useEffect, useState } from 'react'
import type { PageResult } from '../types'

interface PageDataOptions {
  dataScope?: unknown
  onLoaded?: (total: number) => void
}

export function usePagedData<T>(
  fetcher: () => Promise<PageResult<T>>,
  deps: DependencyList,
  errorMsg: string,
  { dataScope, onLoaded }: PageDataOptions = {},
) {
  const [data, setData] = useState<{ result: PageResult<T>; scope: unknown }>()
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    let stale = false
    setLoading(true)
    fetcher()
      .then(res => {
        if (stale) return
        setData({ result: res, scope: dataScope })
        onLoaded?.(res.total)
      })
      .catch(() => { if (!stale) message.error(errorMsg) })
      .finally(() => { if (!stale) setLoading(false) })
    return () => { stale = true }
    // Callers control re-fetch via deps, which also tracks dataScope and inputs to onLoaded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  // A failed request must not display a result from a different favorites selection.
  const result = data?.scope === dataScope ? data?.result : undefined
  return { items: result?.items ?? [], total: result?.total ?? 0, loading }
}

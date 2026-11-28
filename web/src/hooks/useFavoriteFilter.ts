import type { SetURLSearchParams } from 'react-router-dom'
import type { FavoriteKind } from '../api/favorites'
import { useFavorites } from '../favorites/FavoritesProvider'

export function useFavoriteFilter(
  kind: FavoriteKind,
  page: number,
  pageSize: number,
  searchParams: URLSearchParams,
  setSearchParams: SetURLSearchParams,
) {
  const { entries, userUuid } = useFavorites()
  const favoriteOnly = searchParams.get('favoriteOnly') === 'true'
  const favoriteScope = favoriteOnly ? entries?.[kind] ?? null : undefined

  const toggleFavoriteOnly = () => {
    setSearchParams(previous => {
      const next = new URLSearchParams(previous)
      if (favoriteOnly) next.delete('favoriteOnly')
      else next.set('favoriteOnly', 'true')
      next.set('page', '1')
      return next
    }, { replace: true })
  }

  const clampFavoritePage = (total: number) => {
    if (!favoriteOnly) return
    const lastPage = Math.max(1, Math.ceil(total / pageSize))
    if (page <= lastPage) return
    setSearchParams(previous => {
      const next = new URLSearchParams(previous)
      next.set('page', String(lastPage))
      return next
    }, { replace: true })
  }

  return { favoriteOnly, favoriteScope, toggleFavoriteOnly, clampFavoritePage, userUuid }
}

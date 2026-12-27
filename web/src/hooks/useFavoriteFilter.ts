import { useEffect } from 'react'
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
  const { entries, userUuid, folders } = useFavorites()
  const folderId = kind === 'manga' ? searchParams.get('favoriteFolderUuid') : null
  const folder = folderId ? folders.find(item => item.uuid === folderId) : undefined
  const favoriteOnly = Boolean(folderId) || searchParams.get('favoriteOnly') === 'true'
  const favoriteScope = favoriteOnly ? folder ?? entries?.[kind] ?? null : undefined

  useEffect(() => {
    if (folderId && entries && !folder) filterByFolder()
  }, [folderId, entries, folder])

  function filterByFolder(uuid?: string) {
    setSearchParams(previous => {
      const next = new URLSearchParams(previous)
      if (uuid) next.set('favoriteFolderUuid', uuid)
      else next.delete('favoriteFolderUuid')
      next.set('favoriteOnly', 'true')
      next.set('page', '1')
      return next
    }, { replace: true })
  }

  const toggleFavoriteOnly = () => {
    setSearchParams(previous => {
      const next = new URLSearchParams(previous)
      next.delete('favoriteFolderUuid')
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

  return { folder, filterByFolder, favoriteOnly, favoriteScope, toggleFavoriteOnly, clampFavoritePage, userUuid }
}

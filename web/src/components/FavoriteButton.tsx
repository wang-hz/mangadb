import { StarFilled, StarOutlined } from '@ant-design/icons'
import { Button, message } from 'antd'
import { useState, type CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import type { FavoriteKind } from '../api/favorites'
import { useFavorites } from '../favorites/FavoritesProvider'
import FavoriteFolderDialog from './FavoriteFolderDialog'

interface Props {
  kind: FavoriteKind
  uuid: string
  showLabel?: boolean
  block?: boolean
  style?: CSSProperties
}

export default function FavoriteButton({ kind, uuid, showLabel, block, style }: Props) {
  const { t } = useTranslation()
  const { entries, pending, loadError, refresh, setFavorite } = useFavorites()
  const [choosing, setChoosing] = useState(false)
  const favorite = entries?.[kind].has(uuid) ?? false
  const canRetry = !entries && loadError
  const label = t(canRetry ? 'favorite.loadError' : favorite ? (kind === 'manga' ? 'folder.edit' : 'favorite.remove') : 'favorite.add')

  const button = (
    <Button
      aria-label={label}
      aria-pressed={favorite}
      title={label}
      disabled={!entries && !canRetry}
      loading={pending.has(`${kind}:${uuid}`)}
      icon={favorite ? <StarFilled style={{ color: '#d48806' }} /> : <StarOutlined />}
      block={block}
      style={style}
      onClick={event => {
        event.stopPropagation()
        if (canRetry) void refresh()
        else if (kind === 'manga') setChoosing(true)
        else void setFavorite(kind, uuid, !favorite).catch(() => message.error(t('favorite.saveError')))
      }}
    >
      {showLabel ? (canRetry ? t('common.retry') : label) : undefined}
    </Button>
  )
  return (
    <>
      {button}
      {choosing && (
        <span onClick={event => event.stopPropagation()}>
          <FavoriteFolderDialog mangaUuid={uuid} onClose={() => setChoosing(false)} />
        </span>
      )}
    </>
  )
}

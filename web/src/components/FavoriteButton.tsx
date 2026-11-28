import { StarFilled, StarOutlined } from '@ant-design/icons'
import { Button, message } from 'antd'
import type { CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import type { FavoriteKind } from '../api/favorites'
import { useFavorites } from '../favorites/FavoritesProvider'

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
  const favorite = entries?.[kind].has(uuid) ?? false
  const canRetry = !entries && loadError
  const label = t(canRetry ? 'favorite.loadError' : favorite ? 'favorite.remove' : 'favorite.add')

  return (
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
        else void setFavorite(kind, uuid, !favorite).catch(() => message.error(t('favorite.saveError')))
      }}
    >
      {showLabel ? (canRetry ? t('common.retry') : label) : undefined}
    </Button>
  )
}

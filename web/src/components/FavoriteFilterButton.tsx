import { StarFilled, StarOutlined } from '@ant-design/icons'
import { Button } from 'antd'
import { useTranslation } from 'react-i18next'

export default function FavoriteFilterButton({ active, onToggle }: { active: boolean; onToggle: () => void }) {
  const { t } = useTranslation()
  const label = t('favorite.only')
  return (
    <Button
      aria-label={label}
      aria-pressed={active}
      type={active ? 'primary' : 'default'}
      icon={active ? <StarFilled /> : <StarOutlined />}
      onClick={onToggle}
    >
      {label}
    </Button>
  )
}

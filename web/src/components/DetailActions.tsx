import { ArrowLeftOutlined, EditOutlined } from '@ant-design/icons'
import { Button, Space } from 'antd'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'

interface Props {
  backTo: string
  canEdit: boolean
  editing: boolean
  saving: boolean
  deleting?: boolean
  onEdit: () => void
  onCancel: () => void
  onSave: () => void
  children?: React.ReactNode
}

export default function DetailActions({
  backTo, canEdit, editing, saving, deleting, onEdit, onCancel, onSave, children,
}: Props) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  return (
    <div className="detail-actions">
      <Space>
        <Button icon={<ArrowLeftOutlined />} disabled={saving || deleting} onClick={() => navigate(backTo, { replace: true })}>
          {t('common.back')}
        </Button>
        {children}
      </Space>
      {canEdit && (editing ? (
        <Space>
          <Button disabled={saving || deleting} onClick={onCancel}>{t('common.cancel')}</Button>
          <Button type="primary" loading={saving} disabled={deleting} onClick={onSave}>{t('common.save')}</Button>
        </Space>
      ) : (
        <Button type="primary" icon={<EditOutlined />} onClick={onEdit}>{t('common.edit')}</Button>
      ))}
    </div>
  )
}

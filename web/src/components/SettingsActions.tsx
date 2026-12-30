import { ArrowLeftOutlined } from '@ant-design/icons'
import { Button } from 'antd'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router-dom'

export function useSettingsBack() {
  const navigate = useNavigate()
  const { state } = useLocation()
  return () => {
    if (state?.fromSettings) navigate(-1)
    else navigate('/settings', { replace: true })
  }
}

export default function SettingsActions({ children }: { children?: ReactNode }) {
  const { t } = useTranslation()
  const back = useSettingsBack()
  return (
    <div className="detail-actions settings-actions">
      <Button icon={<ArrowLeftOutlined />} onClick={back}>{t('common.back')}</Button>
      {children}
    </div>
  )
}

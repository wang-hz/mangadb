import { GlobalOutlined, UserOutlined } from '@ant-design/icons'
import { Menu, Space, Typography, type MenuProps } from 'antd'
import { useTranslation } from 'react-i18next'
import { useOutletContext } from 'react-router-dom'
import LanguageSelect from '../components/LanguageSelect'
import { getUsername } from '../utils/token'

export default function SettingsPage() {
  const { t } = useTranslation()
  const items = useOutletContext<MenuProps['items']>()

  return (
    <div className="settings-page">
      <div className="settings-row">
        <Typography.Title level={3} style={{ margin: 0 }}>{t('nav.settings')}</Typography.Title>
        <Typography.Text type="secondary" ellipsis><UserOutlined /> {getUsername()}</Typography.Text>
      </div>
      <div className="settings-panel">
        <div className="settings-row">
          <Space size={10}><GlobalOutlined />{t('user.language')}</Space>
          <LanguageSelect />
        </div>
        <Menu items={items} selectable={false} />
      </div>
    </div>
  )
}

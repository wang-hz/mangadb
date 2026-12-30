import {
  AuditOutlined, GlobalOutlined, ImportOutlined, InfoCircleOutlined, KeyOutlined, LogoutOutlined,
  ReadOutlined, RightOutlined, UserOutlined, WifiOutlined,
} from '@ant-design/icons'
import { Button, Radio, Space, Typography } from 'antd'
import { useTranslation } from 'react-i18next'
import { Link, Outlet, useNavigate } from 'react-router-dom'
import { logout } from '../api/auth'
import ChangePasswordForm from '../components/ChangePasswordForm'
import { ReaderSettingsFields } from '../components/reader/ReaderSettings'
import SettingsActions, { useSettingsBack } from '../components/SettingsActions'
import { useReaderPreferences } from '../hooks/useReaderPreferences'
import { clearSession, getRole, getUsername, getUuid } from '../utils/token'

const languages = [
  { value: 'zh', label: '简体中文' },
  { value: 'zh-TW', label: '繁體中文' },
  { value: 'ja', label: '日本語' },
  { value: 'en', label: 'English' },
]

export default function SettingsPage() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const language = languages.find(item => item.value === i18n.resolvedLanguage)
  const groups = [
    [
      { to: '/settings/language', icon: <GlobalOutlined />, label: t('user.language') },
      { to: '/settings/reader', icon: <ReadOutlined />, label: t('reader.settings') },
      { to: '/settings/password', icon: <KeyOutlined />, label: t('user.changePassword') },
    ],
    ...(getRole() === 'admin' ? [[
      { to: '/admin/users', icon: <UserOutlined />, label: t('user.userManagement') },
      { to: '/admin/login-logs', icon: <AuditOutlined />, label: t('user.loginLogs') },
      { to: '/admin/import', icon: <ImportOutlined />, label: t('user.import') },
    ]] : []),
    [
      { to: '/settings/opds', icon: <WifiOutlined />, label: t('opds.title') },
      { to: '/settings/about', icon: <InfoCircleOutlined />, label: t('about.title') },
    ],
  ]

  async function handleLogout() {
    await logout()
    clearSession()
    navigate('/login', { replace: true })
  }

  return (
    <div className="settings-page">
      <Typography.Text type="secondary" ellipsis><UserOutlined /> {getUsername()}</Typography.Text>
      {groups.map(group => (
        <div className="settings-panel" key={group[0].to}>
          {group.map(({ to, icon, label }) => (
            <Link className="settings-row" key={to} to={to} state={{ fromSettings: true }}>
              <Space size={10}>{icon}{label}</Space>
              <Space>
                {to === '/settings/language' && language?.label}
                <RightOutlined />
              </Space>
            </Link>
          ))}
        </div>
      ))}
      <Button danger block size="large" icon={<LogoutOutlined />} onClick={handleLogout}>{t('user.logout')}</Button>
    </div>
  )
}

export function SettingsDetailLayout() {
  return (
    <div className="settings-page">
      <SettingsActions />
      <div className="settings-panel settings-content">
        <Outlet />
      </div>
    </div>
  )
}

export function LanguagePage() {
  const { i18n, t } = useTranslation()
  return (
    <Radio.Group
      className="language-options" aria-label={t('user.language')}
      value={i18n.resolvedLanguage} onChange={event => i18n.changeLanguage(event.target.value)}
      options={languages}
    />
  )
}

export function ReaderSettingsPage() {
  const { preferences, update } = useReaderPreferences()
  return (
    <div className="reader-preferences">
      <ReaderSettingsFields open mode={preferences.defaultMode} preferences={preferences} onChange={update} />
    </div>
  )
}

export function PasswordPage() {
  const back = useSettingsBack()
  return <ChangePasswordForm targetUuid={getUuid()!} isSelf onClose={back} />
}

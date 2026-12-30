import { AuditOutlined, BookOutlined, DownOutlined, HistoryOutlined, ImportOutlined, InfoCircleOutlined, KeyOutlined, LogoutOutlined, ReadOutlined, SettingOutlined, TagOutlined, UserOutlined, WifiOutlined } from '@ant-design/icons'
import type { MenuProps } from 'antd'
import { Dropdown, Layout, Menu } from 'antd'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useCompactLayout } from '../hooks/useCompactLayout'
import LanguageSelect from './LanguageSelect'
import ChangePasswordModal from './ChangePasswordModal'
import AboutModal from './AboutModal'
import OpdsInfoModal from './OpdsInfoModal'
import { ReaderSettings } from './reader/ReaderSettings'
import { useReaderPreferences } from '../hooks/useReaderPreferences'
import { logout } from '../api/auth'
import { FavoritesProvider } from '../favorites/FavoritesProvider'
import { clearSession, getRole, getUsername, getUuid } from '../utils/token'

const { Header, Content } = Layout

export default function AppLayout() {
  const navigate = useNavigate()
  const location = useLocation()
  const { t } = useTranslation()
  const isAdmin = getRole() === 'admin'
  const username = getUsername()
  const uuid = getUuid()
  const [changePwOpen, setChangePwOpen] = useState(false)
  const [opdsOpen, setOpdsOpen] = useState(false)
  const [aboutOpen, setAboutOpen] = useState(false)
  const [readerSettingsOpen, setReaderSettingsOpen] = useState(false)
  const { preferences, update } = useReaderPreferences()

  const selectedKey = location.pathname.startsWith('/recent') ? 'recent'
    : location.pathname.startsWith('/mangas') ? 'mangas'
    : location.pathname.startsWith('/tags') ? 'tags'
    : 'settings'

  async function handleLogout() {
    await logout()
    clearSession()
    navigate('/login', { replace: true })
  }

  const compact = useCompactLayout()

  const navItems = [
    { key: 'mangas', icon: <BookOutlined />, label: t('nav.manga'), onClick: () => navigate('/mangas') },
    { key: 'tags', icon: <TagOutlined />, label: t('nav.tags'), onClick: () => navigate('/tags') },
    { key: 'recent', icon: <HistoryOutlined />, label: t(compact ? 'nav.history' : 'progress.history'), onClick: () => navigate('/recent') },
  ]

  if (compact) {
    navItems.push({ key: 'settings', icon: <SettingOutlined />, label: t('nav.settings'), onClick: () => navigate('/settings') })
  }

  const userMenuItems: MenuProps['items'] = [
    { key: 'reader', icon: <ReadOutlined />, label: t('reader.settings'), onClick: () => setReaderSettingsOpen(true) },
    { key: 'change-password', icon: <KeyOutlined />, label: t('user.changePassword'), onClick: () => setChangePwOpen(true) },
    ...(isAdmin ? [
      { type: 'divider' as const },
      { key: 'admin-users', icon: <UserOutlined />, label: t('user.userManagement'), onClick: () => navigate('/admin/users') },
      { key: 'admin-login-logs', icon: <AuditOutlined />, label: t('user.loginLogs'), onClick: () => navigate('/admin/login-logs') },
      { key: 'admin-import', icon: <ImportOutlined />, label: t('user.import'), onClick: () => navigate('/admin/import') },
    ] : []),
    { type: 'divider' as const },
    { key: 'opds', icon: <WifiOutlined />, label: t('opds.title'), onClick: () => setOpdsOpen(true) },
    { key: 'about', icon: <InfoCircleOutlined />, label: t('about.title'), onClick: () => setAboutOpen(true) },
    { type: 'divider' as const },
    { key: 'logout', icon: <LogoutOutlined />, label: t('user.logout'), danger: true, onClick: handleLogout },
  ]

  return (
    <Layout className={compact ? 'app-layout mobile' : 'app-layout'}>
      {!compact && (
        <Header>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, whiteSpace: 'nowrap' }}>
            <img src="/favicon.svg" alt="" style={{ width: 30, height: 30, flexShrink: 0 }} />
            <div style={{ color: 'white', fontWeight: 700, fontSize: 17 }}>MangaDB</div>
          </div>
          <Menu
            theme="dark"
            mode="horizontal"
            selectedKeys={[selectedKey]}
            style={{ flex: 1, minWidth: 0, borderBottom: 'none' }}
            items={navItems}
          />
          <LanguageSelect inHeader />
          <Dropdown menu={{ items: userMenuItems }} placement="bottomRight">
            <span style={{ color: 'rgba(255,255,255,0.85)', cursor: 'pointer', whiteSpace: 'nowrap' }}>
              <UserOutlined style={{ marginRight: 6 }} />
              {username}
              <DownOutlined style={{ marginLeft: 6, fontSize: 11 }} />
            </span>
          </Dropdown>
        </Header>
      )}
      <Content>
        {uuid && <FavoritesProvider key={uuid} userUuid={uuid}><Outlet context={userMenuItems} /></FavoritesProvider>}
      </Content>

      {compact && (
        <nav className="app-bottom-nav">
          {navItems.map(item => (
            <button
              type="button"
              key={item.key}
              onClick={item.onClick}
              aria-current={selectedKey === item.key ? 'page' : undefined}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
      )}

      <OpdsInfoModal open={opdsOpen} onClose={() => setOpdsOpen(false)} />
      <ReaderSettings
        open={readerSettingsOpen} onClose={() => setReaderSettingsOpen(false)}
        mode={preferences.defaultMode} preferences={preferences} onChange={update}
      />
      <AboutModal open={aboutOpen} onClose={() => setAboutOpen(false)} />

      {uuid && (
        <ChangePasswordModal
          open={changePwOpen}
          onClose={() => setChangePwOpen(false)}
          targetUuid={uuid}
          isSelf
        />
      )}
    </Layout>
  )
}

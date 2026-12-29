import { AuditOutlined, BookOutlined, DownOutlined, HistoryOutlined, ImportOutlined, InfoCircleOutlined, KeyOutlined, LogoutOutlined, ReadOutlined, TagOutlined, UserOutlined, WifiOutlined } from '@ant-design/icons'
import type { MenuProps } from 'antd'
import { Button, Dropdown, Grid, Layout, Menu } from 'antd'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import ChangePasswordModal from './ChangePasswordModal'
import AboutModal from './AboutModal'
import OpdsInfoModal from './OpdsInfoModal'
import { ReaderSettings } from './reader/ReaderSettings'
import { useReaderPreferences } from '../hooks/useReaderPreferences'
import { logout } from '../api/auth'
import { FavoritesProvider } from '../favorites/FavoritesProvider'
import { clearSession, getRole, getUsername, getUuid } from '../utils/token'

const { Header, Content } = Layout
const { useBreakpoint } = Grid

export default function AppLayout() {
  const navigate = useNavigate()
  const location = useLocation()
  const { t, i18n } = useTranslation()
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
    : 'mangas'

  async function handleLogout() {
    await logout()
    clearSession()
    navigate('/login', { replace: true })
  }

  const screens = useBreakpoint()
  const isMobile = screens.md === false

  const navItems = [
    { key: 'mangas', icon: <BookOutlined />, label: t('nav.manga'), onClick: () => navigate('/mangas') },
    { key: 'tags', icon: <TagOutlined />, label: t('nav.tags'), onClick: () => navigate('/tags') },
    { key: 'recent', icon: <HistoryOutlined />, label: t('progress.history'), onClick: () => navigate('/recent') },
  ]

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
    <Layout className={isMobile ? 'app-layout mobile' : 'app-layout'}>
      <Header>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, whiteSpace: 'nowrap' }}>
          <img src="/favicon.svg" style={{ width: 30, height: 30, flexShrink: 0 }} />
          <div style={{ color: 'white', fontWeight: 700, fontSize: 17 }}>MangaDB</div>
        </div>
        {!isMobile && (
          <Menu
            theme="dark"
            mode="horizontal"
            selectedKeys={[selectedKey]}
            style={{ flex: 1, minWidth: 0, borderBottom: 'none' }}
            items={navItems}
          />
        )}
        <div style={{ flex: isMobile ? 1 : 0 }} />
        <Dropdown
          menu={{
            items: [
              { key: 'zh', label: '简体中文' },
              { key: 'zh-TW', label: '繁體中文' },
              { key: 'ja', label: '日本語' },
              { key: 'en', label: 'English' },
            ],
            selectedKeys: [
              i18n.language === 'zh-TW' ? 'zh-TW'
              : i18n.language.startsWith('ja') ? 'ja'
              : i18n.language.startsWith('en') ? 'en'
              : 'zh'
            ],
            onClick: ({ key }) => i18n.changeLanguage(key),
          }}
          placement="bottomRight"
        >
          <Button type="text" size="small" style={{ color: 'rgba(255,255,255,0.65)', flexShrink: 0 }}>
            {i18n.language === 'zh-TW' ? '繁中'
              : i18n.language.startsWith('ja') ? '日本語'
              : i18n.language.startsWith('en') ? 'EN'
              : '简中'}
          </Button>
        </Dropdown>
        <Dropdown menu={{ items: userMenuItems }} placement="bottomRight">
          <span style={{ color: 'rgba(255,255,255,0.85)', cursor: 'pointer', whiteSpace: 'nowrap' }}>
            <UserOutlined style={{ marginRight: isMobile ? 0 : 6 }} />
            {!isMobile && username}
            {!isMobile && <DownOutlined style={{ marginLeft: 6, fontSize: 11 }} />}
          </span>
        </Dropdown>
      </Header>
      <Content>
        {uuid && <FavoritesProvider key={uuid} userUuid={uuid}><Outlet /></FavoritesProvider>}
      </Content>

      {isMobile && (
        <div className="app-bottom-nav">
          {navItems.map(item => (
            <div
              key={item.key}
              onClick={item.onClick}
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 2,
                cursor: 'pointer',
                color: selectedKey === item.key ? '#1677ff' : 'rgba(255,255,255,0.55)',
                fontSize: 22,
              }}
            >
              {item.icon}
              <span style={{ fontSize: 12 }}>{item.label}</span>
            </div>
          ))}
        </div>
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

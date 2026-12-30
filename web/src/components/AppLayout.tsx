import { BookOutlined, HistoryOutlined, SettingOutlined, TagOutlined } from '@ant-design/icons'
import { Layout, Menu } from 'antd'
import { useTranslation } from 'react-i18next'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { FavoritesProvider } from '../favorites/FavoritesProvider'
import { useCompactLayout } from '../hooks/useCompactLayout'
import { getUuid } from '../utils/token'

const { Header, Content } = Layout

export default function AppLayout() {
  const navigate = useNavigate()
  const location = useLocation()
  const { t } = useTranslation()
  const uuid = getUuid()
  const selectedKey = location.pathname.startsWith('/recent') ? 'recent'
    : location.pathname.startsWith('/mangas') ? 'mangas'
    : location.pathname.startsWith('/tags') ? 'tags'
    : 'settings'

  const compact = useCompactLayout()

  const navItems = [
    { key: 'mangas', icon: <BookOutlined />, label: t('nav.manga'), onClick: () => navigate('/mangas') },
    { key: 'tags', icon: <TagOutlined />, label: t('nav.tags'), onClick: () => navigate('/tags') },
    { key: 'recent', icon: <HistoryOutlined />, label: t(compact ? 'nav.history' : 'progress.history'), onClick: () => navigate('/recent') },
    { key: 'settings', icon: <SettingOutlined />, label: t('nav.settings'), onClick: () => navigate('/settings') },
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
        </Header>
      )}
      <Content>
        {uuid && <FavoritesProvider key={uuid} userUuid={uuid}><Outlet /></FavoritesProvider>}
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
    </Layout>
  )
}

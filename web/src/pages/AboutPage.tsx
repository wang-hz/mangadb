import { GithubOutlined } from '@ant-design/icons'
import { Space, Typography } from 'antd'
import { useTranslation } from 'react-i18next'
import { formatAppVersion } from '../utils/version'

const { Text, Link } = Typography

declare const __APP_VERSION__: string

export default function AboutPage() {
  const { t } = useTranslation()

  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      <Space align="center" size={14}>
        <img src="/favicon.svg" alt="" style={{ width: 48, height: 48 }} />
        <div>
          <div style={{ fontWeight: 700, fontSize: 20, lineHeight: 1.3 }}>MangaDB</div>
          <Text type="secondary" style={{ fontSize: 13 }}>{formatAppVersion(__APP_VERSION__)}</Text>
        </div>
      </Space>

      <Text type="secondary">{t('about.description')}</Text>

      <Link href="https://github.com/wang-hz/mangadb" target="_blank" style={{ fontSize: 13 }}>
        <GithubOutlined style={{ marginRight: 4 }} />
        wang-hz/mangadb
      </Link>
    </Space>
  )
}

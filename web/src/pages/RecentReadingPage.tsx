import { Button, Empty, Pagination, Space, Spin } from 'antd'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import CoverImage from '../components/CoverImage'
import ReadingProgressControls from '../components/ReadingProgressControls'
import ReadingProgressTag from '../components/ReadingProgressTag'
import { useListPagination } from '../hooks/useListPagination'
import { usePageSize } from '../hooks/usePageSize'
import { useProgress } from '../progress/ProgressProvider'

export default function RecentReadingPage() {
  const { records, ready, error } = useProgress()
  const { t } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  const from = location.pathname + location.search
  const [searchParams, setSearchParams] = useSearchParams()
  const [pageSize, handlePageChange] = usePageSize('recentReadingPageSize', searchParams, setSearchParams)
  const entries = useMemo(() => Object.values(records)
    .filter(entry => !entry.deleted && !entry.hiddenFromRecent)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), [records])
  const lastPage = Math.max(1, Math.ceil(entries.length / pageSize))
  const page = Math.min(lastPage, Math.max(1, parseInt(searchParams.get('page') ?? '1') || 1))
  const pagination = useListPagination(page, pageSize, entries.length, handlePageChange)
  const start = (page - 1) * pageSize

  if (error) return <div role="alert">{t('progress.storageError')}</div>
  if (!ready) return <Spin />
  if (!entries.length) return <Empty description={t('progress.noHistory')} />

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      <Pagination {...pagination} />
      {entries.slice(start, start + pageSize).map(entry => (
        <div className="recent-entry" key={entry.mangaUuid}>
          <Link to={`/mangas/${entry.mangaUuid}`} state={{ from }} aria-label={entry.manga.displayTitle}>
            <CoverImage uuid={entry.mangaUuid} cover={entry.manga.cover} thumb style={{ width: 70, height: 100, objectFit: 'cover' }} />
          </Link>
          <Space direction="vertical" style={{ minWidth: 0 }}>
            <Link to={`/mangas/${entry.mangaUuid}`} state={{ from }}>{entry.manga.displayTitle}</Link>
            <Space>
              <Button
                type="primary" size="small"
                onClick={() => navigate(`/mangas/${entry.mangaUuid}/read`, { state: { readerFrom: 'recent', from } })}
              >
                {t('progress.continue')}
              </Button>
              <ReadingProgressTag entry={entry} pageCount={entry.pageCount} style={{ margin: 0 }} />
            </Space>
            <ReadingProgressControls
              manga={entry.manga} pageCount={entry.pageCount}
              onMarkUnread={() => {
                if (page > 1 && entries.length === start + 1) handlePageChange(page - 1, pageSize)
              }}
            />
          </Space>
        </div>
      ))}
      <Pagination {...pagination} />
    </Space>
  )
}

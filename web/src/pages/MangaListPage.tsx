import { AppstoreOutlined, BarsOutlined, FolderOutlined, SearchOutlined } from '@ant-design/icons'
import { Button, Grid, Input, Pagination, Segmented, Space, Table } from 'antd'
import type { TableColumnsType } from 'antd'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { api } from '../api'
import FavoriteButton from '../components/FavoriteButton'
import FavoriteFilterButton from '../components/FavoriteFilterButton'
import FavoriteFolderDialog from '../components/FavoriteFolderDialog'
import { useFavorites } from '../favorites/FavoritesProvider'
import MangaGrid from '../components/MangaGrid'
import { useFavoriteFilter } from '../hooks/useFavoriteFilter'
import SortControl, { getListSort } from '../components/SortControl'
import { useListPagination } from '../hooks/useListPagination'
import { usePageSize } from '../hooks/usePageSize'
import { usePagedData } from '../hooks/usePagedData'
import { useViewMode } from '../hooks/useViewMode'
import type { Manga } from '../types'
import { formatDate, formatDateTime } from '../utils/date'

const { useBreakpoint } = Grid

export default function MangaListPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { t } = useTranslation()
  const [searchParams, setSearchParams] = useSearchParams()
  const screens = useBreakpoint()
  const isMobile = screens.md === false

  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1') || 1)
  const [pageSize, handlePageChange] = usePageSize('mangaListPageSize', searchParams, setSearchParams)
  const search = searchParams.get('search') ?? ''
  const { sortBy, sortOrder } = getListSort('manga', searchParams.get('sort'))

  const [searchInput, setSearchInput] = useState(search)
  const [viewMode, handleViewModeChange] = useViewMode()
  const [managing, setManaging] = useState(false)
  const { entries, loadError, refresh } = useFavorites()
  const { folder, filterByFolder, favoriteOnly, favoriteScope, toggleFavoriteOnly, clampFavoritePage, userUuid } = useFavoriteFilter('manga', page, pageSize, searchParams, setSearchParams)

  useEffect(() => { setSearchInput(search) }, [search])

  const { items: data, total, loading } = usePagedData(
    () => api.getMangas({ page, limit: pageSize, search: search || undefined, sortBy, sortOrder, favoriteOnly, favoriteFolderUuid: folder?.uuid }, userUuid),
    [page, pageSize, search, sortBy, sortOrder, favoriteOnly, favoriteScope, userUuid],
    t('manga.loadError'),
    { dataScope: favoriteScope, onLoaded: clampFavoritePage },
  )

  const from = useMemo(() => location.pathname + location.search, [location.pathname, location.search])

  const columns: TableColumnsType<Manga> = useMemo(() => [
    {
      title: t('manga.displayTitle'),
      dataIndex: 'displayTitle',
      ellipsis: true,
      render: (text: string, record: Manga) => (
        <Link to={`/mangas/${record.uuid}`} state={{ from }} onClick={e => e.stopPropagation()}>
          {text}
        </Link>
      ),
    },
    { key: 'favorite', width: 56, render: (_, record) => <FavoriteButton kind="manga" uuid={record.uuid} /> },
    ...(!isMobile ? [
      { title: t('manga.originalTitle'), dataIndex: 'originalTitle', ellipsis: true } as TableColumnsType<Manga>[number],
      { title: t('manga.publishDate'), dataIndex: 'publishDate', width: 120, render: (v: string | null) => v ? formatDate(v) : '-' } as TableColumnsType<Manga>[number],
      { title: t('common.createAt'), dataIndex: 'createAt', width: 180, render: (v: string) => formatDateTime(v) } as TableColumnsType<Manga>[number],
      { title: t('common.updateAt'), dataIndex: 'updateAt', width: 180, render: (v: string) => formatDateTime(v) } as TableColumnsType<Manga>[number],
    ] : []),
  ], [t, isMobile, from])

  const onRow = useCallback(
    (record: Manga) => ({
      onClick: () => navigate(`/mangas/${record.uuid}`, { state: { from } }),
      className: 'row-clickable',
      style: { cursor: 'pointer' },
    }),
    [navigate, from],
  )

  const pagination = useListPagination(page, pageSize, total, handlePageChange)

  return (
    <Space direction="vertical" style={{ width: '100%' }} size="middle">
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        <Input
          prefix={<SearchOutlined />}
          placeholder={t('manga.searchPlaceholder')}
          value={searchInput}
          onChange={e => {
            setSearchInput(e.target.value)
            if (!e.target.value) setSearchParams(prev => { prev.delete('search'); prev.set('page', '1'); return prev }, { replace: true })
          }}
          onPressEnter={() => setSearchParams(prev => {
            if (searchInput) prev.set('search', searchInput); else prev.delete('search')
            prev.set('page', '1')
            return prev
          }, { replace: true })}
          allowClear
          style={{ width: isMobile ? '100%' : 360 }}
        />
        <div style={{ display: 'flex', gap: 8, width: isMobile ? '100%' : undefined }}>
          <SortControl list="manga" />
          <Segmented
            value={viewMode}
            onChange={v => handleViewModeChange(v as 'list' | 'grid')}
            options={[
              { value: 'list', icon: <BarsOutlined /> },
              { value: 'grid', icon: <AppstoreOutlined /> },
            ]}
          />
        </div>
        <FavoriteFilterButton active={favoriteOnly} onToggle={toggleFavoriteOnly} />
        <Button
          aria-label={folder?.name ?? t('folder.manage')}
          icon={<FolderOutlined />}
          disabled={!entries && !loadError}
          onClick={() => entries ? setManaging(true) : void refresh()}
          title={folder?.name ?? t('folder.manage')}
        >
          <span style={{ maxWidth: 150, overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {folder?.name ?? t(!entries && loadError ? 'common.retry' : 'folder.manage')}
          </span>
        </Button>
        {managing && <FavoriteFolderDialog onFilter={filterByFolder} onClose={() => setManaging(false)} />}
      </div>

      {viewMode === 'list' ? (
        <Table
          className="library-table"
          rowKey="uuid"
          dataSource={data}
          columns={columns}
          pagination={{ ...pagination, position: ['topRight', 'bottomRight'] }}
          loading={loading}
          size="middle"
          onRow={onRow}
        />
      ) : (
        <Space direction="vertical" style={{ width: '100%' }} size="middle">
          <Pagination {...pagination} />
          <MangaGrid data={data} loading={loading} from={from} />
          <Pagination {...pagination} />
        </Space>
      )}
    </Space>
  )
}

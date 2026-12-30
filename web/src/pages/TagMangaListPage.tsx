import { AppstoreOutlined, BarsOutlined, CalendarOutlined, DeleteOutlined, SearchOutlined, TagsOutlined } from '@ant-design/icons'
import { Button, DatePicker, Descriptions, Form, Grid, Input, message, Modal, Pagination, Popconfirm, Segmented, Select, Space, Table } from 'antd'
import dayjs from 'dayjs'
import type { TableColumnsType } from 'antd'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { api } from '../api'
import DetailActions from '../components/DetailActions'
import FavoriteButton from '../components/FavoriteButton'
import MangaGrid from '../components/MangaGrid'
import SortControl, { getListSort } from '../components/SortControl'
import { useCompactLayout } from '../hooks/useCompactLayout'
import { useListPagination } from '../hooks/useListPagination'
import { usePageSize } from '../hooks/usePageSize'
import { usePagedData } from '../hooks/usePagedData'
import { useViewMode } from '../hooks/useViewMode'
import type { Manga, Tag as TagData, TagType } from '../types'
import { formatDate, formatDateTime } from '../utils/date'
import { getRole } from '../utils/token'

const { useBreakpoint } = Grid

export default function TagMangaListPage() {
  const { uuid } = useParams<{ uuid: string }>()
  const navigate = useNavigate()
  const location = useLocation()
  const { t } = useTranslation()
  const backTo: string = (location.state as { from?: string } | null)?.from ?? '/tags'
  const [searchParams, setSearchParams] = useSearchParams()
  const compact = useCompactLayout()
  const screens = useBreakpoint()
  const isMobile = screens.md === false

  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1') || 1)
  const [pageSize, handlePageChange] = usePageSize('tagMangaListPageSize', searchParams, setSearchParams)
  const search = searchParams.get('search') ?? ''
  const { sortBy, sortOrder } = getListSort('manga', searchParams.get('sort'))

  const isAdmin = getRole() === 'admin'
  const [tag, setTag] = useState<TagData | null>(null)
  const [searchInput, setSearchInput] = useState(search)
  const [tagTypes, setTagTypes] = useState<TagType[]>([])

  const [form] = Form.useForm()
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const [batchTagModalOpen, setBatchTagModalOpen] = useState(false)
  const [batchTagOptions, setBatchTagOptions] = useState<TagData[]>([])
  const [batchTagSearch, setBatchTagSearch] = useState('')
  const [batchSelectedTagUuid, setBatchSelectedTagUuid] = useState<string | undefined>()
  const [batchTagLoading, setBatchTagLoading] = useState(false)
  const [batchDateModalOpen, setBatchDateModalOpen] = useState(false)
  const [batchDate, setBatchDate] = useState<ReturnType<typeof dayjs> | null>(null)
  const [batchDateLoading, setBatchDateLoading] = useState(false)

  const [viewMode, handleViewModeChange] = useViewMode()

  useEffect(() => { setSearchInput(search) }, [search])

  useEffect(() => {
    if (!editing) return
    api.getTagTypes({ page: 1, limit: 100 })
      .then(res => setTagTypes(res.items))
      .catch(() => message.error(t('tag.loadTypeError')))
  }, [editing])

  useEffect(() => {
    if (!uuid) return
    let stale = false
    setEditing(false)
    setTag(null)
    api.getTag(uuid)
      .then(tg => {
        if (stale) return
        setTag(tg)
      })
      .catch(() => { if (!stale) message.error(t('tagDetail.loadTagError')) })
    return () => { stale = true }
  }, [uuid])

  useEffect(() => {
    if (!batchTagModalOpen) return
    api.getTags({ page: 1, limit: 50, search: batchTagSearch || undefined })
      .then(res => setBatchTagOptions(res.items))
      .catch(() => message.error(t('tagDetail.loadTagsError')))
  }, [batchTagSearch, batchTagModalOpen])

  const handleSave = async () => {
    if (!uuid || !editing || saving || deleting) return
    let values: { name: string; type: string }
    try { values = await form.validateFields() } catch { return }
    setSaving(true)
    try {
      const updated = await api.updateTag(uuid, values)
      setTag(updated)
      setEditing(false)
      message.success(t('tagDetail.updateSuccess'))
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : ''
      message.error(msg.startsWith('409') ? t('tagDetail.updateConflict') : t('tagDetail.updateError'))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!uuid) return
    setDeleting(true)
    try {
      await api.deleteTag(uuid)
      message.success(t('tagDetail.deleteSuccess'))
      navigate('/tags', { replace: true })
    } catch {
      message.error(t('tagDetail.deleteError'))
      setDeleting(false)
    }
  }

  const handleBatchAddTag = async () => {
    if (!uuid || !batchSelectedTagUuid) return
    setBatchTagLoading(true)
    try {
      const { added } = await api.batchAddTagToMangasByTag(uuid, batchSelectedTagUuid)
      message.success(t('tagDetail.batchAddSuccess', { count: added }))
      setBatchTagModalOpen(false)
      setBatchSelectedTagUuid(undefined)
      setBatchTagSearch('')
    } catch {
      message.error(t('tagDetail.batchAddError'))
    } finally {
      setBatchTagLoading(false)
    }
  }

  const handleBatchSetDate = async () => {
    if (!uuid || !batchDate) return
    setBatchDateLoading(true)
    try {
      const { updated } = await api.batchSetPublishDateByTag(uuid, batchDate.format('YYYY-MM-DD'))
      message.success(t('tagDetail.batchSetDateSuccess', { count: updated }))
      setBatchDateModalOpen(false)
      setBatchDate(null)
    } catch {
      message.error(t('tagDetail.batchSetDateError'))
    } finally {
      setBatchDateLoading(false)
    }
  }

  const { items: data, total, loading } = usePagedData(
    () => api.getMangasByTag(uuid!, { page, limit: pageSize, search: search || undefined, sortBy, sortOrder }),
    [uuid, page, pageSize, search, sortBy, sortOrder],
    t('manga.loadError'),
  )

  const columns: TableColumnsType<Manga> = useMemo(() => [
    { title: t('manga.displayTitle'), dataIndex: 'displayTitle', ellipsis: true },
    { key: 'favorite', width: 56, render: (_, record) => <FavoriteButton kind="manga" uuid={record.uuid} /> },
    ...(!isMobile ? [
      { title: t('manga.originalTitle'), dataIndex: 'originalTitle', ellipsis: true } as TableColumnsType<Manga>[number],
      { title: t('manga.publishDate'), dataIndex: 'publishDate', width: 110, render: (v: string | null) => v ? formatDate(v) : '-' } as TableColumnsType<Manga>[number],
      { title: t('common.createAt'), dataIndex: 'createAt', width: 180, render: (v: string) => formatDateTime(v) } as TableColumnsType<Manga>[number],
      { title: t('common.updateAt'), dataIndex: 'updateAt', width: 180, render: (v: string) => formatDateTime(v) } as TableColumnsType<Manga>[number],
    ] : []),
  ], [t, isMobile])

  const pagination = useListPagination(page, pageSize, total, handlePageChange)

  const from = location.pathname + location.search
  const favorite = tag && tag.uuid === uuid && <FavoriteButton kind="tag" uuid={tag.uuid} showLabel={!compact} />

  return (
    <div className="detail-page">
      <DetailActions
        backTo={backTo} canEdit={isAdmin && !!tag && tag.uuid === uuid}
        editing={editing} saving={saving} deleting={deleting}
        onEdit={() => {
          if (!tag) return
          form.setFieldsValue({ name: tag.name, type: tag.tagType.name })
          setEditing(true)
        }}
        onCancel={() => setEditing(false)}
        onSave={handleSave}
      >
        {!compact && favorite}
      </DetailActions>

      <Form form={form} disabled={saving || deleting}>
        <Descriptions bordered size="small" column={isMobile ? 1 : 2}>
          <Descriptions.Item label={t('tag.name')}>
            {editing ? (
              <Form.Item name="name" noStyle rules={[{ required: true, message: t('tagDetail.tagNameRequired') }]}>
                <Input style={{ width: '100%' }} />
              </Form.Item>
            ) : tag?.name ?? '—'}
          </Descriptions.Item>
          <Descriptions.Item label={t('tag.type')}>
            {editing ? (
              <Form.Item name="type" noStyle rules={[{ required: true, message: t('tagDetail.tagTypeRequired') }]}>
                <Select style={{ width: '100%' }} options={tagTypes.map(tt => ({ value: tt.name, label: tt.name }))} />
              </Form.Item>
            ) : tag?.tagType.name ?? '—'}
          </Descriptions.Item>
          <Descriptions.Item label={t('common.createAt')}>{tag ? formatDateTime(tag.createAt) : '-'}</Descriptions.Item>
          <Descriptions.Item label={t('common.updateAt')}>{tag ? formatDateTime(tag.updateAt) : '-'}</Descriptions.Item>
        </Descriptions>
      </Form>

      {editing && (
        <Space wrap>
          <Button icon={<TagsOutlined />} disabled={saving || deleting} onClick={() => setBatchTagModalOpen(true)}>
            {t('tagDetail.batchAddTag')}
          </Button>
          <Button icon={<CalendarOutlined />} disabled={saving || deleting} onClick={() => setBatchDateModalOpen(true)}>
            {t('tagDetail.batchSetDate')}
          </Button>
          <Popconfirm
            title={t('tagDetail.confirmDeleteTitle', { name: tag?.name ?? '' })}
            description={t('tagDetail.confirmDeleteDesc')}
            onConfirm={handleDelete}
            okText={t('tagDetail.confirmDelete')}
            cancelText={t('common.cancel')}
            okButtonProps={{ danger: true }}
            disabled={saving || deleting}
          >
            <Button danger icon={<DeleteOutlined />} loading={deleting} disabled={saving || deleting}>
              {t('tagDetail.deleteTag')}
            </Button>
          </Popconfirm>
        </Space>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        <div style={{ display: 'flex', gap: 8, width: compact ? '100%' : 360 }}>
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
            style={{ flex: 1, minWidth: 0 }}
          />
          {compact && favorite}
        </div>
        <SortControl list="manga" />
        <Segmented
          value={viewMode}
          onChange={v => handleViewModeChange(v as 'list' | 'grid')}
          options={[{ value: 'list', icon: <BarsOutlined /> }, { value: 'grid', icon: <AppstoreOutlined /> }]}
        />
      </div>

      <Modal
        title={t('tagDetail.batchAddTag')}
        width="min(520px, 95vw)"
        open={batchTagModalOpen}
        onCancel={() => { setBatchTagModalOpen(false); setBatchSelectedTagUuid(undefined); setBatchTagSearch('') }}
        onOk={handleBatchAddTag}
        okText={t('tagDetail.confirmAdd')}
        cancelText={t('common.cancel')}
        confirmLoading={batchTagLoading}
        okButtonProps={{ disabled: !batchSelectedTagUuid }}
      >
        <p style={{ marginBottom: 12, color: '#666' }}>
          {t('tagDetail.batchAddTagDesc', { type: tag?.tagType.name ?? '', name: tag?.name ?? '', count: total })}
        </p>
        <Select
          style={{ width: '100%' }}
          placeholder={t('tagDetail.searchSelectTag')}
          value={batchSelectedTagUuid}
          onChange={setBatchSelectedTagUuid}
          onSearch={setBatchTagSearch}
          filterOption={false}
          showSearch
          options={batchTagOptions.map(tg => ({ value: tg.uuid, label: `${tg.tagType.name}: ${tg.name}` }))}
        />
      </Modal>

      <Modal
        title={t('tagDetail.batchSetDate')}
        width="min(520px, 95vw)"
        open={batchDateModalOpen}
        onCancel={() => { setBatchDateModalOpen(false); setBatchDate(null) }}
        onOk={handleBatchSetDate}
        okText={t('tagDetail.confirmSet')}
        cancelText={t('common.cancel')}
        confirmLoading={batchDateLoading}
        okButtonProps={{ disabled: !batchDate }}
      >
        <p style={{ marginBottom: 12, color: '#666' }}>
          {t('tagDetail.batchSetDateDesc', { type: tag?.tagType.name ?? '', name: tag?.name ?? '', count: total })}
        </p>
        <DatePicker style={{ width: '100%' }} value={batchDate} onChange={setBatchDate} />
      </Modal>

      {viewMode === 'list' ? (
        <Table
          rowKey="uuid"
          dataSource={data}
          columns={columns}
          pagination={{ ...pagination, position: ['topRight', 'bottomRight'] }}
          loading={loading}
          size="middle"
          onRow={record => ({
            onClick: () => navigate(`/mangas/${record.uuid}`, { state: { from } }),
            className: 'row-clickable',
            style: { cursor: 'pointer' },
          })}
        />
      ) : (
        <Space direction="vertical" style={{ width: '100%' }} size="middle">
          <Pagination {...pagination} />
          <MangaGrid data={data} loading={loading} from={from} />
          <Pagination {...pagination} />
        </Space>
      )}
    </div>
  )
}

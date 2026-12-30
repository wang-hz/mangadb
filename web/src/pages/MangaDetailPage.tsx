import ReadingProgressTag from '../components/ReadingProgressTag'
import { useProgress } from '../progress/ProgressProvider'
import { OrderedListOutlined, ReadOutlined } from '@ant-design/icons'
import { Button, DatePicker, Descriptions, Form, Grid, Input, message, Select, Space, Spin, Tag } from 'antd'
import dayjs from 'dayjs'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { api } from '../api'
import DetailActions from '../components/DetailActions'
import FavoriteButton from '../components/FavoriteButton'
import { standalone } from '../hooks/useCompactLayout'
import type { Manga, Tag as TagData } from '../types'
import { formatDateTime } from '../utils/date'
import { getRole } from '../utils/token'

const IMG_FALLBACK = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 2 3'%3E%3Crect fill='%23f0f0f0' width='2' height='3'/%3E%3C/svg%3E"
const onImgError = (e: React.SyntheticEvent<HTMLImageElement>) => {
  e.currentTarget.onerror = null
  e.currentTarget.src = IMG_FALLBACK
}

const { useBreakpoint } = Grid

export default function MangaDetailPage() {
  const { uuid } = useParams<{ uuid: string }>()
  const navigate = useNavigate()
  const location = useLocation()
  const { t } = useTranslation()
  const { records, pending } = useProgress()
  const backTo: string = (location.state as { from?: string } | null)?.from ?? '/mangas'
  const screens = useBreakpoint()
  const isMobile = screens.md === false
  const isAdmin = getRole() === 'admin'
  const [manga, setManga] = useState<Manga | null>(null)
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [form] = Form.useForm()
  const [tagOptions, setTagOptions] = useState<TagData[]>([])
  const [tagSearch, setTagSearch] = useState('')
  const [selectedTags, setSelectedTags] = useState<{ value: string; label: string }[]>([])

  useEffect(() => {
    if (!uuid) return
    let stale = false
    setLoading(true)
    setEditing(false)
    setManga(null)
    api.getManga(uuid)
      .then(data => { if (!stale) setManga(data) })
      .catch(() => { if (!stale) message.error(t('manga.loadDetailError')) })
      .finally(() => { if (!stale) setLoading(false) })
    return () => { stale = true }
  }, [uuid])

  useEffect(() => {
    if (!editing) return
    let stale = false
    api.getTags({ page: 1, limit: 50, search: tagSearch || undefined })
      .then(res => { if (!stale) setTagOptions(res.items) })
      .catch(() => { if (!stale) message.error(t('tag.loadError')) })
    return () => { stale = true }
  }, [editing, tagSearch])

  function startEditing() {
    if (!manga || !isAdmin) return
    setSelectedTags(manga.mangaTags.map(({ tag }) => ({
      value: tag.uuid, label: `${tag.tagType.name}: ${tag.name}`,
    })))
    setTagSearch('')
    setEditing(true)
  }

  const handleSave = async () => {
    if (!uuid || !manga || !editing || saving) return
    let values: { fullname: string; displayTitle: string; originalTitle: string; publishDate: ReturnType<typeof dayjs> | null }
    try {
      values = await form.validateFields()
    } catch {
      return
    }
    setSaving(true)
    try {
      const { publishDate, ...textValues } = values
      const original = new Set(manga.mangaTags.map(({ tag }) => tag.uuid))
      const selected = new Set(selectedTags.map(tag => tag.value))
      const add = [...selected].filter(id => !original.has(id))
      const remove = [...original].filter(id => !selected.has(id))
      const updated = await api.updateManga(uuid, {
        ...textValues,
        publishDate: publishDate ? publishDate.format('YYYY-MM-DD') : null,
        tagChanges: add.length || remove.length ? { add, remove } : undefined,
      })
      setManga(updated)
      setEditing(false)
      message.success(t('manga.saveSuccess'))
    } catch {
      message.error(t('manga.saveError'))
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <Spin style={{ display: 'block', paddingTop: 48 }} />
  if (!manga) return <div>{t('manga.notFound')}</div>

  const coverIndex = manga.cover ?? 0
  const stackDetails = !editing && (standalone || isMobile)

  return (
    <div className="detail-page">
      <DetailActions
        backTo={backTo} canEdit={isAdmin} editing={editing} saving={saving}
        onEdit={startEditing}
        onCancel={() => setEditing(false)}
        onSave={handleSave}
      />

      <div style={{ display: 'flex', flexDirection: isMobile ? 'column' : 'row', alignItems: isMobile ? 'stretch' : 'flex-start', gap: 24 }}>
        <div style={{ flexShrink: 0, width: isMobile ? '100%' : undefined, maxWidth: 280, margin: isMobile ? '0 auto' : undefined, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <img
            src={`/api/file/mangas/${manga.uuid}/pages/${coverIndex}`}
            alt="cover"
            style={{ width: '100%', borderRadius: 4, display: 'block' }}
            onError={onImgError}
          />
          <Space wrap size="small">
            <ReadingProgressTag entry={records[manga.uuid]} pageCount={manga.pages.length} />
            {pending && <span style={{ fontSize: 12, color: '#888' }}>{t('progress.pending')}</span>}
          </Space>
          <Button
            type="primary" icon={<ReadOutlined />} block
            onClick={() => navigate(`/mangas/${manga.uuid}/read`, {
              state: { readerFrom: 'detail', hasList: Boolean(location.state?.from) },
            })}
          >
            {t(records[manga.uuid] && !records[manga.uuid].deleted ? 'progress.continue' : 'manga.startReading')}
          </Button>
          {manga.uuid === uuid && <FavoriteButton kind="manga" uuid={manga.uuid} showLabel block />}
          {editing && (
            <Button icon={<OrderedListOutlined />} disabled={saving} block onClick={() => navigate(`/mangas/${manga.uuid}/pages`)}>
              {t('manga.pageManagement')}
            </Button>
          )}
        </div>
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <Descriptions
            bordered size="small" column={isMobile || stackDetails ? 1 : 2}
            layout={stackDetails ? 'vertical' : 'horizontal'}
          >
            {!editing && (
              <>
                <Descriptions.Item label={t('manga.displayTitle')} span="filled">{manga.displayTitle}</Descriptions.Item>
                <Descriptions.Item label={t('manga.originalTitle')} span="filled">{manga.originalTitle}</Descriptions.Item>
                <Descriptions.Item label={t('manga.fullname')} span="filled">{manga.fullname}</Descriptions.Item>
                <Descriptions.Item label={t('manga.publishDate')} span="filled">{manga.publishDate?.slice(0, 10) || '—'}</Descriptions.Item>
              </>
            )}
            <Descriptions.Item label={t('common.createAt')}>{formatDateTime(manga.createAt)}</Descriptions.Item>
            <Descriptions.Item label={t('common.updateAt')}>{formatDateTime(manga.updateAt)}</Descriptions.Item>
          </Descriptions>
          {editing && (
            <Form
              form={form} layout="vertical" clearOnDestroy disabled={saving}
              initialValues={{
                fullname: manga.fullname, displayTitle: manga.displayTitle, originalTitle: manga.originalTitle,
                publishDate: manga.publishDate ? dayjs(manga.publishDate.slice(0, 10)) : null,
              }}
            >
              <Form.Item label={t('manga.displayTitle')} name="displayTitle" rules={[{ required: true }]}>
                <Input />
              </Form.Item>
              <Form.Item label={t('manga.originalTitle')} name="originalTitle" rules={[{ required: true }]}>
                <Input />
              </Form.Item>
              <Form.Item label={t('manga.fullname')} name="fullname" rules={[{ required: true }]}>
                <Input />
              </Form.Item>
              <Form.Item label={t('manga.publishDate')} name="publishDate" style={{ marginBottom: 0 }}>
                <DatePicker style={{ width: '100%' }} />
              </Form.Item>
            </Form>
          )}
          <div>
            <div style={{ marginBottom: 8, fontSize: 14, color: 'rgba(0,0,0,0.88)' }}>{t('manga.tags')}</div>
            {editing ? (
              <Select
                mode="multiple" labelInValue showSearch filterOption={false}
                style={{ width: '100%' }} disabled={saving}
                placeholder={t('manga.searchTags')} aria-label={t('manga.tags')}
                value={selectedTags} onChange={setSelectedTags} onSearch={setTagSearch}
                options={tagOptions.map(tag => ({ value: tag.uuid, label: `${tag.tagType.name}: ${tag.name}` }))}
              />
            ) : (
              <Space wrap size={[6, 8]}>
                {!manga.mangaTags.length && <span style={{ color: '#999' }}>{t('manga.noTags')}</span>}
                {manga.mangaTags.map(({ tag }) => (
                  <Tag
                    key={tag.uuid}
                    color="blue"
                    onClick={() => navigate(`/tags/${tag.uuid}/mangas`, { state: { from: location.pathname } })}
                    style={{ cursor: 'pointer' }}
                  >
                    {tag.tagType.name}: {tag.name}
                  </Tag>
                ))}
              </Space>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

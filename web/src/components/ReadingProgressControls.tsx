import { Button, message, Space } from 'antd'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { ProgressManga } from '../progress/protocol'
import { useProgress } from '../progress/ProgressProvider'

interface Props {
  manga: ProgressManga
  pageCount: number
  onMarkUnread: () => void
}

export default function ReadingProgressControls({ manga, pageCount, onMarkUnread }: Props) {
  const { store, sync, pending } = useProgress()
  const { t } = useTranslation()
  const [saving, setSaving] = useState(false)
  const update = async (values: Parameters<typeof store.write>[2]) => {
    setSaving(true)
    try {
      await store.write(manga, pageCount, values)
      if (values.deleted) onMarkUnread()
      void sync(true)
    } catch { message.error(t('progress.storageError')) }
    finally { setSaving(false) }
  }
  return <Space wrap size="small">
    {pageCount > 0 && (
      <Button size="small" disabled={saving} onClick={() => void update({ pageIndex: pageCount - 1, state: 'completed' })}>
        {t('progress.markCompleted')}
      </Button>
    )}
    <Button size="small" disabled={saving} onClick={() => void update({ deleted: true })}>
      {t('progress.markUnread')}
    </Button>
    {pending && <span style={{ fontSize: 12, color: '#888' }}>{t('progress.pending')}</span>}
  </Space>
}

import { Button } from 'antd'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Manga } from '../../types'
import { ReaderSheet } from './ReaderSheet'

interface ReaderInfoProps {
  manga: Manga
  open: boolean
  onClose: () => void
  saveBeforeReturn: () => Promise<boolean>
  onReturn: (destination: 'detail' | 'list') => void
}

export function ReaderInfo({ manga, open, onClose, saveBeforeReturn, onReturn }: ReaderInfoProps) {
  const { t } = useTranslation()
  const [pending, setPending] = useState<'detail' | 'list' | null>(null)
  const [error, setError] = useState(false)
  const session = useRef(0)
  const title = manga.displayTitle || manga.originalTitle
  const tags = open ? manga.mangaTags.map(({ tag }) => tag)
    .sort((a, b) => a.tagType.name.localeCompare(b.tagType.name) || a.name.localeCompare(b.name)) : []

  useEffect(() => {
    setPending(null)
    setError(false)
    return () => { session.current++ }
  }, [open, manga.uuid])

  async function leave(destination: 'detail' | 'list') {
    if (pending) return
    const request = session.current
    setPending(destination)
    setError(false)
    const saved = await saveBeforeReturn().catch(() => false)
    if (request !== session.current) return
    setPending(null)
    if (saved) onReturn(destination)
    else setError(true)
  }

  return (
    <ReaderSheet title={t('reader.info')} open={open} onClose={onClose}>
      <div className="reader-info">
        <h2>{title}</h2>
        {manga.originalTitle && manga.originalTitle !== title && <p>{manga.originalTitle}</p>}
        <dl>
          <dt>{t('manga.publishDate')}</dt>
          <dd>{manga.publishDate?.slice(0, 10) || '—'}</dd>
          <dt>{t('reader.pageCount')}</dt>
          <dd>{manga.pages.length}</dd>
        </dl>
        <h3>{t('manga.tags')}</h3>
        {tags.length ? (
          <ul>{tags.map(tag => <li key={tag.uuid}>{tag.tagType.name} · {tag.name}</li>)}</ul>
        ) : <p>{t('manga.noTags')}</p>}
        <div className="reader-return">
          <Button disabled={!!pending} loading={pending === 'detail'} onClick={() => leave('detail')}>
            {t('reader.returnDetail')}
          </Button>
          <Button disabled={!!pending} loading={pending === 'list'} onClick={() => leave('list')}>
            {t('reader.returnList')}
          </Button>
        </div>
        {error && <p role="alert">{t('progress.storageError')}</p>}
      </div>
    </ReaderSheet>
  )
}

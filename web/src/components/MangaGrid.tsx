import { useProgress } from '../progress/ProgressProvider'
import { Empty } from 'antd'
import { memo } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import type { Manga } from '../types'
import { formatDate } from '../utils/date'
import CoverImage from './CoverImage'
import FavoriteButton from './FavoriteButton'
import ReadingProgressTag from './ReadingProgressTag'

interface Props {
  data: Manga[]
  loading: boolean
  from?: string
}

// Style for 2-line title clamp; cast required because WebkitBoxOrient is
// not in React's CSSProperties typings.
const titleStyle = {
  fontSize: 14,
  lineHeight: '1.5',
  overflow: 'hidden',
  display: '-webkit-box',
  WebkitLineClamp: 2,
  WebkitBoxOrient: 'vertical',
} as React.CSSProperties

const coverContainerStyle = { aspectRatio: '2/3', overflow: 'hidden', background: '#f5f5f5', borderRadius: '8px 8px 0 0' } as const
const coverImgStyle = { width: '100%', height: '100%', objectFit: 'cover' as const, borderRadius: 0 }
const dateStyle = { fontSize: 12, color: '#999', marginTop: 2 } as const
const gridStyle = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))',
  gap: 12,
  minHeight: 200,
} as const

interface CardProps {
  manga: Manga
  from?: string
}

const MangaCard = memo(function MangaCard({ manga, from }: CardProps) {
  const { records } = useProgress()
  const progress = records[manga.uuid]
  return (
    <div style={{ position: 'relative' }}>
      <Link
        to={`/mangas/${manga.uuid}`}
        state={from ? { from } : undefined}
        className="manga-card"
        style={{ textDecoration: 'none', color: 'inherit', display: 'block', height: '100%' }}
      >
        <div style={coverContainerStyle}>
          <CoverImage uuid={manga.uuid} cover={manga.cover} thumb style={coverImgStyle} />
        </div>
        <div style={{ padding: '8px 10px 42px' }}>
          <div style={titleStyle}>{manga.displayTitle}</div>
          {manga.publishDate && (
            <div style={dateStyle}>{formatDate(manga.publishDate)}</div>
          )}
        </div>
        <ReadingProgressTag entry={progress} pageCount={manga.pages.length} style={{ position: 'absolute', left: 10, bottom: 10, margin: 0 }} />
      </Link>
      <FavoriteButton kind="manga" uuid={manga.uuid} style={{ position: 'absolute', right: 8, top: 8 }} />
    </div>
  )
})

export default function MangaGrid({ data, loading, from }: Props) {
  const { t } = useTranslation()
  if (loading) return <div style={{ minHeight: 200 }} />

  if (data.length === 0) return <Empty description={t('manga.noData')} style={{ padding: '48px 0' }} />

  return (
    <div style={gridStyle}>
      {data.map(manga => (
        <MangaCard key={manga.uuid} manga={manga} from={from} />
      ))}
    </div>
  )
}

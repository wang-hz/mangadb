import { useState, type CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'

const placeholder = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 2 3'/%3E"

interface ReaderImageProps {
  uuid: string
  page: number
  alt: string
  style: CSSProperties
  loading?: 'eager' | 'lazy'
}

export function ReaderImage({ uuid, page, alt, style, loading }: ReaderImageProps) {
  const [failed, setFailed] = useState(false)

  return (
    <>
      <img
        data-page={page} draggable={false} alt={alt} style={style} loading={loading}
        src={failed ? placeholder : `/api/file/mangas/${uuid}/pages/${page}`}
        onError={() => setFailed(true)}
      />
      {failed && <PageFailure page={page} retry={() => setFailed(false)} />}
    </>
  )
}

function PageFailure({ page, retry }: { page: number; retry: () => void }) {
  const { t } = useTranslation()
  return (
    <div className="reader-page-failure">
      <span>{t('reader.pageError', { page: page + 1 })}</span>
      <button type="button" onPointerDown={event => event.stopPropagation()} onClick={retry}>
        {t('common.retry')}
      </button>
    </div>
  )
}

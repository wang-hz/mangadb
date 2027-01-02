import { ArrowUpOutlined, ArrowDownOutlined } from '@ant-design/icons'
import { Button, Select, Space } from 'antd'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'

const fields = {
  manga: [
    ['updateAt', 'common.updateAt'],
    ['createAt', 'common.createAt'],
    ['publishDate', 'manga.publishDate'],
  ],
  tag: [
    ['updateAt', 'tag.updateAt'],
    ['createAt', 'common.createAt'],
    ['mangaCount', 'tag.mangaCount'],
  ],
} as const

type List = keyof typeof fields

export function getListSort(list: List, value: string | null) {
  for (const [sortBy] of fields[list]) {
    for (const sortOrder of ['desc', 'asc'] as const) {
      if (value === `${sortBy}-${sortOrder}`) return { sortBy, sortOrder }
    }
  }
  return { sortBy: 'updateAt', sortOrder: 'desc' } as const
}

export default function SortControl({ list }: { list: List }) {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const { sortBy, sortOrder } = getListSort(list, params.get('sort'))
  const ascending = sortOrder === 'asc'

  function changeSort(field: string, order: string) {
    setParams(prev => {
      const next = new URLSearchParams(prev)
      next.set('sort', `${field}-${order}`)
      next.set('page', '1')
      return next
    }, { replace: true })
  }

  return (
    <Space.Compact className="sort-control">
      <Select
        aria-label={t('sort.field')}
        value={sortBy}
        onChange={field => changeSort(field, sortOrder)}
        options={fields[list].map(([value, label]) => ({ value, label: t(label) }))}
      />
      <Button
        aria-label={t(ascending ? 'sort.asc' : 'sort.desc')}
        title={t(ascending ? 'sort.asc' : 'sort.desc')}
        icon={ascending ? <ArrowUpOutlined /> : <ArrowDownOutlined />}
        onClick={() => changeSort(sortBy, ascending ? 'desc' : 'asc')}
      />
    </Space.Compact>
  )
}

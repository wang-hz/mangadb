import type { PaginationProps } from 'antd'
import { useTranslation } from 'react-i18next'
import { useCompactLayout } from './useCompactLayout'

export function useListPagination(
  current: number, pageSize: number, total: number,
  onChange: (page: number, size: number) => void,
  showSizeChanger = true,
): PaginationProps {
  const { t } = useTranslation()
  const compact = useCompactLayout()
  return {
    current, pageSize, total, onChange,
    className: 'list-pagination',
    size: 'default',
    align: compact ? 'start' : 'end',
    showSizeChanger: compact || showSizeChanger ? { showSearch: false } : false,
    ...(compact ? {
      simple: { readOnly: true },
      hideOnSinglePage: total === 0,
    } : {
      showTotal: count => t('common.total', { count }),
    }),
  }
}

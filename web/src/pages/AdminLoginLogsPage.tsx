import { CheckCircleOutlined, CloseCircleOutlined, DownOutlined, SearchOutlined } from '@ant-design/icons'
import { Input, Select, Table, Tag } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { useState, type Key } from 'react'
import { useTranslation } from 'react-i18next'
import { getLoginLogs } from '../api/auth'
import SettingsActions from '../components/SettingsActions'
import { useCompactLayout } from '../hooks/useCompactLayout'
import { useListPagination } from '../hooks/useListPagination'
import { usePagedData } from '../hooks/usePagedData'
import type { LoginLog } from '../types'
import { formatDateTime } from '../utils/date'

export default function AdminLoginLogsPage() {
  const { t } = useTranslation()
  const compact = useCompactLayout()
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [usernameInput, setUsernameInput] = useState('')
  const [usernameFilter, setUsernameFilter] = useState('')
  const [successFilter, setSuccessFilter] = useState<boolean | undefined>(undefined)
  const [expanded, setExpanded] = useState<readonly Key[]>([])

  const { items: logs, total, loading } = usePagedData(
    () => getLoginLogs({ page, limit: pageSize, username: usernameFilter || undefined, success: successFilter }),
    [page, pageSize, usernameFilter, successFilter],
    t('loginLogs.loadError'),
  )

  function changePage(next: number) {
    setExpanded([])
    setPage(next)
  }

  function search(username: string) {
    setUsernameFilter(username.trim())
    changePage(1)
  }

  const pagination = useListPagination(page, pageSize, total, (next, size) => {
    changePage(size === pageSize ? next : 1)
    setPageSize(size)
  }, false)

  const columns: ColumnsType<LoginLog> = [
    { title: t('loginLogs.time'), dataIndex: 'createdAt', width: compact ? 102 : 200, render: formatDateTime },
    { title: t('common.username'), dataIndex: 'username', width: compact ? undefined : 140, ellipsis: true },
    {
      title: t('loginLogs.result'),
      dataIndex: 'success',
      width: compact ? 106 : 100,
      render: (success: boolean, record) => {
        const result = success
          ? <Tag icon={<CheckCircleOutlined />} color="success">{t('loginLogs.success')}</Tag>
          : <Tag icon={<CloseCircleOutlined />} color="error">{t('loginLogs.failed')}</Tag>
        if (!compact) return result
        const open = expanded.includes(record.id)
        return (
          <button type="button" className="log-result" aria-expanded={open}>
            {result}
            <DownOutlined rotate={open ? 180 : 0} />
          </button>
        )
      },
    },
  ]
  if (!compact) {
    columns.push(
      { title: 'IP', dataIndex: 'ip', width: 160 },
      { title: 'User-Agent', dataIndex: 'userAgent', ellipsis: true },
    )
  }

  return (
    <>
      <SettingsActions />
      <div className="log-filters">
        <Input
          prefix={<SearchOutlined />}
          value={usernameInput}
          onChange={event => {
            setUsernameInput(event.target.value)
            if (!event.target.value) search('')
          }}
          placeholder={t('common.username')}
          enterKeyHint="search"
          allowClear
          onPressEnter={() => search(usernameInput)}
        />
        <Select
          style={{ width: 120 }}
          placeholder={t('loginLogs.resultPlaceholder')}
          allowClear
          onChange={(val: boolean | undefined) => { setSuccessFilter(val); changePage(1) }}
          options={[
            { value: true, label: t('loginLogs.success') },
            { value: false, label: t('loginLogs.failed') },
          ]}
        />
      </div>

      <Table
        rowKey="id"
        dataSource={logs}
        columns={columns}
        loading={loading}
        pagination={pagination}
        size={compact ? 'small' : 'large'}
        scroll={compact ? undefined : { x: 760 }}
        onRow={compact ? () => ({ className: 'row-clickable', style: { cursor: 'pointer' } }) : undefined}
        expandable={compact ? {
          showExpandColumn: false,
          expandRowByClick: true,
          expandedRowKeys: expanded,
          onExpandedRowsChange: setExpanded,
          expandedRowRender: record => (
            <dl className="log-details">
              <dt>IP</dt>
              <dd>{record.ip || '—'}</dd>
              <dt>User-Agent</dt>
              <dd>{record.userAgent || '—'}</dd>
            </dl>
          ),
        } : undefined}
      />
    </>
  )
}

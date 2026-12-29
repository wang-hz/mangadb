import { CloseOutlined } from '@ant-design/icons'
import { Button, ConfigProvider, Drawer, theme } from 'antd'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useReducedMotion } from './turnStyle'
import './reader.css'

interface ReaderSheetProps {
  title: string
  open: boolean
  onClose: () => void
  children: ReactNode
}

export function ReaderSheet({ title, open, onClose, children }: ReaderSheetProps) {
  const { t } = useTranslation()
  const reduced = useReducedMotion()

  return (
    <ConfigProvider theme={{ algorithm: theme.darkAlgorithm, token: { motion: !reduced } }}>
      <Drawer
        title={title}
        placement="bottom"
        height="auto"
        rootClassName="reader-sheet"
        open={open}
        onClose={onClose}
        closable={false}
        extra={<Button shape="circle" type="text" aria-label={t('reader.close')} icon={<CloseOutlined />} onClick={onClose} />}
      >
        {children}
      </Drawer>
    </ConfigProvider>
  )
}

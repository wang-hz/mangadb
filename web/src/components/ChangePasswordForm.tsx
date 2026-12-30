import { Button, Form, Input, Space, message } from 'antd'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { changePassword } from '../api/auth'

interface Props {
  showCancel?: boolean
  onClose: () => void
  targetUuid: string
  isSelf: boolean
}

export default function ChangePasswordForm({ showCancel, onClose, targetUuid, isSelf }: Props) {
  const { t } = useTranslation()
  const [form] = Form.useForm()
  const [submitting, setSubmitting] = useState(false)

  async function handleOk(values: { currentPassword?: string; newPassword: string }) {
    setSubmitting(true)
    try {
      await changePassword(targetUuid, values.newPassword, isSelf ? values.currentPassword : undefined)
      message.success(t('changePw.success'))
      form.resetFields()
      onClose()
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : ''
      if (msg.includes('401') || msg.toLowerCase().includes('incorrect')) {
        message.error(t('changePw.wrongCurrent'))
      } else {
        message.error(t('changePw.error'))
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Form form={form} layout="vertical" onFinish={handleOk}>
      {isSelf && (
        <Form.Item name="currentPassword" label={t('changePw.current')} rules={[{ required: true, message: t('changePw.currentRequired') }]}>
          <Input.Password autoFocus />
        </Form.Item>
      )}
      <Form.Item
        name="newPassword"
        label={t('changePw.new')}
        rules={[{ required: true, message: t('changePw.newRequired') }, { min: 8, message: t('common.passwordMinLength') }]}
      >
        <Input.Password autoFocus={!isSelf} />
      </Form.Item>
      <Form.Item
        name="confirm"
        label={t('changePw.confirmNew')}
        dependencies={['newPassword']}
        rules={[
          { required: true, message: t('changePw.confirmRequired') },
          ({ getFieldValue }) => ({
            validator(_, value) {
              if (!value || getFieldValue('newPassword') === value) return Promise.resolve()
              return Promise.reject(new Error(t('common.passwordMismatch')))
            },
          }),
        ]}
      >
        <Input.Password />
      </Form.Item>
      <Space style={{ display: 'flex', justifyContent: 'flex-end' }}>
        {showCancel && <Button onClick={onClose}>{t('common.cancel')}</Button>}
        <Button loading={submitting} type="primary" htmlType="submit">{t('changePw.ok')}</Button>
      </Space>
    </Form>
  )
}

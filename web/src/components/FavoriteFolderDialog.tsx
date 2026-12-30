import { DeleteOutlined, EditOutlined, FolderOutlined, PlusOutlined } from '@ant-design/icons'
import { Button, Checkbox, Flex, Input, message, Modal, Popconfirm, Typography } from 'antd'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { FavoriteFolder } from '../api/favorites'
import { RequestError } from '../api/request'
import { useFavorites } from '../favorites/FavoritesProvider'
import { formatDateTime } from '../utils/date'

type Props = { onClose: () => void } & (
  | { mangaUuid: string; onFilter?: never }
  | { mangaUuid?: never; onFilter: (uuid?: string) => void }
)

export default function FavoriteFolderDialog({ mangaUuid, onFilter, onClose }: Props) {
  const { t } = useTranslation()
  const { folders, setFavorite, editFolder, removeFolder } = useFavorites()
  const [changes, setChanges] = useState<Record<string, boolean>>({})
  const selected = folders.filter(folder => changes[folder.uuid] ?? (mangaUuid && folder.mangaUuids.includes(mangaUuid)))
    .map(folder => folder.uuid)
  const [editing, setEditing] = useState<FavoriteFolder>()
  const [name, setName] = useState(folders.length ? '' : 'Default')
  const [busy, setBusy] = useState(false)
  const wasFavorite = mangaUuid && folders.some(folder => folder.mangaUuids.includes(mangaUuid))

  const run = async (action: () => Promise<void>) => {
    if (busy) return
    setBusy(true)
    try {
      await action()
    } catch (error) {
      message.error(t(error instanceof RequestError && error.status === 409 ? 'folder.duplicate' : 'favorite.saveError'))
    } finally {
      setBusy(false)
    }
  }

  const startEditing = (folder?: FavoriteFolder) => {
    setEditing(folder)
    setName(folder?.name ?? '')
  }

  const saveName = () => {
    if (!name.trim()) return
    void run(async () => {
      const uuid = await editFolder(name.trim(), editing?.uuid)
      if (mangaUuid && !editing) setChanges(current => ({ ...current, [uuid]: true }))
      startEditing()
    })
  }

  const filter = (uuid?: string) => {
    onFilter?.(uuid)
    onClose()
  }

  return (
    <Modal
      open
      title={t(mangaUuid ? 'folder.choose' : 'folder.manage')}
      onCancel={onClose}
      closable={!busy}
      maskClosable={!busy}
      keyboard={!busy}
      footer={mangaUuid ? undefined : null}
      cancelText={t('common.cancel')}
      cancelButtonProps={{ disabled: busy }}
      okText={t(wasFavorite && !selected.length ? 'favorite.remove' : 'common.save')}
      okButtonProps={{ disabled: busy || (!wasFavorite && !selected.length), danger: Boolean(wasFavorite && !selected.length) }}
      onOk={() => mangaUuid && run(async () => {
        await setFavorite('manga', mangaUuid, selected.length > 0, selected)
        onClose()
      })}
    >
      <Flex vertical gap={12}>
        {onFilter && <Button block onClick={() => filter()}>{t('folder.all')}</Button>}
        <div className="favorite-folder-list" style={{ maxHeight: '45vh', overflowY: 'auto' }}>
          {folders.map(folder => (
            <Flex key={folder.uuid} gap={8} align="center" style={{ padding: '10px 0', borderBottom: '1px solid #f0f0f0' }}>
              {mangaUuid ? (
                <Checkbox
                  style={{ width: '100%', overflowWrap: 'anywhere' }}
                  checked={selected.includes(folder.uuid)}
                  disabled={busy}
                  onChange={e => setChanges({ ...changes, [folder.uuid]: e.target.checked })}
                >
                  {folder.name} ({folder.mangaUuids.length})
                </Checkbox>
              ) : (
                <>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <Button type="link" icon={<FolderOutlined />} onClick={() => filter(folder.uuid)}
                      style={{ padding: 0, maxWidth: '100%' }} disabled={busy}>
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{folder.name}</span>
                      <span>({folder.mangaUuids.length})</span>
                    </Button>
                    <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>
                      {t('common.createAt')} {formatDateTime(folder.createdAt)}<br />
                      {t('common.updateAt')} {formatDateTime(folder.updatedAt)}
                    </Typography.Text>
                  </div>
                  <Button type="text" aria-label={t('folder.rename')} title={t('folder.rename')} icon={<EditOutlined />}
                    disabled={busy} onClick={() => startEditing(folder)} />
                  <Popconfirm
                    title={t('folder.delete', { name: folder.name })}
                    description={t('folder.deleteHint')}
                    styles={{ root: { maxWidth: 'min(360px, 92vw)', overflowWrap: 'anywhere' } }}
                    okText={t('common.delete')}
                    okButtonProps={{ danger: true }}
                    cancelText={t('common.cancel')}
                    onConfirm={() => run(async () => {
                      await removeFolder(folder.uuid)
                      if (editing?.uuid === folder.uuid) startEditing()
                    })}
                  >
                    <Button danger type="text" aria-label={t('common.delete')} title={t('common.delete')}
                      icon={<DeleteOutlined />} disabled={busy} />
                  </Popconfirm>
                </>
              )}
            </Flex>
          ))}
        </div>
        <Flex gap={8}>
          <Input
            aria-label={t('folder.name')}
            placeholder={t('folder.name')}
            maxLength={100}
            value={name}
            disabled={busy}
            onChange={event => setName(event.target.value)}
            onPressEnter={saveName}
          />
          {editing && <Button disabled={busy} onClick={() => startEditing()}>{t('common.cancel')}</Button>}
          <Button
            aria-label={t(editing ? 'folder.rename' : 'folder.new')}
            icon={editing ? undefined : <PlusOutlined />}
            type={mangaUuid && folders.length ? 'default' : 'primary'}
            onClick={saveName}
            disabled={busy || !name.trim()}
          >
            {t(editing ? 'folder.rename' : 'folder.new')}
          </Button>
        </Flex>
      </Flex>
    </Modal>
  )
}

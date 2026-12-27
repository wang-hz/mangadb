import { Ionicons } from '@expo/vector-icons'
import { useState } from 'react'
import {
  Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native'
import { ApiError } from '@/api/client'
import type { FavoriteFolder } from '@/api/favorites'
import { PrimaryButton } from '@/components/PrimaryButton'
import { useFavorites } from '@/hooks/useFavorites'
import { colors } from '@/theme/colors'

type Props = { onClose: () => void } & (
  | { mangaUuid: string; onFilter?: never }
  | { mangaUuid?: never; onFilter: (uuid?: string) => void }
)

export function FavoriteFolderDialog({ mangaUuid, onFilter, onClose }: Props) {
  const { folders = [], setFavorite, saveFolder, deleteFolder, isFavorite } = useFavorites()
  const [changes, setChanges] = useState<Record<string, boolean>>({})
  const [editing, setEditing] = useState<FavoriteFolder>()
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const selected = folders.filter(folder => changes[folder.uuid] ?? (mangaUuid && folder.mangaUuids.includes(mangaUuid)))
    .map(folder => folder.uuid)
  const favorite = mangaUuid && isFavorite('manga', mangaUuid)
  const saveLabel = !selected.length && favorite ? '取消收藏' : folders.length ? '保存' : '收藏到 Default'

  const run = async (action: () => Promise<void>) => {
    if (busy) return
    setBusy(true)
    try {
      await action()
    } catch (error) {
      Alert.alert('无法更新收藏', error instanceof ApiError && error.status === 409
        ? '已有同名收藏夹。' : '请检查网络连接和本机存储后重试。')
    } finally {
      setBusy(false)
    }
  }

  const edit = (folder?: FavoriteFolder) => {
    setEditing(folder)
    setName(folder?.name ?? '')
  }

  const submitName = () => {
    if (!name.trim()) return
    void run(async () => {
      const uuid = await saveFolder(name.trim(), editing?.uuid)
      if (mangaUuid && !editing) setChanges(current => ({ ...current, [uuid]: true }))
      edit()
    })
  }

  const remove = (folder: FavoriteFolder) => {
    Alert.alert(`删除“${folder.name}”？`, '仅移除此夹中的收藏，不会删除漫画或影响其他收藏夹。', [
      { text: '取消', style: 'cancel' },
      { text: '删除', style: 'destructive', onPress: () => {
        void run(async () => {
          await deleteFolder(folder.uuid)
          if (editing?.uuid === folder.uuid) edit()
        })
      } },
    ])
  }

  const filter = (uuid?: string) => {
    onFilter?.(uuid)
    onClose()
  }

  const save = () => {
    if (!mangaUuid) return
    void run(async () => {
      if (!folders.length && !favorite) await setFavorite('manga', mangaUuid, true)
      else await setFavorite('manga', mangaUuid, selected.length > 0, selected)
      onClose()
    })
  }

  return (
    <Modal transparent animationType="fade" onRequestClose={() => { if (!busy) onClose() }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.overlay}>
        <View style={styles.panel}>
          <View style={styles.row}>
            <Text style={styles.title}>{mangaUuid ? '选择收藏夹（可多选）' : '收藏夹'}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="关闭" disabled={busy} onPress={onClose} style={styles.icon}>
              <Ionicons name="close" size={24} color={colors.muted} />
            </Pressable>
          </View>
          {onFilter && (
            <PrimaryButton variant="secondary" disabled={busy} onPress={() => filter()}>全部收藏</PrimaryButton>
          )}
          <ScrollView keyboardShouldPersistTaps="handled" style={styles.list}>
            {folders.map(folder => {
              const checked = selected.includes(folder.uuid)
              return (
                <View key={folder.uuid} style={[styles.row, styles.item]}>
                  <Pressable
                    accessibilityRole={mangaUuid ? 'checkbox' : 'button'}
                    accessibilityState={mangaUuid ? { checked } : undefined}
                    accessibilityLabel={folder.name}
                    disabled={busy}
                    onPress={() => mangaUuid
                      ? setChanges({ ...changes, [folder.uuid]: !checked }) : filter(folder.uuid)}
                    style={[styles.row, styles.name]}
                  >
                    <Ionicons
                      color={colors.brand} size={22}
                      name={mangaUuid ? (checked ? 'checkbox' : 'square-outline') : 'folder-outline'}
                    />
                    <View style={styles.description}>
                      <Text style={styles.label}>{folder.name} ({folder.mangaUuids.length})</Text>
                      {onFilter && (
                        <>
                          <Text style={styles.date}>创建时间 {new Date(folder.createdAt).toLocaleString()}</Text>
                          <Text style={styles.date}>更新时间 {new Date(folder.updatedAt).toLocaleString()}</Text>
                        </>
                      )}
                    </View>
                  </Pressable>
                  {onFilter && (
                    <>
                      <Pressable accessibilityRole="button" accessibilityLabel={`重命名 ${folder.name}`}
                        disabled={busy} style={styles.icon} onPress={() => edit(folder)}>
                        <Ionicons name="pencil-outline" size={18} color={colors.text} />
                      </Pressable>
                      <Pressable accessibilityRole="button" accessibilityLabel={`删除 ${folder.name}`}
                        disabled={busy} style={styles.icon} onPress={() => remove(folder)}>
                        <Ionicons name="trash-outline" size={18} color={colors.danger} />
                      </Pressable>
                    </>
                  )}
                </View>
              )
            })}
          </ScrollView>
          <View style={styles.row}>
            <TextInput
              accessibilityLabel="收藏夹名称" placeholder="收藏夹名称" maxLength={100}
              value={name} onChangeText={setName} editable={!busy}
              onSubmitEditing={submitName} style={styles.input}
            />
            {editing && (
              <Pressable accessibilityRole="button" disabled={busy} onPress={() => edit()} style={styles.icon}>
                <Text style={styles.date}>取消</Text>
              </Pressable>
            )}
            <Pressable accessibilityRole="button" disabled={busy || !name.trim()} onPress={submitName} style={styles.action}>
              <Text style={[styles.link, (busy || !name.trim()) && styles.disabled]}>{editing ? '重命名' : '新建收藏夹'}</Text>
            </Pressable>
          </View>
          {mangaUuid && (
            <PrimaryButton onPress={save} disabled={busy || (folders.length > 0 && !selected.length && !favorite)}>
              {saveLabel}
            </PrimaryButton>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  )
}

const styles = StyleSheet.create({
  overlay: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.45)' },
  panel: { width: '92%', maxWidth: 500, maxHeight: '88%', padding: 16, gap: 12, backgroundColor: colors.surface, borderRadius: 16 },
  row: { flexDirection: 'row', alignItems: 'center' },
  title: { flex: 1, fontSize: 18, fontWeight: '700', color: colors.text },
  list: { flexGrow: 0, flexShrink: 1 },
  item: { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.border, paddingVertical: 6 },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  name: { flex: 1, gap: 10, minHeight: 44 },
  description: { flex: 1, gap: 4 },
  label: { fontSize: 15, fontWeight: '600', color: colors.text },
  date: { fontSize: 12, color: colors.muted },
  input: { flex: 1, minHeight: 44, paddingHorizontal: 12, borderRadius: 10, borderColor: colors.border, borderWidth: 1, color: colors.text },
  action: { minHeight: 44, justifyContent: 'center', paddingLeft: 12 },
  link: { color: colors.brand, fontWeight: '600' },
  disabled: { color: colors.muted },
})

import { Ionicons } from '@expo/vector-icons'
import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { FavoriteFolderDialog } from '@/components/FavoriteFolderDialog'
import { useFavorites } from '@/hooks/useFavorites'
import { colors } from '@/theme/colors'

interface Props {
  active: boolean
  onToggle: () => void
  folderName?: string
  onFilterFolder?: (uuid?: string) => void
}

export function FavoriteFilter({ active, onToggle, folderName, onFilterFolder }: Props) {
  const { pending, supported, folders } = useFavorites()
  const [open, setOpen] = useState(false)
  const disabled = supported !== true
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected: active, disabled }}
        disabled={disabled}
        onPress={onToggle}
        style={[styles.chip, active ? styles.active : null, disabled ? styles.disabled : null]}
      >
        <Ionicons color={active ? '#ffffff' : colors.muted} name={active ? 'heart' : 'heart-outline'} size={16} />
        <Text style={[styles.label, active ? styles.activeLabel : null]}>仅看收藏</Text>
      </Pressable>
      {onFilterFolder && folders && !disabled && (
        <Pressable
          accessibilityRole="button"
          onPress={() => setOpen(true)}
          style={[styles.chip, styles.folder]}
        >
          <Ionicons color={colors.brand} name="folder-outline" size={16} />
          <Text numberOfLines={1} style={styles.folderName}>{folderName ?? '收藏夹'}</Text>
        </Pressable>
      )}
      {open && onFilterFolder && <FavoriteFolderDialog onClose={() => setOpen(false)} onFilter={onFilterFolder} />}
      {supported === false
        ? <Text style={styles.status}>升级服务器后可筛选收藏</Text>
        : pending
          ? <Text accessibilityLiveRegion="polite" style={styles.status}>有收藏待同步</Text>
          : null}
    </View>
  )
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    borderRadius: 999,
    backgroundColor: '#e9edf3',
  },
  folder: { maxWidth: '65%', backgroundColor: '#e8f2ff' },
  folderName: { flexShrink: 1, color: colors.brand, fontSize: 13, fontWeight: '600' },
  active: {
    backgroundColor: colors.brand,
  },
  disabled: {
    opacity: 0.6,
  },
  label: {
    color: colors.muted,
    fontSize: 13,
    fontWeight: '600',
  },
  activeLabel: {
    color: '#ffffff',
  },
  status: {
    color: colors.muted,
    fontSize: 12,
  },
})

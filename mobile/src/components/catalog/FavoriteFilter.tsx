import { Ionicons } from '@expo/vector-icons'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useFavorites } from '@/hooks/useFavorites'
import { colors } from '@/theme/colors'

export function FavoriteFilter({ active, onToggle }: { active: boolean; onToggle: () => void }) {
  const { pending, supported } = useFavorites()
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

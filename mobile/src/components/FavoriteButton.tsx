import { Ionicons } from '@expo/vector-icons'
import { useState } from 'react'
import { Alert, Pressable, StyleSheet, Text } from 'react-native'
import { FavoriteFolderDialog } from '@/components/FavoriteFolderDialog'
import { useFavorites } from '@/hooks/useFavorites'
import { colors } from '@/theme/colors'

interface FavoriteButtonProps {
  kind: 'manga' | 'tag'
  uuid: string
  name: string
  variant?: 'cover' | 'header' | 'inline' | 'label'
}

const activeColor = '#be185d'

export function FavoriteButton({ kind, uuid, name, variant = 'inline' }: FavoriteButtonProps) {
  const favorites = useFavorites()
  const [saving, setSaving] = useState(false)
  const [choosing, setChoosing] = useState(false)
  const hasFolders = kind === 'manga' && favorites.folders !== undefined && favorites.supported === true
  const favorite = favorites.isFavorite(kind, uuid)
  const disabled = !favorites.loaded || saving
  const label = favorite ? (hasFolders ? '编辑收藏' : '取消收藏') : '收藏'

  const toggle = async () => {
    setSaving(true)
    try {
      await favorites.setFavorite(kind, uuid, !favorite)
    } catch {
      Alert.alert('无法更新收藏', '请检查本机存储后重试。')
    } finally {
      setSaving(false)
    }
  }

  const button = (
    <Pressable
      accessibilityLabel={`${label} ${name}`}
      accessibilityRole="button"
      accessibilityState={{ selected: favorite, disabled }}
      disabled={disabled}
      onPress={() => {
        if (hasFolders) setChoosing(true)
        else void toggle()
      }}
      style={({ pressed }) => [
        styles.button,
        styles[variant],
        variant === 'cover' && favorite ? styles.coverActive : null,
        pressed || disabled ? styles.dimmed : null,
      ]}
    >
      <Ionicons
        color={variant === 'header'
          ? favorite ? '#f9a8d4' : '#ffffff'
          : variant === 'cover' ? '#ffffff' : favorite ? activeColor : colors.muted}
        name={favorite ? 'heart' : 'heart-outline'}
        size={20}
      />
      {variant === 'label'
        ? <Text style={[styles.text, favorite ? styles.textActive : null]}>{favorite ? '已收藏' : '收藏'}</Text>
        : null}
    </Pressable>
  )
  return (
    <>
      {button}
      {choosing && <FavoriteFolderDialog mangaUuid={uuid} onClose={() => setChoosing(false)} />}
    </>
  )
}

const styles = StyleSheet.create({
  button: {
    minHeight: 44,
    minWidth: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cover: {
    position: 'absolute',
    zIndex: 2,
    top: 5,
    left: 5,
    borderRadius: 22,
    backgroundColor: 'rgba(0,0,0,0.68)',
  },
  coverActive: {
    backgroundColor: activeColor,
  },
  header: {
    borderRadius: 22,
  },
  inline: {
    borderRadius: 22,
  },
  label: {
    flexDirection: 'row',
    gap: 7,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.surface,
  },
  dimmed: {
    opacity: 0.65,
  },
  text: {
    color: colors.muted,
    fontSize: 14,
    fontWeight: '700',
  },
  textActive: {
    color: activeColor,
  },
})

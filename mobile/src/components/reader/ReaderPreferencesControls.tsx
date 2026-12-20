import { Ionicons } from '@expo/vector-icons'
import { useState } from 'react'
import {
  Alert,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native'
import { useReaderPreferences } from '@/providers/ReaderPreferencesContext'
import type { ReaderPreferences } from '@/storage/readerPreferences'
import { colors } from '@/theme/colors'
import type { ReaderMode } from '@/utils/reader'
import {
  modePatch, PAGE_ANIMATIONS, PAGE_ANIMATION_DURATIONS, READING_OPTIONS,
  type PageAnimation, type PageAnimationDuration,
} from '@/utils/readerLayout'
import { PageTurnPreview } from './PageTurnPreview'
import { readerChrome } from './readerChrome'

const modeLabels = {
  horizontalPages: { label: '横向翻页', icon: 'swap-horizontal-outline' },
  verticalPages: { label: '竖向翻页', icon: 'swap-vertical-outline' },
  verticalScroll: { label: '纵向滚动', icon: 'reorder-four-outline' },
  horizontalScroll: { label: '横向滚动', icon: 'albums-outline' },
} as const

const animationLabels: Record<PageAnimation, string> = {
  none: '无动画', slide: '平移', cover: '覆盖', reveal: '揭开', fade: '淡入淡出',
}
const speedLabels: Record<PageAnimationDuration, string> = {
  150: '快速', 250: '标准', 400: '舒缓',
}

interface ReaderPreferencesControlsProps {
  currentMode?: ReaderMode
  dark?: boolean
  onDefaultModeChange?: (mode: ReaderMode) => void
}

export function ReaderPreferencesControls({
  dark = false,
  currentMode,
  onDefaultModeChange,
}: ReaderPreferencesControlsProps) {
  const { preferences, status, updatePreferences } = useReaderPreferences()
  const [pending, setPending] = useState(false)
  const palette = dark ? darkPalette : lightPalette

  const mode = currentMode ?? preferences.defaultMode
  const paged = mode === 'paged'
  const axis = paged ? preferences.pagedAxis : preferences.scrollAxis
  const directionKey = paged ? 'pagedDirection' : 'scrollDirection'
  const showDirection = axis === 'horizontal' || (paged && preferences.pagedLayout !== 'single')

  const save = async (patch: Partial<ReaderPreferences>) => {
    if (pending) return
    setPending(true)
    const nextMode = patch.defaultMode !== mode ? patch.defaultMode : undefined
    if (nextMode) onDefaultModeChange?.(nextMode)
    try {
      await updatePreferences(patch)
    } catch {
      if (nextMode) onDefaultModeChange?.(mode)
      Alert.alert('无法保存阅读设置', '设置已恢复，请检查本机存储后重试。')
    } finally {
      setPending(false)
    }
  }

  const update = <Key extends keyof ReaderPreferences>(key: Key, value: ReaderPreferences[Key]) => {
    if (preferences[key] !== value) void save({ [key]: value })
  }

  const disabled = status === 'loading' || pending

  return (
    <View accessibilityLabel="阅读设置" style={styles.root}>
      <Text style={[styles.help, { color: palette.muted }]}>
        设置保存在本机，所有账号共用。续读时沿用上次的翻页或滚动模式，方向和布局使用本机设置。
      </Text>
      <Text accessibilityRole="header" style={[styles.groupTitle, { color: palette.muted }]}>阅读方式</Text>
      <View accessibilityLabel="阅读模式" accessibilityRole="radiogroup" style={styles.modeGrid}>
        {READING_OPTIONS.map(option => {
          const { label, icon } = modeLabels[option.id]
          const selected = mode === option.mode && axis === option.axis
          const color = selected ? palette.activeText : palette.text
          return (
            <Pressable
              key={option.id}
              accessibilityLabel={label}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected, disabled }}
              disabled={disabled}
              onPress={() => {
                if (!selected) void save(modePatch(option.mode, option.axis))
              }}
              style={[styles.modeTile, {
                backgroundColor: selected ? palette.active : palette.inactive,
                borderColor: selected ? palette.activeText : palette.border,
              }]}
            >
              <Ionicons color={color} name={icon} size={20} />
              <Text style={[styles.segmentText, { color }]}>{label}</Text>
              {selected ? <Ionicons color={color} name="checkmark" size={15} /> : null}
            </Pressable>
          )
        })}
      </View>

      {showDirection ? (
        <PreferenceRow label={axis === 'vertical' ? '双页顺序' : '阅读方向'} palette={palette}>
          <SegmentedControl
            disabled={disabled}
            onChange={value => update(directionKey, value)}
            options={[
              { label: '从左到右', value: 'ltr' },
              { label: '从右到左', value: 'rtl' },
            ]}
            palette={palette}
            value={preferences[directionKey]}
          />
        </PreferenceRow>
      ) : null}

      <Text accessibilityRole="header" style={[styles.groupTitle, { color: palette.muted }]}>画面</Text>
      {paged ? (
        <>
          <PreferenceRow label="页面布局" palette={palette}>
            <SegmentedControl
              disabled={disabled}
              onChange={value => update('pagedLayout', value)}
              options={[
                { label: '单页', value: 'single' },
                { label: '双页', value: 'double' },
                { label: '自动', value: 'auto' },
              ]}
              palette={palette}
              value={preferences.pagedLayout}
            />
            {preferences.pagedLayout === 'auto' ? (
              <Text style={[styles.help, { color: palette.muted }]}>横屏时并排显示两页，竖屏时显示单页。</Text>
            ) : null}
          </PreferenceRow>
          {preferences.pagedLayout !== 'single' ? (
            <View style={styles.switchRow}>
              <Text style={[styles.label, { color: palette.text }]}>首张单独显示</Text>
              <Switch
                accessibilityLabel="首张单独显示"
                disabled={disabled}
                onValueChange={value => update('firstPageAlone', value)}
                trackColor={{ false: palette.track, true: colors.brand }}
                value={preferences.firstPageAlone}
              />
            </View>
          ) : null}
          <PreferenceRow label="翻页图片显示" palette={palette}>
            <SegmentedControl
              disabled={disabled}
              onChange={value => update('pagedFit', value)}
              options={[
                { label: '完整显示', value: 'contain' },
                { label: '铺满屏幕', value: 'cover' },
              ]}
              palette={palette}
              value={preferences.pagedFit}
            />
          </PreferenceRow>
          <PreferenceRow label="翻页动画" palette={palette}>
            {status === 'ready' ? (
              <PageTurnPreview
                effect={preferences.pageAnimation}
                duration={preferences.pageAnimationDuration}
                vertical={axis === 'vertical'}
                rtl={axis === 'horizontal' && preferences.pagedDirection === 'rtl'}
                palette={palette}
              />
            ) : null}
            <SegmentedControl
              label="翻页动画"
              disabled={disabled}
              onChange={value => update('pageAnimation', value)}
              options={PAGE_ANIMATIONS.map(value => ({ value, label: animationLabels[value] }))}
              palette={palette}
              value={preferences.pageAnimation}
            />
          </PreferenceRow>
          {preferences.pageAnimation !== 'none' ? (
            <PreferenceRow label="动画速度" palette={palette}>
              <SegmentedControl
                label="动画速度"
                disabled={disabled}
                onChange={value => update('pageAnimationDuration', value)}
                options={PAGE_ANIMATION_DURATIONS.map(value => ({ value, label: speedLabels[value] }))}
                palette={palette}
                value={preferences.pageAnimationDuration}
              />
            </PreferenceRow>
          ) : null}
        </>
      ) : (
        <>
          <PreferenceRow label={axis === 'vertical' ? '阅读宽度' : '阅读高度'} palette={palette}>
            <SegmentedControl
              disabled={disabled}
              onChange={value => update('scrollSize', value)}
              options={[
                { label: '默认', value: 'default' },
                { label: '窄', value: 'narrow' },
                { label: '宽', value: 'wide' },
                { label: '铺满', value: 'full' },
              ]}
              palette={palette}
              value={preferences.scrollSize}
            />
          </PreferenceRow>
          <PreferenceRow label="滚动页间距" palette={palette}>
            <SegmentedControl
              disabled={disabled}
              onChange={value => update('scrollGap', value)}
              options={[
                { label: '无', value: 0 },
                { label: '小', value: 8 },
                { label: '大', value: 16 },
              ]}
              palette={palette}
              value={preferences.scrollGap}
            />
          </PreferenceRow>
        </>
      )}

      <Text accessibilityRole="header" style={[styles.groupTitle, { color: palette.muted }]}>交互</Text>
      <PreferenceRow label="控制栏自动隐藏" palette={palette}>
        <SegmentedControl
          disabled={disabled}
          onChange={value => { void update('controlsAutoHideMs', value) }}
          options={[
            { label: '3 秒', value: 3000 },
            { label: '5 秒', value: 5000 },
            { label: '不隐藏', value: null },
          ]}
          palette={palette}
          value={preferences.controlsAutoHideMs}
        />
      </PreferenceRow>

      <PreferenceRow label="双击缩放" palette={palette}>
        <SegmentedControl
          disabled={disabled}
          onChange={value => { void update('doubleTapZoomScale', value) }}
          options={[
            { label: '关闭', value: null },
            { label: '2 倍', value: 2 },
            { label: '3 倍', value: 3 },
          ]}
          palette={palette}
          value={preferences.doubleTapZoomScale}
        />
      </PreferenceRow>

      <View style={styles.switchRow}>
        <View style={styles.switchCopy}>
          <Text style={[styles.label, { color: palette.text }]}>阅读时保持屏幕常亮</Text>
          <Text style={[styles.help, { color: palette.muted }]}>仅在阅读器打开期间生效</Text>
        </View>
        <Switch
          accessibilityLabel="阅读时保持屏幕常亮"
          disabled={disabled}
          onValueChange={value => { void update('keepAwake', value) }}
          trackColor={{ false: palette.track, true: colors.brand }}
          value={preferences.keepAwake}
        />
      </View>
    </View>
  )
}

interface Palette {
  text: string
  muted: string
  border: string
  inactive: string
  active: string
  activeText: string
  track: string
}

function PreferenceRow({
  label,
  palette,
  children,
}: {
  label: string
  palette: Palette
  children: React.ReactNode
}) {
  return (
    <View style={styles.row}>
      <Text style={[styles.label, { color: palette.text }]}>{label}</Text>
      {children}
    </View>
  )
}

function SegmentedControl<Value extends string | number | null>({
  label,
  value,
  options,
  palette,
  disabled,
  onChange,
}: {
  label?: string
  value: Value
  options: Array<{ label: string; value: Value }>
  palette: Palette
  disabled: boolean
  onChange: (value: Value) => void
}) {
  const wrap = options.length > 4
  return (
    <View
      accessibilityLabel={label}
      accessibilityRole="radiogroup"
      style={[styles.segments, wrap && styles.wrap, { backgroundColor: palette.inactive, borderColor: palette.border }]}
    >
      {options.map(option => {
        const selected = option.value === value
        return (
          <Pressable
            accessibilityLabel={option.label}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected, disabled }}
            disabled={disabled}
            key={`${option.label}:${String(option.value)}`}
            onPress={() => onChange(option.value)}
            style={[styles.segment, wrap && styles.wrappedSegment, selected ? { backgroundColor: palette.active } : null]}
          >
            <Text style={[
              styles.segmentText,
              { color: selected ? palette.activeText : palette.muted },
            ]}>
              {option.label}
            </Text>
          </Pressable>
        )
      })}
    </View>
  )
}

const lightPalette: Palette = {
  text: colors.text,
  muted: colors.muted,
  border: colors.border,
  inactive: '#f3f4f6',
  active: '#ffffff',
  activeText: colors.brand,
  track: '#d1d5db',
}

const darkPalette: Palette = {
  text: '#ffffff',
  muted: '#b8bcc5',
  border: readerChrome.border,
  inactive: readerChrome.raised,
  active: '#ffffff',
  activeText: '#111827',
  track: '#555b66',
}

const styles = StyleSheet.create({
  groupTitle: { fontSize: 12, fontWeight: '700', marginTop: 6 },
  root: {
    gap: 18,
  },
  row: {
    gap: 9,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
  },
  help: {
    fontSize: 12,
    lineHeight: 17,
  },
  modeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  modeTile: {
    flexBasis: '47%',
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 54,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  segments: {
    minHeight: 42,
    flexDirection: 'row',
    padding: 3,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
  },
  wrap: { flexWrap: 'wrap', rowGap: 3 },
  wrappedSegment: { flexBasis: '30%' },
  segment: {
    minWidth: 0,
    minHeight: 44,
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderRadius: 7,
  },
  segmentText: {
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },
  switchRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 16,
  },
  switchCopy: {
    flex: 1,
    gap: 3,
  },
})

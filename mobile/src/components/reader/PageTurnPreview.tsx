import { Ionicons } from '@expo/vector-icons'
import { useCallback, useEffect, useRef } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useSharedValue, withTiming } from 'react-native-reanimated'
import type { PageAnimation, PageAnimationDuration } from '@/utils/readerLayout'
import { pageTiming, usePageMotionReduced } from './pageMotion'
import { PageTurnLayer } from './PageTurnLayer'

interface PageTurnPreviewProps {
  effect: PageAnimation
  duration: PageAnimationDuration
  vertical: boolean
  rtl: boolean
  palette: { inactive: string; border: string; text: string; muted: string }
}

const WIDTH = 132
const HEIGHT = 84

export function PageTurnPreview({ effect, duration, vertical, rtl, palette }: PageTurnPreviewProps) {
  const reducedMotion = usePageMotionReduced()
  const instant = reducedMotion || effect === 'none'
  const origin = useSharedValue(0)
  const position = useSharedValue(0)
  const previous = useRef({ effect, duration })

  const replay = useCallback(() => {
    if (instant) {
      position.value = position.value < 0.5 ? 1 : 0
      return
    }
    position.value = 0
    position.value = withTiming(1, pageTiming(duration))
  }, [duration, instant, position])

  useEffect(() => {
    if (reducedMotion) position.value = Math.round(position.value)
  }, [reducedMotion, position])

  useEffect(() => {
    if (previous.current.effect === effect && previous.current.duration === duration) return
    previous.current = { effect, duration }
    replay()
  }, [effect, duration, replay])

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={instant ? '切换示例页' : '重播翻页动画'}
        onPress={replay}
        style={[styles.preview, { backgroundColor: palette.inactive, borderColor: palette.border }]}
      >
        <View style={styles.viewport} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {[0, 1].map(index => (
            <PageTurnLayer
              key={index}
              index={index}
              active={false}
              origin={origin}
              position={position}
              extent={vertical ? HEIGHT : WIDTH}
              vertical={vertical}
              rtl={rtl}
              effect={instant ? 'none' : effect}
            >
              <SamplePage index={index} />
            </PageTurnLayer>
          ))}
        </View>
        <View style={styles.action}>
          <Ionicons color={palette.text} name={instant ? 'swap-horizontal' : 'refresh-outline'} size={19} />
          <Text style={[styles.caption, { color: palette.text }]}>{instant ? '点击切换' : '点击重播'}</Text>
        </View>
      </Pressable>
      {reducedMotion && effect !== 'none' ? (
        <Text style={[styles.hint, { color: palette.muted }]}>系统已开启减少动态效果，预览和阅读时将直接切页。</Text>
      ) : null}
    </>
  )
}

function SamplePage({ index }: { index: number }) {
  const ink = index === 0 ? '#203866' : '#693737'
  const sky = index === 0 ? '#99d6ff' : '#ffd376'
  return (
    <View style={styles.page}>
      <View style={[styles.sky, { backgroundColor: sky }]}>
        <View style={[styles.sun, { left: index === 0 ? 10 : 44 }]} />
        <View style={[styles.hill, { backgroundColor: ink, left: -16, opacity: 0.55 }]} />
        <View style={[styles.hill, { backgroundColor: ink, right: -13, top: 42 }]} />
      </View>
      <View style={[styles.numberPanel, { backgroundColor: ink }]}>
        <Text allowFontScaling={false} style={styles.number}>{index + 1}</Text>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  preview: {
    minHeight: HEIGHT + 20,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 10,
    gap: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
  },
  viewport: { width: WIDTH, height: HEIGHT, overflow: 'hidden', borderRadius: 4 },
  action: { alignItems: 'center', gap: 4 },
  caption: { fontSize: 12, fontWeight: '600' },
  hint: { fontSize: 12, lineHeight: 17 },
  page: { flex: 1, flexDirection: 'row', padding: 5, gap: 4, backgroundColor: '#fff9ed' },
  sky: { flex: 1, overflow: 'hidden' },
  sun: { position: 'absolute', top: 8, width: 22, height: 22, borderRadius: 11, backgroundColor: '#fff9ed' },
  hill: { position: 'absolute', top: 36, width: 62, height: 62, transform: [{ rotate: '45deg' }] },
  numberPanel: { width: 42, alignItems: 'center', justifyContent: 'center' },
  number: { fontSize: 34, fontWeight: '900', color: '#fff9ed' },
})

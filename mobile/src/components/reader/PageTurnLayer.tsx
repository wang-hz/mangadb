import type { PropsWithChildren } from 'react'
import { StyleSheet } from 'react-native'
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated'
import { colors } from '@/theme/colors'
import { turnFrame, type PageAnimation } from '@/utils/readerLayout'

interface PageTurnLayerProps extends PropsWithChildren {
  index: number
  active: boolean
  vertical: boolean
  rtl: boolean
  extent: number
  effect: PageAnimation
  origin: SharedValue<number>
  position: SharedValue<number>
}

// Coordinates are logical spread indices. Only the moving axis is mirrored in RTL.
export function PageTurnLayer({
  index, active, vertical, rtl, extent, effect, origin, position, children,
}: PageTurnLayerProps) {
  const transition = useAnimatedStyle(() => {
    const distance = position.value - origin.value
    const delta = Math.sign(distance)
    if (index !== origin.value && index !== origin.value + delta) {
      return { opacity: 0, zIndex: 0, transform: [], boxShadow: [] }
    }
    const side = (delta > 0) !== rtl ? 1 : -1
    const frame = turnFrame(effect, Math.abs(distance), side, index !== origin.value)
    const offset = extent * frame.offset
    return {
      opacity: frame.opacity,
      zIndex: frame.layer,
      transform: vertical ? [{ translateY: offset }] : [{ translateX: offset }],
      boxShadow: frame.shadow && distance !== 0 && Math.abs(distance) < 1
        ? [{ offsetX: 0, offsetY: 0, blurRadius: 16, color: `rgba(0,0,0,${frame.shadow})` }]
        : [],
    }
  })

  return (
    <Animated.View
      accessibilityElementsHidden={!active}
      importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}
      pointerEvents={active ? 'auto' : 'none'}
      style={[styles.spread, transition]}
    >
      {children}
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  spread: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: 'row',
    backgroundColor: colors.reader,
  },
})

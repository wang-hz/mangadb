import { Image, type ImageProps } from 'expo-image'
import { useCallback, useEffect, useState } from 'react'
import { PixelRatio, Pressable, StyleSheet, Text, View } from 'react-native'
import {
  Gesture, GestureDetector, type GestureStateManager, type GestureTouchEvent, type PanGesture,
} from 'react-native-gesture-handler'
import Animated, {
  runOnJS,
  useAnimatedReaction,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'

const MIN_SCALE = 1
const MAX_SCALE = 4
export const READER_IMAGE_TARGET_PIXEL_BUDGET = 8_000_000

interface ZoomableReaderImageProps extends Pick<
  ImageProps,
  | 'allowDownscaling'
  | 'cachePolicy'
  | 'contentFit'
  | 'contentPosition'
  | 'enforceEarlyResizing'
  | 'onError'
  | 'onLoad'
  | 'recyclingKey'
  | 'source'
> {
  accessibilityLabel: string
  width: number
  height: number
  gesturesEnabled: boolean
  pagePan?: PanGesture
  doubleTapScale: 2 | 3 | null
  onTap: (x: number, y: number) => void
  onZoomChange?: (zoomed: boolean) => void
  pixelScale?: number
  resetKey?: string | number
}

function clamp(value: number, minimum: number, maximum: number) {
  'worklet'
  return Math.min(maximum, Math.max(minimum, value))
}

function rejectMultiTouchTap(event: GestureTouchEvent, manager: GestureStateManager) {
  'worklet'
  if (event.numberOfTouches > 1) manager.fail()
}

export function ZoomableReaderImage({
  accessibilityLabel,
  width,
  height,
  gesturesEnabled,
  pagePan,
  doubleTapScale,
  onTap,
  onZoomChange,
  pixelScale = PixelRatio.get(),
  resetKey,
  ...imageProps
}: ZoomableReaderImageProps) {
  const [zoomed, setZoomed] = useState(false)
  const scale = useSharedValue(MIN_SCALE)
  const savedScale = useSharedValue(MIN_SCALE)
  const translateX = useSharedValue(0)
  const translateY = useSharedValue(0)
  const savedTranslateX = useSharedValue(0)
  const savedTranslateY = useSharedValue(0)
  const reduceMotion = useReducedMotion()
  const decodeLayout = readerImageDecodeLayout(width, height, pixelScale)

  const notifyZoomChange = useCallback((zoomed: boolean) => {
    setZoomed(zoomed)
    onZoomChange?.(zoomed)
  }, [onZoomChange])

  const reset = useCallback(() => {
    const duration = reduceMotion ? 0 : 180
    scale.value = withTiming(MIN_SCALE, { duration })
    savedScale.value = MIN_SCALE
    translateX.value = withTiming(0, { duration })
    translateY.value = withTiming(0, { duration })
    savedTranslateX.value = 0
    savedTranslateY.value = 0
    notifyZoomChange(false)
  }, [
    notifyZoomChange,
    reduceMotion,
    savedScale,
    savedTranslateX,
    savedTranslateY,
    scale,
    translateX,
    translateY,
  ])

  const zoomIn = useCallback(() => {
    const duration = reduceMotion ? 0 : 180
    const nextScale = doubleTapScale ?? 2
    scale.value = withTiming(nextScale, { duration })
    savedScale.value = nextScale
    notifyZoomChange(true)
  }, [doubleTapScale, notifyZoomChange, reduceMotion, savedScale, scale])

  useEffect(() => {
    reset()
    return () => onZoomChange?.(false)
  }, [imageProps.recyclingKey, width, height, resetKey])

  useAnimatedReaction(
    () => scale.value > MIN_SCALE + 0.01,
    (zoomed, wasZoomed) => {
      if (zoomed !== wasZoomed) runOnJS(notifyZoomChange)(zoomed)
    },
    [notifyZoomChange],
  )

  const pinch = Gesture.Pinch()
    .enabled(gesturesEnabled)
    .onStart(() => {
      savedScale.value = scale.value
    })
    .onUpdate(event => {
      scale.value = clamp(savedScale.value * event.scale, MIN_SCALE, MAX_SCALE)
    })
    .onEnd(() => {
      if (scale.value < MIN_SCALE + 0.05) {
        scale.value = withTiming(MIN_SCALE, { duration: reduceMotion ? 0 : 160 })
        translateX.value = withTiming(0, { duration: reduceMotion ? 0 : 160 })
        translateY.value = withTiming(0, { duration: reduceMotion ? 0 : 160 })
      }
      savedScale.value = scale.value
      savedTranslateX.value = translateX.value
      savedTranslateY.value = translateY.value
    })

  if (pagePan) pinch.simultaneousWithExternalGesture(pagePan)

  const pan = Gesture.Pan()
    .enabled(zoomed && gesturesEnabled)
    .minPointers(1)
    .onStart(() => {
      savedTranslateX.value = translateX.value
      savedTranslateY.value = translateY.value
    })
    .onUpdate(event => {
      if (scale.value <= MIN_SCALE + 0.01) return
      const maximumX = width * (scale.value - MIN_SCALE) / 2
      const maximumY = height * (scale.value - MIN_SCALE) / 2
      translateX.value = clamp(savedTranslateX.value + event.translationX, -maximumX, maximumX)
      translateY.value = clamp(savedTranslateY.value + event.translationY, -maximumY, maximumY)
    })
    .onEnd(() => {
      savedTranslateX.value = translateX.value
      savedTranslateY.value = translateY.value
    })

  const doubleTap = Gesture.Tap()
    .enabled(gesturesEnabled && doubleTapScale !== null)
    .numberOfTaps(2)
    .maxDistance(10)
    .onTouchesDown(rejectMultiTouchTap)
    .maxDuration(260)
    .onEnd((_event, success) => {
      if (!success) return
      const nextScale = scale.value > MIN_SCALE + 0.01
        ? MIN_SCALE
        : (doubleTapScale ?? 2)
      const duration = reduceMotion ? 0 : 180
      scale.value = withTiming(nextScale, { duration })
      savedScale.value = nextScale
      if (nextScale === MIN_SCALE) {
        translateX.value = withTiming(0, { duration })
        translateY.value = withTiming(0, { duration })
        savedTranslateX.value = 0
        savedTranslateY.value = 0
      }
    })

  // Paged tap zones belong to the full-screen viewport. During a turn,
  // the local image coordinates move with the incoming spread.
  const paged = Boolean(pagePan)
  const singleTap = Gesture.Tap()
    .enabled(gesturesEnabled)
    .numberOfTaps(1)
    .maxDistance(10)
    .onTouchesDown(rejectMultiTouchTap)
    .onEnd((event, success) => {
      if (!success) return
      runOnJS(onTap)(paged ? event.absoluteX : event.x, paged ? event.absoluteY : event.y)
    })

  const gesture = Gesture.Race(
    Gesture.Exclusive(doubleTap, singleTap),
    Gesture.Simultaneous(pinch, pan),
  )
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { scale: scale.value },
    ],
  }))

  return (
    <View style={[styles.viewport, { width, height }]}>
      <GestureDetector gesture={gesture}>
        <Animated.View
          accessibilityActions={[
            { name: 'increment', label: '放大图片' },
            { name: 'decrement', label: '重置缩放' },
          ]}
          accessibilityHint="双击可放大或重置，放大后可拖动查看"
          accessibilityLabel={accessibilityLabel}
          accessibilityRole="image"
          onAccessibilityTap={() => onTap(width / 2, height / 2)}
          onAccessibilityAction={event => {
            if (event.nativeEvent.actionName === 'increment') zoomIn()
            if (event.nativeEvent.actionName === 'decrement') reset()
          }}
          style={[styles.imageWrapper, { width, height }, animatedStyle]}
        >
          <Image
            {...imageProps}
            style={{
              width: decodeLayout.width,
              height: decodeLayout.height,
              transform: decodeLayout.displayScale === 1
                ? undefined
                : [{ scale: decodeLayout.displayScale }],
            }}
          />
        </Animated.View>
      </GestureDetector>
      {zoomed
        ? (
            <View pointerEvents="box-none" style={styles.resetContainer}>
              <Pressable
                accessibilityHint="恢复图片为适合屏幕大小"
                accessibilityLabel="重置缩放"
                accessibilityRole="button"
                onPress={reset}
                style={styles.resetButton}
              >
                <Text style={styles.resetText}>1:1</Text>
              </Pressable>
            </View>
          )
        : null}
    </View>
  )
}

export function readerImageDecodeLayout(
  width: number,
  height: number,
  pixelScale: number,
  targetPixelBudget = READER_IMAGE_TARGET_PIXEL_BUDGET,
): { width: number; height: number; displayScale: number } {
  const safeWidth = Number.isFinite(width) ? Math.max(0, width) : 0
  const safeHeight = Number.isFinite(height) ? Math.max(0, height) : 0
  const safePixelScale = Number.isFinite(pixelScale) && pixelScale > 0 ? pixelScale : 1
  const safeBudget = Number.isFinite(targetPixelBudget) && targetPixelBudget > 0
    ? targetPixelBudget
    : READER_IMAGE_TARGET_PIXEL_BUDGET
  const targetPixels = safeWidth * safeHeight * safePixelScale * safePixelScale
  if (targetPixels <= safeBudget || targetPixels === 0) {
    return { width: safeWidth, height: safeHeight, displayScale: 1 }
  }

  const decodeScale = Math.sqrt(safeBudget / targetPixels)
  return {
    width: safeWidth * decodeScale,
    height: safeHeight * decodeScale,
    displayScale: 1 / decodeScale,
  }
}

const styles = StyleSheet.create({
  viewport: {
    overflow: 'hidden',
  },
  imageWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetContainer: {
    position: 'absolute',
    top: 12,
    right: 12,
  },
  resetButton: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
    backgroundColor: 'rgba(0,0,0,0.72)',
  },
  resetText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
})

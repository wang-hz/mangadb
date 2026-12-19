import { Ionicons } from '@expo/vector-icons'
import { StatusBar } from 'expo-status-bar'
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native'
import type { ApiClient } from '@/api/client'
import type { MangaDetail } from '@/api/types'
import { ReaderControls } from '@/components/reader/ReaderControls'
import { ZoomableReaderImage } from '@/components/reader/ZoomableReaderImage'
import {
  reportReaderTelemetry,
  reportVisiblePageLoad,
} from '@/components/reader/telemetry'
import { localPageImageSource, mangaPageImageSource } from '@/media/images'
import { useScreenReaderEnabled } from '@/hooks/useScreenReaderEnabled'
import type { StableViewport } from '@/hooks/useStableViewport'
import type { ReaderPreferences } from '@/storage/readerPreferences'
import { colors } from '@/theme/colors'
import {
  buildScrollingPageLayouts,
  clampPageIndex,
  visibleScrollingPage,
} from '@/utils/reader'
import { scrollImageSize } from '@/utils/readerLayout'

interface ScrollingReaderProps {
  manga: MangaDetail
  api: ApiClient
  serverUrl: string
  userUuid: string
  pageIndex: number
  onPageChange: (pageIndex: number) => void
  onBack: () => void
  onRefreshMetadata: () => Promise<void>
  preferences: ReaderPreferences
  modalVisible: boolean
  onOpenSettings: () => void
  onOpenInfo: () => void
  localPageUris?: readonly string[]
  viewport: StableViewport
}

export function ScrollingReader({
  manga,
  api,
  serverUrl,
  userUuid,
  pageIndex,
  onPageChange,
  onBack,
  onRefreshMetadata,
  preferences,
  modalVisible,
  onOpenSettings,
  onOpenInfo,
  localPageUris,
  viewport,
}: ScrollingReaderProps) {
  const { width, height, scale, epoch } = viewport
  const screenReaderEnabled = useScreenReaderEnabled()
  const listRef = useRef<FlatList<string>>(null)
  const callbackRef = useRef(onPageChange)
  const mountedRef = useRef(true)
  const epochRef = useRef(epoch)
  epochRef.current = epoch
  const firstPageReportedRef = useRef(false)
  const visiblePageRef = useRef(pageIndex)
  const pendingAspectRatiosRef = useRef<Record<number, number>>({})
  const aspectRatioFrameRef = useRef<number | null>(null)
  visiblePageRef.current = pageIndex
  const [aspectRatios, setAspectRatios] = useState<Record<number, number>>({})
  const [controlsVisible, setControlsVisible] = useState(true)
  const [progressInteracting, setProgressInteracting] = useState(false)
  const jumpTargetRef = useRef<number | null>(pageIndex)
  const [zoomedPages, setZoomedPages] = useState<readonly number[]>([])
  const [zoomReset, setZoomReset] = useState(0)
  const isCurrentEpoch = useCallback(
    (callbackEpoch: number) => mountedRef.current && epochRef.current === callbackEpoch,
    [],
  )
  const horizontal = preferences.scrollAxis === 'horizontal'
  // FlatList inverts the horizontal track while keeping logical indices and offsets.
  const direction = horizontal ? preferences.scrollDirection : 'ltr'
  const viewportCrossSize = horizontal ? height : width
  const crossSize = scrollImageSize(viewportCrossSize, 900, preferences.scrollSize)
  const viewportLength = horizontal ? width : height
  const layouts = useMemo(() => buildScrollingPageLayouts(
    manga.pages.map((_, index) => aspectRatios[index] ?? 2 / 3),
    crossSize,
    preferences.scrollGap,
    preferences.scrollAxis,
  ), [manga.pages, aspectRatios, crossSize, preferences.scrollGap, preferences.scrollAxis])
  const layoutsRef = useRef(layouts)
  layoutsRef.current = layouts
  const recordPageLoad = useCallback((index: number, durationMs: number) => {
    if (!isCurrentEpoch(epoch)) return
    if (index !== visiblePageRef.current) return
    reportVisiblePageLoad('scroll', index, durationMs, !firstPageReportedRef.current)
    firstPageReportedRef.current = true
  }, [epoch, isCurrentEpoch])

  useEffect(() => { callbackRef.current = onPageChange }, [onPageChange])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      if (aspectRatioFrameRef.current !== null) cancelAnimationFrame(aspectRatioFrameRef.current)
      aspectRatioFrameRef.current = null
      pendingAspectRatiosRef.current = {}
    }
  }, [])

  useEffect(() => {
    setZoomedPages([])
    jumpTargetRef.current = pageIndex
  }, [epoch])

  useEffect(() => {
    if (!controlsVisible || modalVisible || progressInteracting) return
    if (preferences.controlsAutoHideMs === null) return
    const timeout = setTimeout(() => setControlsVisible(false), preferences.controlsAutoHideMs)
    return () => clearTimeout(timeout)
  }, [controlsVisible, modalVisible, progressInteracting, pageIndex, preferences.controlsAutoHideMs])

  // Keep the selected page anchored while its estimated image sizes resolve.
  const restoreJumpTarget = useCallback(() => {
    const target = jumpTargetRef.current
    if (target === null || !isCurrentEpoch(epoch)) return
    const offset = layoutsRef.current[target]?.offset ?? 0
    listRef.current?.scrollToOffset({ offset, animated: false })
  }, [epoch, isCurrentEpoch])

  useEffect(restoreJumpTarget, [layouts, restoreJumpTarget])

  const jumpToPage = (nextIndex: number) => {
    if (!isCurrentEpoch(epoch)) return
    const target = clampPageIndex(nextIndex, manga.pages.length)
    jumpTargetRef.current = target
    setZoomedPages([])
    setZoomReset(value => value + 1)
    restoreJumpTarget()
    callbackRef.current(target)
    setControlsVisible(true)
  }

  const settleVisiblePage = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!isCurrentEpoch(epoch) || jumpTargetRef.current !== null) return
    const offset = event.nativeEvent.contentOffset
    const visible = visibleScrollingPage(layoutsRef.current, horizontal ? offset.x : offset.y, viewportLength)
    if (visible !== null) callbackRef.current(visible)
  }

  const updateAspectRatio = useCallback((index: number, ratio: number) => {
    const callbackEpoch = epoch
    if (!isCurrentEpoch(callbackEpoch)) return
    pendingAspectRatiosRef.current[index] = ratio
    if (aspectRatioFrameRef.current !== null) return
    aspectRatioFrameRef.current = requestAnimationFrame(() => {
      aspectRatioFrameRef.current = null
      if (!isCurrentEpoch(callbackEpoch)) {
        pendingAspectRatiosRef.current = {}
        return
      }
      const pending = pendingAspectRatiosRef.current
      pendingAspectRatiosRef.current = {}
      setAspectRatios(current => {
        let changed = false
        const next = { ...current }
        Object.entries(pending).forEach(([key, value]) => {
          const index = Number(key)
          if (Math.abs((current[index] ?? 0) - value) < 0.001) return
          next[index] = value
          changed = true
        })
        return changed ? next : current
      })
    })
  }, [epoch, isCurrentEpoch])
  const toggleControls = useCallback(() => {
    if (!isCurrentEpoch(epoch)) return
    setControlsVisible(visible => !visible)
  }, [epoch, isCurrentEpoch])
  const updateZoomedPage = useCallback((index: number, zoomed: boolean) => {
    const callbackEpoch = epoch
    if (!isCurrentEpoch(callbackEpoch)) return
    setZoomedPages(current => {
      if (current.includes(index) === zoomed) return current
      return zoomed ? [...current, index] : current.filter(page => page !== index)
    })
  }, [epoch, isCurrentEpoch])

  return (
    <View style={styles.root}>
      <StatusBar hidden={!controlsVisible} style="light" />
      <FlatList
        data={manga.pages}
        extraData={layouts}
        horizontal={horizontal}
        inverted={direction === 'rtl'}
        getItemLayout={(_, index) => layouts[index] ?? {
          index,
          length: 0,
          offset: 0,
        }}
        initialNumToRender={1}
        initialScrollIndex={pageIndex}
        key={`scroll:${epoch}`}
        keyExtractor={(_, index) => String(index)}
        maxToRenderPerBatch={1}
        onScrollBeginDrag={() => {
          if (!isCurrentEpoch(epoch)) return
          jumpTargetRef.current = null
          setControlsVisible(false)
        }}
        onContentSizeChange={restoreJumpTarget}
        onMomentumScrollEnd={settleVisiblePage}
        onScrollEndDrag={settleVisiblePage}
        ref={listRef}
        removeClippedSubviews={Platform.OS === 'android'}
        renderItem={({ index }) => {
          const pageGap = index === manga.pages.length - 1 ? 0 : preferences.scrollGap
          const imageLength = layouts[index]!.length - pageGap
          return (
            <ScrollingPage
              api={api}
              imageWidth={horizontal ? imageLength : crossSize}
              imageHeight={horizontal ? crossSize : imageLength}
              doubleTapScale={preferences.doubleTapZoomScale}
              index={index}
              gesturesEnabled={!screenReaderEnabled}
              manga={manga}
              localUri={localPageUris?.[index]}
              onAspectRatio={updateAspectRatio}
              onPageLoad={recordPageLoad}
              onRefreshMetadata={onRefreshMetadata}
              onTap={toggleControls}
              onZoomChange={updateZoomedPage}
              pageGap={pageGap}
              horizontal={horizontal}
              inverted={direction === 'rtl'}
              pixelScale={scale}
              serverUrl={serverUrl}
              userUuid={userUuid}
              viewportCrossSize={viewportCrossSize}
              viewportEpoch={epoch}
              zoomReset={zoomReset}
            />
          )
        }}
        scrollEnabled={zoomedPages.length === 0}
        showsHorizontalScrollIndicator={false}
        showsVerticalScrollIndicator={false}
        testID={`scrolling-reader-list-${epoch}`}
        windowSize={3}
      />
      {controlsVisible ? (
        <ReaderControls
          key={epoch}
          manga={manga} api={api} serverUrl={serverUrl} userUuid={userUuid}
          localPageUris={localPageUris} direction={direction}
          pageIndex={pageIndex}
          onBack={onBack} onOpenSettings={onOpenSettings} onOpenInfo={onOpenInfo}
          onJump={jumpToPage}
          onInteractionChange={setProgressInteracting}
        />
      ) : null}
    </View>
  )
}

interface ScrollingPageProps {
  manga: MangaDetail
  api: ApiClient
  imageWidth: number
  imageHeight: number
  horizontal: boolean
  inverted: boolean
  doubleTapScale: ReaderPreferences['doubleTapZoomScale']
  serverUrl: string
  userUuid: string
  index: number
  gesturesEnabled: boolean
  viewportCrossSize: number
  zoomReset: number
  onTap: () => void
  onZoomChange: (index: number, zoomed: boolean) => void
  onAspectRatio: (index: number, aspectRatio: number) => void
  onPageLoad: (index: number, durationMs: number) => void
  onRefreshMetadata: () => Promise<void>
  pageGap: number
  localUri?: string
  pixelScale: number
  viewportEpoch: number
}

const ScrollingPage = memo(function ScrollingPage({
  manga,
  api,
  imageWidth,
  imageHeight,
  horizontal,
  inverted,
  doubleTapScale,
  serverUrl,
  userUuid,
  index,
  gesturesEnabled,
  viewportCrossSize,
  zoomReset,
  onTap,
  onZoomChange,
  onAspectRatio,
  onPageLoad,
  onRefreshMetadata,
  pageGap,
  localUri,
  pixelScale,
  viewportEpoch,
}: ScrollingPageProps) {
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [refreshingMetadata, setRefreshingMetadata] = useState(false)
  const [metadataRefreshError, setMetadataRefreshError] = useState(false)
  const mountedRef = useRef(true)
  const loadStartedAtRef = useRef(Date.now())
  const frame = horizontal
    ? { height: viewportCrossSize, paddingLeft: inverted ? pageGap : 0, paddingRight: inverted ? 0 : pageGap }
    : { width: viewportCrossSize, paddingBottom: pageGap }
  const source = localUri
    ? localPageImageSource(localUri)
    : mangaPageImageSource(
        api,
        serverUrl,
        userUuid,
        manga.uuid,
        index,
        manga.updateAt,
      )
  const requestKey = `${source.cacheKey ?? source.uri ?? ''}:${attempt}:${viewportEpoch}`
  const requestGenerationRef = useRef({ key: requestKey, generation: 0 })
  if (requestGenerationRef.current.key !== requestKey) {
    requestGenerationRef.current = {
      key: requestKey,
      generation: requestGenerationRef.current.generation + 1,
    }
  }
  const requestGeneration = requestGenerationRef.current.generation

  useEffect(() => {
    setLoading(true)
    setFailed(false)
    loadStartedAtRef.current = Date.now()
  }, [requestKey])

  useEffect(() => {
    mountedRef.current = true
    return () => { mountedRef.current = false }
  }, [])

  return (
    <View style={[styles.scrollPage, frame]}>
      {!failed
        ? (
            <ZoomableReaderImage
              allowDownscaling
              accessibilityLabel={`第 ${index + 1} 页图片`}
              cachePolicy={localUri ? 'none' : 'disk'}
              contentFit="contain"
              doubleTapScale={doubleTapScale}
              gesturesEnabled={gesturesEnabled}
              height={imageHeight}
              enforceEarlyResizing={Platform.OS === 'ios'}
              key={attempt}
              onError={() => {
                if (
                  !mountedRef.current ||
                  requestGeneration !== requestGenerationRef.current.generation
                ) return
                setLoading(false)
                setFailed(true)
                reportReaderTelemetry({
                  type: 'page-failure',
                  mode: 'scroll',
                  pageIndex: index,
                  attempt,
                })
              }}
              onLoad={event => {
                if (
                  !mountedRef.current ||
                  requestGeneration !== requestGenerationRef.current.generation
                ) return
                const { width, height } = event.source
                if (width > 0 && height > 0) {
                  const nextAspectRatio = Math.min(4, Math.max(0.05, width / height))
                  onAspectRatio(index, nextAspectRatio)
                }
                setLoading(false)
                onPageLoad(index, Date.now() - loadStartedAtRef.current)
              }}
              recyclingKey={`${manga.uuid}:${index}:${manga.updateAt}:${viewportEpoch}`}
              pixelScale={pixelScale}
              resetKey={zoomReset}
              source={source}
              onTap={() => onTap()}
              onZoomChange={zoomed => onZoomChange(index, zoomed)}
              width={imageWidth}
            />
          )
        : (
            <Pressable
              onPress={onTap}
              style={[styles.scrollFailure, { width: imageWidth, height: imageHeight }]}
            >
              <Ionicons color="#a3a3a3" name="image-outline" size={38} />
              <Text style={styles.failureTitle}>第 {index + 1} 页加载失败</Text>
              <Pressable
                accessibilityRole="button"
                onPress={event => {
                  event.stopPropagation()
                  reportReaderTelemetry({
                    type: 'page-retry',
                    mode: 'scroll',
                    pageIndex: index,
                    attempt: attempt + 1,
                  })
                  setAttempt(value => value + 1)
                  setFailed(false)
                  setMetadataRefreshError(false)
                }}
              >
                <Text style={styles.failureAction}>点击重试</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={refreshingMetadata}
                onPress={event => {
                  event.stopPropagation()
                  setRefreshingMetadata(true)
                  setMetadataRefreshError(false)
                  void onRefreshMetadata()
                    .catch(() => {
                      if (mountedRef.current) setMetadataRefreshError(true)
                    })
                    .finally(() => {
                      if (mountedRef.current) setRefreshingMetadata(false)
                    })
                }}
              >
                <Text style={styles.metadataRefreshAction}>
                  {refreshingMetadata ? '正在刷新页面信息' : '刷新页面信息'}
                </Text>
              </Pressable>
              {metadataRefreshError
                ? <Text style={styles.metadataRefreshError}>刷新失败，请检查网络后重试</Text>
                : null}
            </Pressable>
          )}
      {loading && !failed
        ? <ActivityIndicator color="#ffffff" size="large" style={styles.loading} />
        : null}
    </View>
  )
})

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.reader,
  },
  scrollPage: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.reader,
  },
  loading: {
    position: 'absolute',
    alignSelf: 'center',
  },
  scrollFailure: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#1f1f1f',
  },
  failureTitle: {
    color: '#d4d4d4',
    fontSize: 14,
    fontWeight: '600',
  },
  failureAction: {
    color: '#60a5fa',
    fontSize: 13,
  },
  metadataRefreshAction: {
    color: '#a3a3a3',
    fontSize: 12,
  },
  metadataRefreshError: {
    color: '#fca5a5',
    fontSize: 12,
  },
})

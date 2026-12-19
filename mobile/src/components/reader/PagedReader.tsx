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
  clampPageIndex,
  displayIndexForPage,
  pageDeltaForTap,
  pageIndexesForDirection,
} from '@/utils/reader'
import {
  buildSpreads,
  isDoublePage,
  pageForTurn,
  spreadIndexForPage,
} from '@/utils/readerLayout'

interface PagedReaderProps {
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

export function PagedReader({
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
}: PagedReaderProps) {
  const { width, height, scale, epoch } = viewport
  const screenReaderEnabled = useScreenReaderEnabled()
  const listRef = useRef<FlatList<number>>(null)
  const mountedRef = useRef(true)
  const epochRef = useRef(epoch)
  epochRef.current = epoch
  const [controlsVisible, setControlsVisible] = useState(true)
  const [progressInteracting, setProgressInteracting] = useState(false)
  const explicitJumpRef = useRef(false)
  const [zoomedPages, setZoomedPages] = useState<number[]>([])
  const [zoomReset, setZoomReset] = useState(0)
  const firstPageReportedRef = useRef(false)
  const visiblePageRef = useRef(pageIndex)
  visiblePageRef.current = pageIndex
  const isCurrentEpoch = useCallback(
    (callbackEpoch: number) => mountedRef.current && epochRef.current === callbackEpoch,
    [],
  )
  const pageCount = manga.pages.length
  const vertical = preferences.pagedAxis === 'vertical'
  const extent = vertical ? height : width
  const direction = vertical ? 'ltr' : preferences.pagedDirection
  const doublePage = isDoublePage(preferences.pagedLayout, width, height)
  const { firstPageAlone } = preferences
  const spreads = useMemo(
    () => buildSpreads(pageCount, doublePage, firstPageAlone),
    [pageCount, doublePage, firstPageAlone],
  )
  const spreadIndexes = useMemo(
    () => pageIndexesForDirection(spreads.length, direction),
    [spreads.length, direction],
  )
  const spreadIndex = spreadIndexForPage(pageIndex, doublePage, firstPageAlone)
  const currentSpread = spreads[spreadIndex] ?? []
  const previous = spreads[spreadIndex - 1]?.[0]
  const nextSpread = spreads[spreadIndex + 1]
  // A jump or rotation can place the reader on the first page of the last
  // pair. Allow an explicit forward turn to finish without moving the list.
  const next = nextSpread
    ? pageForTurn(nextSpread, pageCount)
    : pageIndex < pageCount - 1 ? pageCount - 1 : undefined
  const pageZoomed = currentSpread.some(index => zoomedPages.includes(index))
  const updateZoom = useCallback((index: number, zoomed: boolean) => {
    if (!isCurrentEpoch(epoch)) return
    setZoomedPages(current => {
      if (current.includes(index) === zoomed) return current
      return zoomed ? [...current, index] : current.filter(page => page !== index)
    })
  }, [epoch, isCurrentEpoch])
  const recordPageLoad = useCallback((index: number, durationMs: number) => {
    if (!isCurrentEpoch(epoch)) return
    if (index !== visiblePageRef.current) return
    reportVisiblePageLoad('paged', index, durationMs, !firstPageReportedRef.current)
    firstPageReportedRef.current = true
  }, [epoch, isCurrentEpoch])

  useEffect(() => {
    mountedRef.current = true
    return () => { mountedRef.current = false }
  }, [])

  useEffect(() => {
    setZoomedPages([])
  }, [epoch])

  useEffect(() => {
    if (!controlsVisible || progressInteracting || modalVisible) return
    if (preferences.controlsAutoHideMs === null) return
    const timeout = setTimeout(() => setControlsVisible(false), preferences.controlsAutoHideMs)
    return () => clearTimeout(timeout)
  }, [controlsVisible, progressInteracting, modalVisible, pageIndex, preferences.controlsAutoHideMs])

  const scrollToPage = (nextIndex: number, animated = true) => {
    if (!isCurrentEpoch(epoch)) return
    explicitJumpRef.current = false
    const target = spreadIndexForPage(nextIndex, doublePage, firstPageAlone)
    listRef.current?.scrollToIndex({
      index: displayIndexForPage(target, spreads.length, direction),
      animated,
    })
  }

  const jumpToPage = (nextIndex: number) => {
    if (!isCurrentEpoch(epoch)) return
    const clamped = clampPageIndex(nextIndex, pageCount)
    if (pageZoomed) {
      setZoomedPages([])
      setZoomReset(value => value + 1)
    }
    scrollToPage(clamped, false)
    explicitJumpRef.current = true
    onPageChange(clamped)
    setControlsVisible(true)
  }

  const handlePageTap = (x: number, y: number) => {
    if (!isCurrentEpoch(epoch)) return
    const position = vertical ? y / height : x / width
    if (screenReaderEnabled || pageZoomed || (position >= 0.32 && position <= 0.68)) {
      setControlsVisible(visible => !visible)
      return
    }
    const delta = pageDeltaForTap(direction, position < 0.32 ? 'left' : 'right')
    const target = delta > 0 ? next : previous
    if (target === undefined) setControlsVisible(true)
    else if (currentSpread.includes(target)) jumpToPage(target)
    else scrollToPage(target)
  }

  return (
    <View style={styles.root}>
      <StatusBar hidden={!controlsVisible} style="light" />
      <FlatList
        data={spreadIndexes}
        decelerationRate="fast"
        getItemLayout={(_, index) => ({ length: extent, offset: extent * index, index })}
        horizontal={!vertical}
        initialNumToRender={1}
        initialScrollIndex={displayIndexForPage(spreadIndex, spreads.length, direction)}
        key={`${preferences.pagedAxis}:${direction}:${doublePage}:${firstPageAlone}:${epoch}`}
        keyExtractor={index => String(index)}
        maxToRenderPerBatch={1}
        onScrollBeginDrag={() => { if (isCurrentEpoch(epoch)) explicitJumpRef.current = false }}
        onMomentumScrollEnd={event => {
          if (!isCurrentEpoch(epoch) || explicitJumpRef.current) return
          const { x, y } = event.nativeEvent.contentOffset
          const displayIndex = clampPageIndex(Math.round((vertical ? y : x) / extent), spreads.length)
          const target = spreadIndexes[displayIndex]
          if (target === undefined || target === spreadIndex) return
          const spread = spreads[target]
          if (spread) onPageChange(pageForTurn(spread, pageCount))
        }}
        pagingEnabled
        ref={listRef}
        removeClippedSubviews={Platform.OS === 'android'}
        renderItem={({ item }) => {
          const spread = spreads[item]
          if (!spread) return null
          const pages = preferences.pagedDirection === 'rtl' ? [...spread].reverse() : spread
          const pageWidth = width / pages.length
          return (
            <View style={{ flexDirection: 'row', width, height }}>
              {pages.map((index, column) => (
                <ReaderPage
                  key={index}
                  api={api}
                  contentFit={preferences.pagedFit}
                  contentPosition={pages.length === 1 ? 'center' : column === 0 ? 'right' : 'left'}
                  doubleTapScale={preferences.doubleTapZoomScale}
                  height={height}
                  gesturesEnabled={!screenReaderEnabled}
                  index={index}
                  manga={manga}
                  localUri={localPageUris?.[index]}
                  onPageLoad={recordPageLoad}
                  onRefreshMetadata={onRefreshMetadata}
                  onTap={(x, y) => handlePageTap(x + column * pageWidth, y)}
                  onZoomChange={zoomed => updateZoom(index, zoomed)}
                  pixelScale={scale}
                  viewportEpoch={epoch}
                  zoomReset={zoomReset}
                  serverUrl={serverUrl}
                  userUuid={userUuid}
                  width={pageWidth}
                />
              ))}
            </View>
          )
        }}
        scrollEnabled={!pageZoomed}
        showsHorizontalScrollIndicator={false}
        showsVerticalScrollIndicator={false}
        windowSize={3}
        testID={`paged-reader-list-${epoch}`}
      />
      {controlsVisible ? (
        <ReaderControls
          key={epoch}
          manga={manga} api={api} serverUrl={serverUrl} userUuid={userUuid}
          localPageUris={localPageUris} direction={direction}
          paging={{ vertical, pages: currentSpread, previous, next }}
          pageIndex={pageIndex}
          onBack={onBack} onOpenSettings={onOpenSettings} onOpenInfo={onOpenInfo}
          onJump={jumpToPage}
          onInteractionChange={setProgressInteracting}
        />
      ) : null}
    </View>
  )
}

interface ReaderPageProps {
  manga: MangaDetail
  api: ApiClient
  serverUrl: string
  userUuid: string
  index: number
  width: number
  height: number
  gesturesEnabled: boolean
  onPageLoad: (index: number, durationMs: number) => void
  onRefreshMetadata: () => Promise<void>
  onTap: (x: number, y: number) => void
  onZoomChange: (zoomed: boolean) => void
  contentFit: 'contain' | 'cover'
  contentPosition: 'center' | 'left' | 'right'
  doubleTapScale: ReaderPreferences['doubleTapZoomScale']
  localUri?: string
  pixelScale: number
  viewportEpoch: number
  zoomReset: number
}

const ReaderPage = memo(function ReaderPage({
  manga,
  api,
  serverUrl,
  userUuid,
  index,
  width,
  height,
  gesturesEnabled,
  onPageLoad,
  onRefreshMetadata,
  onTap,
  onZoomChange,
  contentFit,
  contentPosition,
  doubleTapScale,
  localUri,
  pixelScale,
  viewportEpoch,
  zoomReset,
}: ReaderPageProps) {
  const [failed, setFailed] = useState(false)
  const [loading, setLoading] = useState(true)
  const [attempt, setAttempt] = useState(0)
  const [refreshingMetadata, setRefreshingMetadata] = useState(false)
  const [metadataRefreshError, setMetadataRefreshError] = useState(false)
  const mountedRef = useRef(true)
  const loadStartedAtRef = useRef(Date.now())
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
    setFailed(false)
    setLoading(true)
    loadStartedAtRef.current = Date.now()
  }, [requestKey])

  useEffect(() => {
    mountedRef.current = true
    return () => { mountedRef.current = false }
  }, [])

  return (
    <View style={[styles.page, { width, height }]}>
      {!failed
        ? (
            <ZoomableReaderImage
              allowDownscaling
              accessibilityLabel={`第 ${index + 1} 页图片`}
              cachePolicy={localUri ? 'none' : 'disk'}
              contentFit={contentFit}
              contentPosition={contentPosition}
              doubleTapScale={doubleTapScale}
              gesturesEnabled={gesturesEnabled}
              height={height}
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
                  mode: 'paged',
                  pageIndex: index,
                  attempt,
                })
              }}
              onLoad={() => {
                if (
                  !mountedRef.current ||
                  requestGeneration !== requestGenerationRef.current.generation
                ) return
                setLoading(false)
                onPageLoad(index, Date.now() - loadStartedAtRef.current)
              }}
              recyclingKey={`${manga.uuid}:${index}:${manga.updateAt}:${viewportEpoch}`}
              pixelScale={pixelScale}
              resetKey={zoomReset}
              source={source}
              onTap={onTap}
              onZoomChange={onZoomChange}
              width={width}
            />
          )
        : (
            <Pressable
              onPress={event => onTap(event.nativeEvent.locationX, event.nativeEvent.locationY)}
              style={[styles.pageFailure, { width, height }]}
            >
              <Ionicons color="#a3a3a3" name="image-outline" size={42} />
              <Text style={styles.pageFailureTitle}>第 {index + 1} 页加载失败</Text>
              <Pressable
                accessibilityRole="button"
                onPress={event => {
                  event.stopPropagation()
                  reportReaderTelemetry({
                    type: 'page-retry',
                    mode: 'paged',
                    pageIndex: index,
                    attempt: attempt + 1,
                  })
                  setAttempt(value => value + 1)
                  setFailed(false)
                  setMetadataRefreshError(false)
                }}
              >
                <Text style={styles.pageFailureAction}>点击重试</Text>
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
        ? <ActivityIndicator color="#ffffff" size="large" style={styles.pageLoading} />
        : null}
    </View>
  )
})

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.reader,
  },
  page: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.reader,
  },
  pageLoading: {
    position: 'absolute',
    alignSelf: 'center',
  },
  pageFailure: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    padding: 24,
  },
  pageFailureTitle: {
    color: '#d4d4d4',
    fontSize: 15,
    fontWeight: '600',
  },
  pageFailureAction: {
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

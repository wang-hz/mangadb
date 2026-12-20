import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import { Image } from 'expo-image'
import { useState } from 'react'
import { AccessibilityInfo, AppState, FlatList, Modal, type NativeEventSubscription } from 'react-native'
import { GestureDetector } from 'react-native-gesture-handler'
import { useReducedMotion } from 'react-native-reanimated'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import type { ApiClient } from '@/api/client'
import type { MangaDetail } from '@/api/types'
import { setReaderTelemetryReporter } from '@/components/reader/telemetry'
import { DEFAULT_READER_PREFERENCES } from '@/storage/readerPreferences'
import { PagedReader } from './PagedReader'
import { PageTurnLayer } from './PageTurnLayer'
import { ZoomableReaderImage } from './ZoomableReaderImage'

// Keep shared values stable between renders and release animation callbacks
// explicitly, so a test can interrupt or enqueue a turn before it finishes.
const mockTransitions: { target: number; duration: number; finish: () => void }[] = []

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: require('react-native').View },
  useSharedValue: (value: unknown) => require('react').useRef({ value }).current,
  useAnimatedStyle: (factory: () => object) => factory(),
  useAnimatedReaction: jest.fn(),
  useReducedMotion: jest.fn(),
  runOnJS: (fn: unknown) => fn,
  cancelAnimation: jest.fn(),
  Easing: { bezier: () => (t: number) => t },
  ReduceMotion: { Never: 'never' },
  withTiming: (target: number, { duration }: { duration: number }, done?: (finished: boolean) => void) => {
    if (done) mockTransitions.push({ target, duration, finish: () => done(true) })
    return target
  },
}))

jest.mock('react-native-gesture-handler', () => {
  function createGesture() {
    const handlers: Record<string, unknown> = {}
    const gesture = new Proxy({ handlers }, {
      get: (_, key: string) => key === 'handlers' ? handlers : (value: unknown) => {
        handlers[key] = value
        return gesture
      },
    })
    return gesture
  }
  const compose = (...gestures: unknown[]) => gestures
  return {
    Gesture: {
      Pan: createGesture, Pinch: createGesture, Tap: createGesture,
      Exclusive: compose, Race: compose, Simultaneous: compose,
    },
    GestureDetector: ({ children }: { children: unknown }) =>
      require('react').createElement(require('react-native').View, null, children),
  }
})

jest.mock('expo-image', () => ({
  Image: Object.assign(({
    contentFit,
    onError,
    onLoad,
    source,
  }: {
    contentFit: string
    onError: () => void
    onLoad: () => void
    source: { uri?: string }
  }) => {
    const { View } = require('react-native')
    const pageIndex = source.uri?.match(/\/pages\/(\d+)/)?.[1]
    return (
      <View
        accessibilityLabel={source.uri?.includes('thumb=1') ? '缩略图' : `页面图片-${contentFit}`}
        onError={onError}
        onLoad={onLoad}
        testID={source.uri?.includes('thumb=1') ? `thumbnail-${pageIndex}` : source.uri?.startsWith('file:')
          ? `local-page-${source.uri}`
          : `page-image-${pageIndex}`}
      />
    )
  }, { prefetch: jest.fn().mockResolvedValue(true) }),
}))

jest.mock('@/components/reader/ReaderSettingsModal', () => ({
  ReaderSettingsModal: () => null,
}))

const manga: MangaDetail = {
  uuid: 'manga-1',
  displayTitle: '测试漫画',
  originalTitle: '测试漫画',
  fullname: 'test-manga',
  publishDate: null,
  cover: 0,
  createAt: '2026-07-19T00:00:00.000Z',
  updateAt: '2026-07-19T00:00:00.000Z',
  pages: ['0.jpg', '1.jpg', '2.jpg', '3.jpg'],
  mangaTags: [],
}

function renderReader(
  preferencePatch: Partial<typeof DEFAULT_READER_PREFERENCES> = {},
  onPageChange = jest.fn(),
  onRefreshMetadata = jest.fn().mockResolvedValue(undefined),
  localPageUris?: readonly string[],
  { pageIndex = 1, modalVisible = false } = {},
) {
  function Reader({ viewport }: { viewport: typeof stableViewport }) {
    const [currentPage, setCurrentPage] = useState(pageIndex)
    return (
      <SafeAreaProvider initialMetrics={safeAreaMetrics}>
        <PagedReader
          api={{
            authorizationHeaders: () => ({ Authorization: 'Bearer token' }),
            url: (path: string) => `https://example.com${path}`,
          } as unknown as ApiClient}
          manga={manga}
          localPageUris={localPageUris}
          onBack={jest.fn()}
          onOpenSettings={jest.fn()}
          onOpenInfo={jest.fn()}
          onPageChange={index => {
            onPageChange(index)
            setCurrentPage(index)
          }}
          onRefreshMetadata={onRefreshMetadata}
          pageIndex={currentPage}
          preferences={{ ...DEFAULT_READER_PREFERENCES, ...preferencePatch }}
          modalVisible={modalVisible}
          serverUrl="https://example.com"
          userUuid="user-1"
          viewport={viewport}
        />
      </SafeAreaProvider>
    )
  }
  const element = (viewport = stableViewport) => <Reader viewport={viewport} />
  const view = render(element())
  return {
    onPageChange,
    rerenderViewport: (viewport: typeof stableViewport) => view.rerender(element(viewport)),
    view,
  }
}

const safeAreaMetrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
}

const stableViewport = {
  width: 390,
  height: 844,
  scale: 3,
  fontScale: 1,
  epoch: 0,
  isTransitioning: false,
}

const pan = () => screen.UNSAFE_getAllByType(GestureDetector)[0]!.props.gesture.handlers
const layers = () => screen.UNSAFE_getAllByType(PageTurnLayer)
const activeImages = () => screen.UNSAFE_getAllByType(ZoomableReaderImage).filter(image => image.props.gesturesEnabled)

function drag(dx: number, dy = 0) {
  const gesture = pan()
  const start = { absoluteX: 195, absoluteY: 422 }
  const event = { absoluteX: start.absoluteX + dx, absoluteY: start.absoluteY + dy }
  act(() => {
    gesture.onBegin(start)
    gesture.onStart()
    gesture.onUpdate(event)
  })
  return (success = true, velocityX = 0, velocityY = 0) =>
    act(() => gesture.onFinalize({ ...event, velocityX, velocityY }, success))
}

describe('PagedReader preferences', () => {
  beforeEach(() => {
    mockTransitions.length = 0
    jest.mocked(useReducedMotion).mockReturnValue(false)
  })

  it('shows previews and information at the last page without a completion panel', () => {
    renderReader({}, undefined, undefined, undefined, { pageIndex: 3 })
    expect(screen.getByLabelText('页面缩略图导航')).toBeOnTheScreen()
    expect(screen.getByLabelText('漫画信息')).toBeOnTheScreen()
    for (const text of ['已读到最后一页', '从头重读', '返回漫画', '返回列表']) {
      expect(screen.queryByText(text)).toBeNull()
    }
  })

  it.each(['slide', 'cover', 'reveal', 'fade'] as const)('tracks a drag in %s and animates only the remaining distance', pageAnimation => {
    const { onPageChange } = renderReader({ pageAnimation, pageAnimationDuration: 400 })
    const release = drag(-195)
    expect(layers()[0]!.props.effect).toBe(pageAnimation)
    expect(layers()[0]!.props.position.value).toBe(1.5)
    expect(onPageChange).not.toHaveBeenCalled()
    release()
    expect(mockTransitions[0]).toMatchObject({ target: 2, duration: 200 })
    expect(onPageChange).toHaveBeenCalledWith(2)
    act(mockTransitions[0]!.finish)
    expect(onPageChange).toHaveBeenCalledTimes(1)
    expect(layers()[0]!.props.origin.value).toBe(2)
  })

  it('reverses horizontal drags while preserving logical page indices in RTL mode', () => {
    const { onPageChange } = renderReader({ pagedDirection: 'rtl' })
    const release = drag(195)
    expect(layers()[0]!.props.position.value).toBe(1.5)
    expect(layers()[0]!.props.rtl).toBe(true)
    release()
    expect(onPageChange).toHaveBeenCalledWith(2)
    expect(screen.getByLabelText('页面图片-contain')).toBeOnTheScreen()
  })

  it('uses the vertical viewport and top and bottom tap zones even with RTL pairs', () => {
    const { view, onPageChange } = renderReader({
      pagedAxis: 'vertical', pagedDirection: 'rtl', pagedLayout: 'double',
    })
    expect(layers()[0]!.props).toMatchObject({ vertical: true, rtl: false, extent: 844 })
    expect(view.UNSAFE_getByType(FlatList).props.data).toEqual([0, 1, 2, 3])
    const [left, right] = activeImages()
    expect(left!.props.accessibilityLabel).toBe('第 3 页图片')
    expect(right!.props.accessibilityLabel).toBe('第 2 页图片')
    act(() => left!.props.onTap(10, 800))
    expect(onPageChange).toHaveBeenLastCalledWith(3)
    act(mockTransitions[0]!.finish)
    act(() => activeImages()[0]!.props.onTap(180, 30))
    expect(onPageChange).toHaveBeenLastCalledWith(1)
    act(mockTransitions[1]!.finish)
    const release = drag(0, -422)
    expect(layers()[0]!.props.position.value).toBe(1.5)
    release()
    expect(onPageChange).toHaveBeenLastCalledWith(3)
  })

  it('places RTL pages against the spine and measures horizontal taps across both columns', () => {
    const { onPageChange } = renderReader({ pagedDirection: 'rtl', pagedLayout: 'double' })
    expect(screen.getByText('2–3 / 4')).toBeOnTheScreen()
    const [left, right] = activeImages()
    expect(left!.props).toMatchObject({ accessibilityLabel: '第 3 页图片', width: 195, contentPosition: 'right' })
    expect(right!.props).toMatchObject({ accessibilityLabel: '第 2 页图片', width: 195, contentPosition: 'left' })
    act(() => right!.props.onTap(205, 450))
    expect(screen.queryByLabelText('退出阅读器')).toBeNull()
    expect(onPageChange).not.toHaveBeenCalled()
    act(() => right!.props.onTap(375, 450))
    expect(onPageChange).toHaveBeenLastCalledWith(0)
    act(mockTransitions[0]!.finish)
    act(() => activeImages()[0]!.props.onTap(10, 450))
    expect(onPageChange).toHaveBeenLastCalledWith(1)
  })

  it('completes on a turn to the final pair but keeps an exact jump to its first page', () => {
    const { onPageChange } = renderReader({ pagedLayout: 'double', firstPageAlone: false })
    expect(screen.getByLabelText('上一页')).toBeDisabled()
    drag(-120)()
    expect(onPageChange).toHaveBeenLastCalledWith(3)
    expect(screen.getByLabelText('下一页')).toBeDisabled()
    fireEvent.press(screen.getByLabelText('跳转页码'))
    fireEvent.changeText(screen.getByLabelText('目标页码'), '3')
    fireEvent.press(screen.getByText('跳转'))
    expect(onPageChange).toHaveBeenLastCalledWith(2)
    drag(-120)()
    expect(onPageChange).toHaveBeenLastCalledWith(3)
    expect(mockTransitions).toHaveLength(1)
  })

  it('keeps the exact page on auto-layout rotation and allows finishing an already visible final pair', () => {
    const { onPageChange, rerenderViewport } = renderReader(
      { pagedLayout: 'auto', firstPageAlone: false }, undefined, undefined, undefined, { pageIndex: 2 },
    )
    expect(screen.getByText('3 / 4')).toBeOnTheScreen()
    rerenderViewport({ ...stableViewport, width: 844, height: 390, epoch: 1 })
    expect(screen.getByText('3–4 / 4')).toBeOnTheScreen()
    expect(layers()[0]!.props.origin.value).toBe(1)
    expect(onPageChange).not.toHaveBeenCalled()
    fireEvent.press(screen.getByLabelText('下一页'))
    expect(onPageChange).toHaveBeenCalledWith(3)
    expect(mockTransitions).toHaveLength(0)
  })

  it('keeps the spread locked until both images reset and clears zoom even on a same-spread jump', async () => {
    const { onPageChange } = renderReader({ pagedLayout: 'double' })
    await act(async () => {})
    const zoom = { nativeEvent: { actionName: 'increment' } }
    fireEvent(screen.getByLabelText('第 2 页图片'), 'accessibilityAction', zoom)
    fireEvent(screen.getByLabelText('第 3 页图片'), 'accessibilityAction', zoom)
    fireEvent.press(screen.getAllByLabelText('重置缩放')[0]!)
    expect(pan().enabled).toBe(false)
    fireEvent.press(screen.getByLabelText('跳转页码'))
    fireEvent.changeText(screen.getByLabelText('目标页码'), '3')
    fireEvent.press(screen.getByText('跳转'))
    expect(onPageChange).toHaveBeenCalledWith(2)
    expect(pan().enabled).toBe(true)
    expect(screen.queryByLabelText('重置缩放')).toBeNull()
  })

  it.each(['ltr', 'rtl'] as const)('jumps immediately in %s mode and ignores stale transitions', direction => {
    const { onPageChange } = renderReader({ pagedDirection: direction })
    fireEvent.press(screen.getByLabelText('下一页'))
    fireEvent.press(screen.getByLabelText('上一页'))
    fireEvent.press(screen.getByLabelText('跳转页码'))
    fireEvent.changeText(screen.getByLabelText('目标页码'), '4')
    fireEvent.press(screen.getByText('跳转'))
    expect(onPageChange).toHaveBeenLastCalledWith(3)
    expect(layers()[0]!.props.position.value).toBe(3)
    act(mockTransitions[0]!.finish)
    expect(mockTransitions).toHaveLength(1)
    expect(onPageChange).toHaveBeenCalledTimes(2)
    fireEvent.press(screen.getByLabelText('上一页'))
    expect(onPageChange).toHaveBeenLastCalledWith(2)
    expect(mockTransitions[1]).toMatchObject({ target: 2, duration: 250 })
  })

  it('queues at most one follow-up across buttons and gestures', () => {
    const { onPageChange } = renderReader({}, undefined, undefined, undefined, { pageIndex: 0 })
    fireEvent.press(screen.getByLabelText('下一页'))
    fireEvent.press(screen.getByLabelText('下一页'))
    drag(-195)()
    expect(onPageChange.mock.calls).toEqual([[1]])
    act(mockTransitions[0]!.finish)
    expect(onPageChange.mock.calls).toEqual([[1], [2]])
    act(mockTransitions[1]!.finish)
    expect(mockTransitions).toHaveLength(2)
  })

  it('recognizes only single-finger taps and uses viewport coordinates while a page moves', () => {
    const { onPageChange } = renderReader()
    fireEvent.press(screen.getByLabelText('下一页'))
    const taps = activeImages()[0]!.findByType(GestureDetector).props.gesture[0]
    for (const tap of taps) {
      const fail = jest.fn()
      expect(tap.handlers.maxDistance).toBe(10)
      tap.handlers.onTouchesDown({ numberOfTouches: 2 }, { fail })
      expect(fail).toHaveBeenCalled()
    }
    const event = { absoluteX: 365, absoluteY: 370, x: 20, y: 370 }
    act(() => taps[1].handlers.onEnd(event, true))
    act(mockTransitions[0]!.finish)
    expect(onPageChange.mock.calls).toEqual([[2], [3]])
  })

  it.each([true, false])('turns instantly with animation off or reduced motion (reduced=%s)', reduced => {
    jest.mocked(useReducedMotion).mockReturnValue(reduced)
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValueOnce(reduced)
    const { onPageChange } = renderReader({ pageAnimation: reduced ? 'cover' : 'none' })
    const release = drag(-195)
    expect(layers()[0]!.props.position.value).toBe(1)
    release()
    expect(layers()[0]!.props.position.value).toBe(2)
    fireEvent.press(screen.getByLabelText('上一页'))
    expect(onPageChange.mock.calls).toEqual([[2], [1]])
    expect(mockTransitions).toHaveLength(0)
  })

  it('counts movement before pan activation toward the quarter-screen threshold', () => {
    const { onPageChange } = renderReader()
    const gesture = pan()
    act(() => {
      gesture.onBegin({ absoluteX: 231, absoluteY: 420 })
      gesture.onStart()
      const event = { absoluteX: 133, absoluteY: 420, translationX: -87, velocityX: 0 }
      gesture.onUpdate(event)
      gesture.onFinalize(event, true)
    })
    expect(onPageChange.mock.calls).toEqual([[2]])
    expect(mockTransitions[0]?.duration).toBe(187)
  })

  it('returns to the current spread on short or cancelled drags and accepts fast flicks', () => {
    const { onPageChange } = renderReader({ pageAnimationDuration: 150 })
    drag(-78)()
    expect(mockTransitions[0]).toMatchObject({ target: 1, duration: 30 })
    act(mockTransitions[0]!.finish)
    drag(-195)(false)
    expect(mockTransitions[1]).toMatchObject({ target: 1, duration: 75 })
    act(mockTransitions[1]!.finish)
    expect(onPageChange).not.toHaveBeenCalled()
    drag(-24)(true, -650)
    expect(onPageChange).toHaveBeenCalledWith(2)
  })

  it('abandons a drag as soon as a second finger touches the page', () => {
    const { onPageChange } = renderReader()
    const fail = jest.fn()
    const release = drag(195)
    act(() => pan().onTouchesDown({ numberOfTouches: 2 }, { fail }))
    release()
    expect(fail).toHaveBeenCalled()
    expect(layers()[0]!.props.position.value).toBe(1)
    expect(onPageChange).not.toHaveBeenCalled()
  })

  it('leaves the iOS back edge free and disables drag for screen readers', async () => {
    jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValueOnce(true)
    const { onPageChange } = renderReader()
    expect(pan().hitSlop).toEqual({ left: -24 })
    await act(async () => {})
    expect(pan().enabled).toBe(false)
    expect(activeImages()).toHaveLength(0)
    fireEvent.press(screen.getByLabelText('下一页'))
    expect(onPageChange).toHaveBeenCalledWith(2)
  })

  it('jumps instantly from thumbnails and progress, clearing any pending animation', () => {
    const { onPageChange } = renderReader()
    fireEvent.press(screen.getByLabelText('下一页'))
    fireEvent.press(screen.getByLabelText('下一页'))
    fireEvent.press(screen.getByLabelText('跳转到第 2 页'))
    act(mockTransitions[0]!.finish)
    expect(layers()[0]!.props.origin.value).toBe(1)
    const slider = screen.getByLabelText('阅读进度')
    act(() => slider.props.onLayout({ nativeEvent: { layout: { width: 200 } } }))
    fireEvent(slider, 'responderGrant', { nativeEvent: { locationX: 190, pageX: 190 } })
    expect(pan().enabled).toBe(false)
    fireEvent(slider, 'responderRelease')
    expect(layers()[0]!.props.origin.value).toBe(3)
    expect(onPageChange.mock.calls).toEqual([[2], [1], [3]])
    expect(mockTransitions).toHaveLength(1)
  })

  it('keeps at most three stable spreads without extra full-resolution image prefetches', async () => {
    renderReader({ pagedDirection: 'rtl' })
    await act(async () => {})
    expect(Image.prefetch).not.toHaveBeenCalled()
    const initial = layers()
    expect(initial.map(layer => layer.props.index)).toEqual([0, 1, 2])
    fireEvent.press(screen.getByLabelText('下一页'))
    expect(layers().map(layer => layer.props.index)).toEqual([1, 2, 3])
    expect(layers()[1]).toBe(initial[2])
    act(mockTransitions[0]!.finish)
    fireEvent.press(screen.getByLabelText('下一页'))
    expect(layers().map(layer => layer.props.index)).toEqual([2, 3])
    act(mockTransitions[1]!.finish)
    drag(195)()
    expect(layers()[0]!.props.position.value).toBe(3)
    expect(mockTransitions).toHaveLength(2)
  })

  it('passes cover fitting to page images', () => {
    renderReader({ pagedFit: 'cover' })
    expect(screen.getAllByLabelText('页面图片-cover').length).toBeGreaterThan(0)
  })

  it('keeps the reading surface free of a dimming overlay', () => {
    renderReader()
    expect(screen.queryByTestId('reader-dimmer', { includeHiddenElements: true })).toBeNull()
  })

  it('locks paging while the visible page is zoomed and exposes reset', async () => {
    renderReader()
    await act(async () => {})
    fireEvent(
      screen.getByLabelText('第 2 页图片'),
      'accessibilityAction',
      { nativeEvent: { actionName: 'increment' } },
    )

    expect(pan().enabled).toBe(false)
    expect(screen.getByLabelText('重置缩放')).toBeOnTheScreen()

    fireEvent.press(screen.getByLabelText('重置缩放'))
    expect(pan().enabled).toBe(true)
  })

  it('uses verified local files and skips network prefetch', async () => {
    jest.mocked(Image.prefetch).mockClear()
    const localPageUris = manga.pages.map((_, index) =>
      `file:///downloads/${String(index).padStart(6, '0')}.page`)

    renderReader({}, jest.fn(), jest.fn().mockResolvedValue(undefined), localPageUris)
    await act(async () => {})

    expect(screen.getAllByTestId('local-page-file:///downloads/000001.page')[0]).toBeOnTheScreen()
    expect(Image.prefetch).not.toHaveBeenCalled()
  })

  it('reports the first visible page display without request details', () => {
    const reporter = jest.fn()
    const resetReporter = setReaderTelemetryReporter(reporter)
    renderReader()

    fireEvent(screen.getByTestId('page-image-1'), 'load')

    expect(reporter).toHaveBeenCalledWith(expect.objectContaining({
      type: 'first-page-display',
      mode: 'paged',
      pageIndex: 1,
    }))
    resetReporter()
  })

  it('retries a failed page locally', () => {
    renderReader()
    fireEvent(screen.getAllByLabelText('页面图片-contain')[0], 'error')

    const retry = screen.getByText('点击重试')
    expect(retry).toBeOnTheScreen()
    fireEvent.press(retry, { stopPropagation: jest.fn() })
    expect(screen.getAllByLabelText('页面图片-contain').length).toBeGreaterThan(0)
  })

  it('offers an explicit metadata refresh after a page failure', async () => {
    let finishRefresh: (() => void) | undefined
    const onRefreshMetadata = jest.fn(() => new Promise<void>(resolve => {
      finishRefresh = resolve
    }))
    renderReader({}, jest.fn(), onRefreshMetadata)
    fireEvent(screen.getAllByLabelText('页面图片-contain')[0], 'error')

    fireEvent.press(screen.getByText('刷新页面信息'), { stopPropagation: jest.fn() })
    expect(onRefreshMetadata).toHaveBeenCalledTimes(1)
    await act(async () => { finishRefresh?.() })
  })

  it('shows metadata refresh failures without an unhandled rejection', async () => {
    const onRefreshMetadata = jest.fn().mockRejectedValue(new Error('offline'))
    renderReader({}, jest.fn(), onRefreshMetadata)
    fireEvent(screen.getAllByLabelText('页面图片-contain')[0], 'error')

    fireEvent.press(screen.getByText('刷新页面信息'), { stopPropagation: jest.fn() })

    await waitFor(() => expect(
      screen.getByText('刷新失败，请检查网络后重试'),
    ).toBeOnTheScreen())
  })

  it('resets zoom and ignores stale drag callbacks on viewport changes', async () => {
    const { rerenderViewport, onPageChange } = renderReader()
    await act(async () => {})
    const release = drag(-195)
    fireEvent(
      screen.getByLabelText('第 2 页图片'),
      'accessibilityAction',
      { nativeEvent: { actionName: 'increment' } },
    )
    expect(pan().enabled).toBe(false)
    rerenderViewport({ ...stableViewport, width: 844, height: 390, epoch: 1 })
    expect(screen.getByTestId('paged-reader-1')).toBeOnTheScreen()
    expect(pan().enabled).toBe(true)
    expect(layers()[0]!.props.position.value).toBe(1)
    release()
    expect(onPageChange).not.toHaveBeenCalled()
  })

  it('preserves the accepted page on rotation and discards pending turns', () => {
    const { rerenderViewport, onPageChange } = renderReader()
    fireEvent.press(screen.getByLabelText('下一页'))
    fireEvent.press(screen.getByLabelText('下一页'))
    rerenderViewport({ ...stableViewport, width: 844, height: 390, epoch: 1 })
    act(mockTransitions[0]!.finish)
    expect(onPageChange.mock.calls).toEqual([[2]])
    expect(layers()[0]!.props.origin.value).toBe(2)
  })

  it('discards pending turns on backgrounding and ignores late callbacks after exit', () => {
    const listeners = jest.spyOn(AppState, 'addEventListener')
    try {
      const { onPageChange, view } = renderReader()
      fireEvent.press(screen.getByLabelText('下一页'))
      fireEvent.press(screen.getByLabelText('下一页'))
      act(() => {
        for (const [event, handler] of listeners.mock.calls) {
          if (event === 'change') handler('background')
        }
      })
      expect(layers()[0]!.props.origin.value).toBe(2)
      act(mockTransitions[0]!.finish)
      expect(onPageChange.mock.calls).toEqual([[2]])
      fireEvent.press(screen.getByLabelText('上一页'))
      fireEvent.press(screen.getByLabelText('上一页'))
      view.unmount()
      act(mockTransitions[1]!.finish)
      expect(onPageChange.mock.calls).toEqual([[2], [1]])
    } finally {
      listeners.mockRestore()
    }
  })

  it('allows all app orientations in the page jump modal and closes it in background', () => {
    const appStateListeners: Array<(state: 'background') => void> = []
    jest.spyOn(AppState, 'addEventListener').mockImplementation(((_event, listener) => {
      appStateListeners.push(listener as (state: 'background') => void)
      return { remove: jest.fn() } as NativeEventSubscription
    }) as typeof AppState.addEventListener)
    const { view } = renderReader()

    fireEvent.press(screen.getByText('2 / 4'))
    const modal = view.UNSAFE_getByType(Modal)
    expect(modal.props.visible).toBe(true)
    expect(modal.props.supportedOrientations).toEqual([
      'portrait',
      'portrait-upside-down',
      'landscape-left',
      'landscape-right',
    ])

    act(() => appStateListeners.forEach(listener => listener('background')))
    expect(view.UNSAFE_getByType(Modal).props.visible).toBe(false)
    jest.restoreAllMocks()
  })

  it.each([3000, 5000] as const)('hides controls after %i ms', timeout => {
    jest.useFakeTimers()
    const { view } = renderReader({ controlsAutoHideMs: timeout })
    expect(screen.getByLabelText('退出阅读器')).toBeOnTheScreen()

    act(() => { jest.advanceTimersByTime(timeout - 1) })
    expect(screen.getByLabelText('退出阅读器')).toBeOnTheScreen()
    act(() => { jest.advanceTimersByTime(1) })
    expect(screen.queryByLabelText('退出阅读器')).toBeNull()
    view.unmount()
    jest.useRealTimers()
  })

  it('pauses auto-hide while dragging and restarts the timer on cancellation', () => {
    jest.useFakeTimers()
    const { view } = renderReader({ controlsAutoHideMs: 3000 })
    const slider = screen.getByLabelText('阅读进度')
    act(() => slider.props.onLayout({ nativeEvent: { layout: { width: 200 } } }))
    fireEvent(slider, 'responderGrant', { nativeEvent: { locationX: 10, pageX: 10 } })
    act(() => { jest.advanceTimersByTime(6000) })
    expect(screen.getByLabelText('退出阅读器')).toBeOnTheScreen()
    fireEvent(slider, 'responderTerminate')
    act(() => { jest.advanceTimersByTime(3000) })
    expect(screen.queryByLabelText('退出阅读器')).toBeNull()
    view.unmount()
    jest.useRealTimers()
  })

  it('keeps controls visible when automatic hiding is disabled', () => {
    jest.useFakeTimers()
    const { view } = renderReader({ controlsAutoHideMs: null })
    act(() => { jest.advanceTimersByTime(30_000) })
    expect(screen.getByLabelText('退出阅读器')).toBeOnTheScreen()
    view.unmount()
    jest.useRealTimers()
  })

  it('keeps controls and previews visible while an information or settings modal is open', () => {
    jest.useFakeTimers()
    try {
      const { view } = renderReader({}, undefined, undefined, undefined, { modalVisible: true })
      act(() => jest.advanceTimersByTime(10000))
      expect(pan().enabled).toBe(false)
      expect(screen.getByLabelText('页面缩略图导航')).toBeOnTheScreen()
      expect(screen.getByLabelText('漫画信息')).toBeOnTheScreen()
      view.unmount()
    } finally {
      jest.useRealTimers()
    }
  })

  it('pauses automatic hiding while browsing previews and resumes after release', () => {
    jest.useFakeTimers()
    try {
      const { view } = renderReader()
      fireEvent(screen.getByLabelText('页面缩略图导航'), 'touchStart')
      act(() => jest.advanceTimersByTime(10000))
      expect(screen.getByLabelText('漫画信息')).toBeOnTheScreen()
      fireEvent(screen.getByLabelText('页面缩略图导航'), 'touchEnd')
      act(() => jest.advanceTimersByTime(20))
      act(() => jest.advanceTimersByTime(3000))
      expect(screen.queryByLabelText('页面缩略图导航')).toBeNull()
      view.unmount()
    } finally {
      jest.useRealTimers()
    }
  })

  it('pauses auto-hide while the page jump is open and resumes after closing', () => {
    jest.useFakeTimers()
    try {
      const { view } = renderReader()
      fireEvent.press(screen.getByLabelText('跳转页码'))
      act(() => jest.advanceTimersByTime(10000))
      expect(screen.getByLabelText('目标页码')).toBeOnTheScreen()
      fireEvent.press(screen.getByText('取消'))
      act(() => jest.advanceTimersByTime(2999))
      expect(screen.getByLabelText('跳转页码')).toBeOnTheScreen()
      act(() => jest.advanceTimersByTime(1))
      expect(screen.queryByLabelText('跳转页码')).toBeNull()
      view.unmount()
    } finally {
      jest.useRealTimers()
    }
  })
})

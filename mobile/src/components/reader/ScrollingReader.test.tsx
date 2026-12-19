import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { FlatList } from 'react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import type { ApiClient } from '@/api/client'
import type { MangaDetail } from '@/api/types'
import { DEFAULT_READER_PREFERENCES } from '@/storage/readerPreferences'
import { ReaderControls } from './ReaderControls'
import { ScrollingReader } from './ScrollingReader'
import { ZoomableReaderImage } from './ZoomableReaderImage'

jest.mock('expo-image', () => ({
  Image: Object.assign(() => null, { prefetch: jest.fn().mockResolvedValue(true) }),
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
  pages: ['0.jpg', '1.jpg', '2.jpg'],
  mangaTags: [],
}

describe('ScrollingReader preferences', () => {
  it('ends at the last image without appending completion content', () => {
    const { view } = renderReader({ pageIndex: 2 })
    expect(view.UNSAFE_getAllByType(FlatList)[0]!.props.ListFooterComponent).toBeUndefined()
    expect(screen.getByLabelText('页面缩略图导航')).toBeOnTheScreen()
    expect(screen.getByLabelText('漫画信息')).toBeOnTheScreen()
    for (const text of ['已读到最后一页', '从头重读', '返回漫画', '返回列表']) {
      expect(screen.queryByText(text)).toBeNull()
    }
  })

  it('includes the selected gap in list layouts and rendered pages', () => {
    const { view } = renderReader({
      preferences: { ...DEFAULT_READER_PREFERENCES, scrollGap: 16, scrollDirection: 'rtl' },
    })
    const list = view.UNSAFE_getAllByType(FlatList)[0]!
    expect(list.props.horizontal).toBe(false)
    expect(list.props.inverted).toBe(false)
    expect(view.UNSAFE_getByType(ReaderControls).props.direction).toBe('ltr')
    const first = list.props.getItemLayout(null, 0)
    const second = list.props.getItemLayout(null, 1)
    const last = list.props.getItemLayout(null, 2)
    expect(second.offset).toBe(first.length)
    expect(first.length - last.length).toBe(16)
    expect(list.props.renderItem({ item: '0.jpg', index: 0 }).props.pageGap).toBe(16)
    expect(list.props.renderItem({ item: '2.jpg', index: 2 }).props.pageGap).toBe(0)
  })

  it.each(['ltr', 'rtl'] as const)('uses logical horizontal offsets and original local images for %s', direction => {
    const onPageChange = jest.fn()
    const { view } = renderReader({
      onPageChange,
      localPageUris: manga.pages.map(page => `file:///downloads/${page}`),
      preferences: {
        ...DEFAULT_READER_PREFERENCES,
        scrollAxis: 'horizontal',
        scrollDirection: direction,
        scrollSize: 'narrow',
        scrollGap: 8,
      },
    })
    const list = view.UNSAFE_getAllByType(FlatList)[0]!
    expect(list.props.horizontal).toBe(true)
    expect(list.props.inverted).toBe(direction === 'rtl')
    expect(view.UNSAFE_getByType(ReaderControls).props.direction).toBe(direction)
    const image = view.UNSAFE_getAllByType(ZoomableReaderImage)[0]!
    expect(image.props.source.uri).toBe('file:///downloads/0.jpg')
    expect(image.props.height).toBe(720)
    expect(image.props.width).toBe(480)
    expect(list.props.getItemLayout(null, 1)).toEqual({ index: 1, length: 488, offset: 488 })
    expect(list.props.getItemLayout(null, 2)).toEqual({ index: 2, length: 480, offset: 976 })

    act(() => list.props.onScrollBeginDrag())
    act(() => list.props.onScrollEndDrag({ nativeEvent: { contentOffset: { x: 488, y: 0 } } }))
    expect(onPageChange).toHaveBeenLastCalledWith(1)
    act(() => list.props.onMomentumScrollEnd({ nativeEvent: { contentOffset: { x: 1066, y: 0 } } }))
    expect(onPageChange).toHaveBeenLastCalledWith(2)
  })

  it('anchors a restored RTL page while widths resolve until a manual drag', async () => {
    const scroll = jest.spyOn(FlatList.prototype, 'scrollToOffset').mockImplementation(() => {})
    const onPageChange = jest.fn()
    const { view } = renderReader({
      onPageChange,
      pageIndex: 1,
      preferences: { ...DEFAULT_READER_PREFERENCES, scrollAxis: 'horizontal', scrollDirection: 'rtl' },
    })
    const list = view.UNSAFE_getAllByType(FlatList)[0]!
    expect(list.props.initialScrollIndex).toBe(1)
    await act(async () => {
      list.props.renderItem({ index: 0 }).props.onAspectRatio(0, 1)
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
    })
    expect(scroll).toHaveBeenLastCalledWith({ offset: 844, animated: false })
    act(() => list.props.onMomentumScrollEnd({ nativeEvent: { contentOffset: { x: 0 } } }))
    expect(onPageChange).not.toHaveBeenCalled()

    fireEvent.press(screen.getByLabelText('跳转页码'))
    fireEvent.changeText(screen.getByLabelText('目标页码'), '3')
    fireEvent.press(screen.getByText('跳转'))
    expect(scroll).toHaveBeenLastCalledWith({ offset: 844 + 844 * (2 / 3), animated: false })
    expect(onPageChange).toHaveBeenLastCalledWith(2)
    act(() => list.props.onScrollBeginDrag())
    act(() => list.props.onMomentumScrollEnd({ nativeEvent: { contentOffset: { x: 0 } } }))
    expect(onPageChange).toHaveBeenLastCalledWith(0)
    view.unmount()
    scroll.mockRestore()
  })

  it('jumps to the page offset and ignores an earlier scroll completion', () => {
    const scroll = jest.spyOn(FlatList.prototype, 'scrollToOffset').mockImplementation(() => {})
    const onPageChange = jest.fn()
    const { view } = renderReader({ onPageChange })
    const list = view.UNSAFE_getAllByType(FlatList)[0]!
    // A prior manual scroll must not overwrite the explicit target.
    act(() => list.props.onScrollBeginDrag())
    // Reveal the controls again with the page tap handler.
    act(() => list.props.renderItem({ item: '0.jpg', index: 0 }).props.onTap())
    fireEvent.press(screen.getByLabelText('跳转页码'))
    fireEvent.changeText(screen.getByLabelText('目标页码'), '3')
    fireEvent.press(screen.getByText('跳转'))
    expect(scroll).toHaveBeenLastCalledWith({ offset: list.props.getItemLayout(null, 2).offset, animated: false })
    expect(onPageChange).toHaveBeenCalledWith(2)
    act(() => {
      list.props.onMomentumScrollEnd({ nativeEvent: { contentOffset: { y: 0 } } })
    })
    expect(onPageChange).toHaveBeenCalledTimes(1)
    view.unmount()
    scroll.mockRestore()
  })

  it('keeps a jump anchored as image sizes resolve, then releases it on manual scrolling', async () => {
    const scroll = jest.spyOn(FlatList.prototype, 'scrollToOffset').mockImplementation(() => {})
    const { view } = renderReader()
    const list = view.UNSAFE_getAllByType(FlatList)[0]!
    fireEvent.press(screen.getByLabelText('跳转页码'))
    fireEvent.changeText(screen.getByLabelText('目标页码'), '3')
    fireEvent.press(screen.getByText('跳转'))
    await act(async () => {
      list.props.renderItem({ item: '0.jpg', index: 0 }).props.onAspectRatio(0, 1)
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
    })
    const updatedList = view.UNSAFE_getAllByType(FlatList)[0]!
    expect(scroll).toHaveBeenLastCalledWith({ offset: updatedList.props.getItemLayout(null, 2).offset, animated: false })
    scroll.mockClear()
    act(() => updatedList.props.onContentSizeChange())
    expect(scroll).toHaveBeenCalledTimes(1)
    act(() => updatedList.props.onScrollBeginDrag())
    scroll.mockClear()
    act(() => updatedList.props.onContentSizeChange())
    expect(scroll).not.toHaveBeenCalled()
    view.unmount()
    scroll.mockRestore()
  })

  it('jumps by page number, resets zoom, and drops stale scrolling callbacks', () => {
    const scroll = jest.spyOn(FlatList.prototype, 'scrollToOffset').mockImplementation(() => {})
    const onPageChange = jest.fn()
    const { view, rerenderViewport } = renderReader({ onPageChange })
    const list = view.UNSAFE_getAllByType(FlatList)[0]!
    act(() => list.props.onScrollBeginDrag())
    act(() => list.props.renderItem({ item: '0.jpg', index: 0 }).props.onTap())
    fireEvent(screen.getByLabelText('第 1 页图片'), 'accessibilityAction', { nativeEvent: { actionName: 'increment' } })
    fireEvent.press(screen.getByLabelText('跳转页码'))
    fireEvent.changeText(screen.getByLabelText('目标页码'), '3')
    fireEvent.press(screen.getByText('跳转'))
    expect(onPageChange).toHaveBeenLastCalledWith(2)
    expect(scroll).toHaveBeenLastCalledWith({ offset: list.props.getItemLayout(null, 2).offset, animated: false })
    expect(view.UNSAFE_getAllByType(FlatList)[0]!.props.scrollEnabled).toBe(true)
    expect(screen.queryByLabelText('重置缩放')).toBeNull()
    act(() => {
      list.props.onMomentumScrollEnd({ nativeEvent: { contentOffset: { y: 0 } } })
    })
    expect(onPageChange).toHaveBeenCalledTimes(1)
    rerenderViewport({ ...stableViewport, width: 844, height: 390, epoch: 1 })
    expect(screen.queryByLabelText('目标页码')).toBeNull()
    view.unmount()
    scroll.mockRestore()
  })

  it('locks vertical scrolling while an image is zoomed', () => {
    const { view } = renderReader()
    fireEvent(
      screen.getByLabelText('第 1 页图片'),
      'accessibilityAction',
      { nativeEvent: { actionName: 'increment' } },
    )

    expect(view.UNSAFE_getAllByType(FlatList)[0]!.props.scrollEnabled).toBe(false)
    fireEvent.press(screen.getByLabelText('重置缩放'))
    expect(view.UNSAFE_getAllByType(FlatList)[0]!.props.scrollEnabled).toBe(true)
  })

  it('keeps horizontal scrolling locked until every zoomed image resets', () => {
    const { view } = renderReader({
      preferences: { ...DEFAULT_READER_PREFERENCES, scrollAxis: 'horizontal' },
    })
    const page = view.UNSAFE_getAllByType(FlatList)[0]!.props.renderItem({ index: 0 })
    act(() => page.props.onZoomChange(0, true))
    act(() => page.props.onZoomChange(1, true))
    act(() => page.props.onZoomChange(1, false))
    expect(view.UNSAFE_getAllByType(FlatList)[0]!.props.scrollEnabled).toBe(false)
    act(() => page.props.onZoomChange(0, false))
    expect(view.UNSAFE_getAllByType(FlatList)[0]!.props.scrollEnabled).toBe(true)
  })

  it('remounts at the current page for a new epoch and drops stale list callbacks', () => {
    const onPageChange = jest.fn()
    const { rerenderViewport, view } = renderReader({ pageIndex: 1, onPageChange })
    const oldList = view.UNSAFE_getAllByType(FlatList)[0]!
    const staleBeginDrag = oldList.props.onScrollBeginDrag
    const staleMomentumEnd = oldList.props.onMomentumScrollEnd

    fireEvent(
      screen.getByLabelText('第 2 页图片'),
      'accessibilityAction',
      { nativeEvent: { actionName: 'increment' } },
    )
    expect(oldList.props.scrollEnabled).toBe(false)

    rerenderViewport({
      ...stableViewport,
      width: 844,
      height: 390,
      epoch: 1,
    })

    const nextList = view.UNSAFE_getAllByType(FlatList)[0]!
    expect(screen.getByTestId('scrolling-reader-list-1')).toBeOnTheScreen()
    expect(nextList.props.initialScrollIndex).toBe(1)
    expect(nextList.props.scrollEnabled).toBe(true)
    expect(nextList.props.maintainVisibleContentPosition).toBeUndefined()
    expect(nextList.props.onScrollToIndexFailed).toBeUndefined()

    act(() => {
      staleBeginDrag()
      staleMomentumEnd({ nativeEvent: { contentOffset: { y: 0 } } })
    })
    expect(onPageChange).not.toHaveBeenCalled()
  })
})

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

function renderReader({
  pageIndex = 0,
  onPageChange = jest.fn(),
  localPageUris,
  preferences = DEFAULT_READER_PREFERENCES,
}: {
  pageIndex?: number
  onPageChange?: jest.Mock
  localPageUris?: readonly string[]
  preferences?: typeof DEFAULT_READER_PREFERENCES
} = {}) {
  const element = (viewport = stableViewport) => (
    <SafeAreaProvider initialMetrics={safeAreaMetrics}>
      <ScrollingReader
        api={{
          authorizationHeaders: () => ({ Authorization: 'Bearer token' }),
          url: (path: string) => `https://example.com${path}`,
        } as unknown as ApiClient}
        manga={manga}
        localPageUris={localPageUris}
        onBack={jest.fn()}
        onOpenSettings={jest.fn()}
        onOpenInfo={jest.fn()}
        onPageChange={onPageChange}
        onRefreshMetadata={jest.fn().mockResolvedValue(undefined)}
        pageIndex={pageIndex}
        preferences={preferences}
        modalVisible={false}
        serverUrl="https://example.com"
        userUuid="user-1"
        viewport={viewport}
      />
    </SafeAreaProvider>
  )
  const view = render(element())
  return {
    rerenderViewport: (viewport: typeof stableViewport) => view.rerender(element(viewport)),
    view,
  }
}

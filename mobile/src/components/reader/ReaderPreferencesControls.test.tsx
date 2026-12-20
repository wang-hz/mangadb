import AsyncStorage from '@react-native-async-storage/async-storage'
import { AccessibilityInfo, Alert } from 'react-native'
import { useReducedMotion, withTiming } from 'react-native-reanimated'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import { ReaderPreferencesProvider } from '@/providers/ReaderPreferencesContext'
import { PageTurnLayer } from './PageTurnLayer'
import { ReaderPreferencesControls } from './ReaderPreferencesControls'

jest.mock('react-native-reanimated', () => {
  const React = require('react')
  return {
    __esModule: true,
    default: { View: require('react-native').View },
    Easing: { bezier: () => (t: number) => t },
    ReduceMotion: { Never: 'never' },
    useAnimatedStyle: (factory: () => object) => factory(),
    useReducedMotion: jest.fn(),
    useSharedValue: (value: number) => React.useRef({ value }).current,
    withTiming: jest.fn((value: number) => value),
  }
})

describe('ReaderPreferencesControls', () => {
  beforeEach(() => {
    jest.mocked(useReducedMotion).mockReturnValue(false)
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false)
    jest.mocked(AsyncStorage.getItem).mockResolvedValue(null)
    jest.mocked(AsyncStorage.setItem).mockResolvedValue(undefined)
  })

  async function renderControls(onDefaultModeChange = jest.fn()) {
    render(
      <ReaderPreferencesProvider>
        <ReaderPreferencesControls onDefaultModeChange={onDefaultModeChange} />
      </ReaderPreferencesProvider>,
    )
    await waitFor(() => expect(screen.getByLabelText('横向翻页')).not.toBeDisabled())
    return onDefaultModeChange
  }

  const select = async (label: string) => {
    fireEvent.press(screen.getByLabelText(label))
    await waitFor(() => {
      expect(screen.getByLabelText(label)).not.toBeDisabled()
      expect(screen.getByLabelText(label).props.accessibilityState.checked).toBe(true)
    })
  }

  it.each([false, true])('shares the reading content without brightness controls when dark=%s', async dark => {
    render(
      <ReaderPreferencesProvider>
        <ReaderPreferencesControls dark={dark} />
      </ReaderPreferencesProvider>,
    )
    await waitFor(() => expect(screen.getByLabelText('横向翻页')).not.toBeDisabled())

    expect(screen.getAllByRole('header').map(header => header.props.children)).toEqual([
      '阅读方式', '画面', '交互',
    ])
    expect(screen.getByLabelText('阅读模式')).toBeOnTheScreen()
    expect(screen.getByText(/设置保存在本机/)).toBeOnTheScreen()
    expect(screen.queryByText('默认阅读模式')).toBeNull()
    expect(screen.queryByText('阅读画面亮度')).toBeNull()
    expect(screen.queryByLabelText('夜间')).toBeNull()
  })

  it('updates every reading preference', async () => {
    const onDefaultModeChange = await renderControls()
    expect(screen.queryByText('滚动页间距')).toBeNull()
    await select('从右到左')
    await select('铺满屏幕')
    await select('竖向翻页')
    expect(screen.queryByText('阅读方向')).toBeNull()
    await select('自动')
    expect(screen.getByText('双页顺序')).toBeOnTheScreen()
    fireEvent(screen.getByLabelText('首张单独显示'), 'valueChange', false)
    await waitFor(() => expect(screen.getByLabelText('横向滚动')).not.toBeDisabled())
    await select('纵向滚动')
    expect(onDefaultModeChange).toHaveBeenCalledWith('scroll')
    expect(screen.getByText('阅读宽度')).toBeOnTheScreen()
    expect(screen.queryByText('页面布局')).toBeNull()
    await select('横向滚动')
    expect(screen.getByText('阅读高度')).toBeOnTheScreen()
    expect(screen.getByLabelText('从左到右').props.accessibilityState.checked).toBe(true)
    await select('从右到左')
    await select('宽')
    await select('大')
    await select('5 秒')
    await select('3 倍')
    fireEvent(screen.getByLabelText('阅读时保持屏幕常亮'), 'valueChange', true)
    await waitFor(() => expect(screen.getByLabelText('阅读时保持屏幕常亮')).not.toBeDisabled())

    const saved = JSON.parse(jest.mocked(AsyncStorage.setItem).mock.calls.at(-1)![1])
    expect(saved).toMatchObject({
      defaultMode: 'scroll',
      pagedAxis: 'vertical',
      pagedDirection: 'rtl',
      pagedLayout: 'auto',
      firstPageAlone: false,
      pagedFit: 'cover',
      scrollAxis: 'horizontal',
      scrollDirection: 'rtl',
      scrollSize: 'wide',
      scrollGap: 16,
      controlsAutoHideMs: 5000,
      doubleTapZoomScale: 3,
      keepAwake: true,
    })
  })

  it('previews each effect and speed change once, independently of the current book', async () => {
    const onModeChange = await renderControls()
    expect(screen.getByLabelText('平移').props.accessibilityState.checked).toBe(true)
    expect(screen.getByLabelText('标准').props.accessibilityState.checked).toBe(true)
    expect(withTiming).not.toHaveBeenCalled()
    fireEvent.press(screen.getByLabelText('重播翻页动画'))
    expect(withTiming).toHaveBeenCalledTimes(1)
    expect(withTiming).toHaveBeenLastCalledWith(1, expect.objectContaining({ duration: 250 }))
    expect(AsyncStorage.setItem).not.toHaveBeenCalled()

    await select('覆盖')
    await select('舒缓')
    expect(withTiming).toHaveBeenCalledTimes(3)
    expect(withTiming).toHaveBeenLastCalledWith(1, expect.objectContaining({ duration: 400 }))
    await select('无动画')
    expect(screen.queryByText('动画速度')).toBeNull()
    fireEvent.press(screen.getByLabelText('切换示例页'))
    expect(withTiming).toHaveBeenCalledTimes(3)
    await select('揭开')
    expect(screen.getByLabelText('舒缓').props.accessibilityState.checked).toBe(true)
    await select('淡入淡出')
    await select('快速')
    expect(withTiming).toHaveBeenCalledTimes(6)
    expect(withTiming).toHaveBeenLastCalledWith(1, expect.objectContaining({ duration: 150 }))
    const saved = JSON.parse(jest.mocked(AsyncStorage.setItem).mock.calls.at(-1)![1])
    expect(saved).toMatchObject({ pageAnimation: 'fade', pageAnimationDuration: 150 })
    expect(onModeChange).not.toHaveBeenCalled()
  })

  it('follows horizontal RTL and vertical paging, and hides the preview and options when scrolling', async () => {
    jest.mocked(AsyncStorage.getItem).mockResolvedValue(JSON.stringify({
      pageAnimation: 'cover', pageAnimationDuration: 400, pagedDirection: 'rtl',
    }))
    await renderControls()
    const preview = () => screen.UNSAFE_getAllByType(PageTurnLayer)[0]!.props
    expect(preview()).toMatchObject({ effect: 'cover', vertical: false, rtl: true })
    expect(withTiming).not.toHaveBeenCalled()
    await select('竖向翻页')
    expect(preview()).toMatchObject({ vertical: true, rtl: false })
    for (const mode of ['纵向滚动', '横向滚动']) {
      await select(mode)
      expect(screen.queryByText('翻页动画')).toBeNull()
      expect(screen.queryByText('动画速度')).toBeNull()
      expect(screen.queryByLabelText('重播翻页动画')).toBeNull()
    }
    await select('横向翻页')
    expect(withTiming).not.toHaveBeenCalled()
    expect(screen.getByLabelText('覆盖').props.accessibilityState.checked).toBe(true)
    expect(screen.getByLabelText('舒缓').props.accessibilityState.checked).toBe(true)
  })

  it('respects reduced motion without losing the saved effect or duration', async () => {
    jest.mocked(useReducedMotion).mockReturnValue(true)
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true)
    await renderControls()
    await select('揭开')
    await select('舒缓')
    fireEvent.press(screen.getByLabelText('切换示例页'))
    expect(screen.getByText(/系统已开启减少动态效果/)).toBeOnTheScreen()
    expect(withTiming).not.toHaveBeenCalled()
    const saved = JSON.parse(jest.mocked(AsyncStorage.setItem).mock.calls.at(-1)![1])
    expect(saved).toMatchObject({ pageAnimation: 'reveal', pageAnimationDuration: 400 })
  })

  it('restores the prior animation and speed after a failed preference write', async () => {
    await renderControls()
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    jest.mocked(AsyncStorage.setItem).mockRejectedValueOnce(new Error('disk unavailable'))
    await act(async () => { fireEvent.press(screen.getByLabelText('无动画')) })
    expect(screen.getByLabelText('平移').props.accessibilityState.checked).toBe(true)
    expect(screen.getByLabelText('标准').props.accessibilityState.checked).toBe(true)
    expect(alert).toHaveBeenCalled()
    alert.mockRestore()
  })

  it('updates the running preview when system motion changes without rewriting preferences', async () => {
    await renderControls()
    const subscribe: (event: 'reduceMotionChanged', handler: (enabled: boolean) => void) => void =
      AccessibilityInfo.addEventListener
    const motion = jest.mocked(subscribe).mock.calls.find(([event]) => event === 'reduceMotionChanged')![1]
    act(() => motion(true))
    fireEvent.press(screen.getByLabelText('切换示例页'))
    expect(withTiming).not.toHaveBeenCalled()
    act(() => motion(false))
    fireEvent.press(screen.getByLabelText('重播翻页动画'))
    expect(withTiming).toHaveBeenCalledWith(1, expect.objectContaining({ duration: 250 }))
    expect(AsyncStorage.setItem).not.toHaveBeenCalled()
  })

  it('uses the current mode for selection and failure rollback inside the reader', async () => {
    const onModeChange = jest.fn()
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    render(
      <ReaderPreferencesProvider>
        <ReaderPreferencesControls dark currentMode="scroll" onDefaultModeChange={onModeChange} />
      </ReaderPreferencesProvider>,
    )
    await waitFor(() => expect(screen.getByLabelText('横向翻页')).not.toBeDisabled())
    expect(screen.getByLabelText('纵向滚动').props.accessibilityState.checked).toBe(true)
    jest.mocked(AsyncStorage.setItem).mockRejectedValueOnce(new Error('disk unavailable'))
    await act(async () => { fireEvent.press(screen.getByLabelText('横向翻页')) })
    expect(onModeChange).toHaveBeenNthCalledWith(1, 'paged')
    expect(onModeChange).toHaveBeenNthCalledWith(2, 'scroll')
    expect(alert).toHaveBeenCalled()
    alert.mockRestore()
  })

  it('restores the previous value and alerts when persistence fails', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    const onDefaultModeChange = await renderControls()
    jest.mocked(AsyncStorage.setItem).mockRejectedValueOnce(new Error('disk unavailable'))

    await act(async () => { fireEvent.press(screen.getByLabelText('纵向滚动')) })
    await waitFor(() => expect(alert).toHaveBeenCalledWith(
      '无法保存阅读设置',
      '设置已恢复，请检查本机存储后重试。',
    ))
    expect(onDefaultModeChange).toHaveBeenNthCalledWith(1, 'scroll')
    expect(onDefaultModeChange).toHaveBeenNthCalledWith(2, 'paged')
    expect(screen.getByLabelText('横向翻页').props.accessibilityState.checked).toBe(true)
  })
})

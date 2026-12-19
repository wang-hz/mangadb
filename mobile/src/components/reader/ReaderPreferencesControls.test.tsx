import AsyncStorage from '@react-native-async-storage/async-storage'
import { Alert } from 'react-native'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import { ReaderPreferencesProvider } from '@/providers/ReaderPreferencesContext'
import { ReaderPreferencesControls } from './ReaderPreferencesControls'

describe('ReaderPreferencesControls', () => {
  beforeEach(() => {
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

    const select = async (label: string) => {
      fireEvent.press(screen.getByLabelText(label))
      await waitFor(() => {
        expect(screen.getByLabelText(label)).not.toBeDisabled()
        expect(screen.getByLabelText(label).props.accessibilityState.checked).toBe(true)
      })
    }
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

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import { Alert } from 'react-native'
import { FavoriteButton } from './FavoriteButton'
import { FavoriteFolderDialog } from './FavoriteFolderDialog'

const mockFolder = {
  uuid: 'f1', name: 'Default', mangaUuids: ['m1'],
  createdAt: '2026-12-20T10:00:00.000Z', updatedAt: '2026-12-21T10:00:00.000Z',
}
const mockFavorites = {
  isFavorite: () => true,
  folders: [mockFolder, { ...mockFolder, uuid: 'f2', name: '旅行', mangaUuids: [] }],
  loaded: true,
  supported: true,
  setFavorite: jest.fn(async () => {}),
  saveFolder: jest.fn(async () => 'f2'),
  deleteFolder: jest.fn(async () => {}),
}

jest.mock('@/hooks/useFavorites', () => ({ useFavorites: () => mockFavorites }))

it('edits all memberships from the manga heart', async () => {
  render(<FavoriteButton name="Manga" kind="manga" uuid="m1" />)
  fireEvent.press(screen.getByRole('button', { name: '编辑收藏 Manga' }))
  expect(screen.getByRole('checkbox', { name: 'Default' })).toBeChecked()
  fireEvent.press(screen.getByRole('checkbox', { name: '旅行' }))
  fireEvent.press(screen.getByText('保存'))
  await waitFor(() => expect(screen.queryByText('保存')).toBeNull())
  expect(mockFavorites.setFavorite).toHaveBeenCalledWith('manga', 'm1', true, ['f1', 'f2'])
})

it('displays dates, edits only the name and requires confirmation before removal', async () => {
  const filter = jest.fn()
  render(<FavoriteFolderDialog onClose={jest.fn()} onFilter={filter} />)
  expect(screen.getAllByText(/^创建时间/)).toHaveLength(2)
  expect(screen.getAllByText(/^更新时间/)).toHaveLength(2)
  const input = screen.getByLabelText('收藏夹名称')
  fireEvent.changeText(input, '  历史 ')
  await act(async () => { fireEvent.press(screen.getByText('新建收藏夹')) })
  expect(mockFavorites.saveFolder).toHaveBeenCalledWith('历史', undefined)
  fireEvent.press(screen.getByLabelText('重命名 旅行'))
  expect(input.props.value).toBe('旅行')
  fireEvent.changeText(input, '待读')
  await act(async () => { fireEvent.press(screen.getByText('重命名')) })
  expect(mockFavorites.saveFolder).toHaveBeenCalledWith('待读', 'f2')

  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
  fireEvent.press(screen.getByLabelText('删除 旅行'))
  expect(mockFavorites.deleteFolder).not.toHaveBeenCalled()
  await act(async () => { alert.mock.calls[0]?.[2]?.find(button => button.style === 'destructive')?.onPress?.() })
  expect(mockFavorites.deleteFolder).toHaveBeenCalledWith('f2')
  alert.mockRestore()
  fireEvent.press(screen.getByRole('button', { name: 'Default' }))
  expect(filter).toHaveBeenCalledWith('f1')
})

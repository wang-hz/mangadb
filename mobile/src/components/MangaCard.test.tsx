import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import type { ApiClient } from '@/api/client'
import { MangaCard } from '@/components/MangaCard'
import { useDownloadManifest } from '@/downloads/DownloadContext'
import { createDownloadManifest } from '@/downloads/types'

jest.mock('expo-image', () => ({ Image: () => null }))
jest.mock('@/downloads/DownloadContext', () => ({ useDownloadManifest: jest.fn() }))
const mockIsFavorite = jest.fn()
const mockSetFavorite = jest.fn()
jest.mock('@/hooks/useFavorites', () => ({
  useFavorites: () => ({ isFavorite: mockIsFavorite, setFavorite: mockSetFavorite, loaded: true }),
}))

const manga = {
      uuid: 'manga-1',
      displayTitle: 'Manga',
      originalTitle: 'Manga',
      publishDate: null,
      cover: 0,
      createAt: '2026-07-01T00:00:00.000Z',
      updateAt: '2026-07-27T00:00:00.000Z',
}

describe('MangaCard states', () => {
  beforeEach(() => {
    jest.mocked(useDownloadManifest).mockReturnValue(null)
    mockIsFavorite.mockReturnValue(false)
    mockSetFavorite.mockResolvedValue(undefined)
  })

  it('shows completed offline state', () => {
    const manifest = createDownloadManifest({
      serverUrl: 'https://example.com',
      userUuid: 'user-1',
    }, {
      ...manga,
      fullname: 'manga',
      pages: ['0.jpg'],
      mangaTags: [],
    })
    manifest.state = 'completed'
    manifest.pages[0]!.state = 'completed'
    jest.mocked(useDownloadManifest).mockReturnValue(manifest)

    render(
      <MangaCard
        api={{
          url: (path: string) => `https://example.com${path}`,
          authorizationHeaders: () => ({}),
        } as unknown as ApiClient}
        manga={manga}
        serverUrl="https://example.com"
        userUuid="user-1"
        width={160}
      />,
    )

    expect(screen.getByText('已下载')).toBeOnTheScreen()
    expect(screen.getByText('未开始')).toBeOnTheScreen()
  })

  it('shows reading progress and completed state', () => {
    const view = renderCard({
      pageCount: 10,
      pageIndex: 3,
      state: 'reading',
    })
    expect(screen.getByText('阅读中 · 40%')).toBeOnTheScreen()

    view.rerender(renderCardElement({
      pageCount: 10,
      pageIndex: 9,
      state: 'completed',
    }))
    expect(screen.getByText('已完成')).toBeOnTheScreen()
  })

  it('cancels a favorite without opening the manga', async () => {
    mockIsFavorite.mockReturnValue(true)
    const onOpen = jest.fn()
    render(renderCardElement(undefined, onOpen))
    const favoriteButton = screen.getByRole('button', { name: '取消收藏 Manga' })
    expect(favoriteButton).toBeSelected()

    fireEvent.press(favoriteButton)

    await waitFor(() => expect(favoriteButton).toBeEnabled())
    expect(mockSetFavorite).toHaveBeenCalledWith('manga', manga.uuid, false)
    expect(onOpen).not.toHaveBeenCalled()
  })
})

function renderCard(progress?: Parameters<typeof MangaCard>[0]['progress']) {
  return render(renderCardElement(progress))
}

function renderCardElement(
  progress?: Parameters<typeof MangaCard>[0]['progress'],
  onPress?: (uuid: string) => void,
) {
  return (
    <MangaCard
      api={{
        url: (path: string) => `https://example.com${path}`,
        authorizationHeaders: () => ({}),
      } as unknown as ApiClient}
      manga={manga}
      onPress={onPress}
      progress={progress}
      serverUrl="https://example.com"
      userUuid="user-1"
      width={160}
    />
  )
}

import { getManga, getMangas, nextMangaPage, uniqueMangas } from './mangas'
import type { ApiClient } from './client'
import type { MangaSummary, PageResult } from './types'

describe('manga API', () => {
  it('requests a summary page with encoded search and sort values', async () => {
    const request = jest.fn().mockResolvedValue({ items: [], total: 0, page: 2, limit: 24 })
    const client = { request } as unknown as ApiClient
    const controller = new AbortController()

    await getMangas(client, {
      page: 2,
      search: '  科幻 漫画  ',
      sortBy: 'updateAt',
      sortOrder: 'desc',
    }, controller.signal)

    expect(request).toHaveBeenCalledWith(
      '/api/mangadb/mangas?page=2&limit=24&sortBy=updateAt&sortOrder=desc&view=summary&search=%E7%A7%91%E5%B9%BB+%E6%BC%AB%E7%94%BB',
      { signal: controller.signal },
    )
  })

  it('encodes a manga detail identifier', async () => {
    const request = jest.fn().mockResolvedValue({
      uuid: 'manga/id',
      fullname: '/data/manga',
      displayTitle: 'Title',
      originalTitle: 'Original',
      publishDate: null,
      pages: ['one.jpg'],
      cover: 0,
      createAt: '2026-01-01T00:00:00.000Z',
      updateAt: '2026-01-02T00:00:00.000Z',
      mangaTags: [],
    })
    const client = { request } as unknown as ApiClient

    await getManga(client, 'manga/id')
    expect(request).toHaveBeenCalledWith('/api/mangadb/mangas/manga%2Fid', { signal: undefined })
  })

  it('encodes combined server-side tag and publication-year filters', async () => {
    const request = jest.fn().mockResolvedValue({ items: [], total: 0, page: 1, limit: 24 })
    const client = { request } as unknown as ApiClient

    await getMangas(client, {
      page: 1,
      sortBy: 'publishDate',
      sortOrder: 'asc',
      tagUuids: ['tag-one', 'tag-two'],
      publishYearFrom: 1990,
      publishYearTo: 2026,
    })

    expect(request.mock.calls[0][0]).toContain('tagUuids=tag-one%2Ctag-two')
    expect(request.mock.calls[0][0]).toContain('publishYearFrom=1990')
    expect(request.mock.calls[0][0]).toContain('publishYearTo=2026')
  })

  it('requests only the authenticated user’s favorite manga', async () => {
    const request = jest.fn().mockResolvedValue({ items: [], total: 0, page: 1, limit: 24 })
    await getMangas({ request } as unknown as ApiClient, {
      page: 1, sortBy: 'updateAt', sortOrder: 'desc', favoriteUserUuid: 'user-1', favoriteFolderUuid: 'folder-1',
    })
    expect(request).toHaveBeenCalledWith(
      expect.stringContaining('&favoriteOnly=true&favoriteFolderUuid=folder-1'),
      { signal: undefined, headers: { 'X-MangaDB-User': 'user-1' } },
    )
  })

  it('rejects invalid page and tag arrays instead of passing them to the reader', async () => {
    const request = jest.fn().mockResolvedValue({
      uuid: 'manga-1',
      fullname: '/data/manga',
      displayTitle: 'Title',
      originalTitle: 'Original',
      publishDate: null,
      pages: ['one.jpg', 2, 'three.jpg'],
      cover: 0,
      createAt: '2026-01-01T00:00:00.000Z',
      updateAt: '2026-01-02T00:00:00.000Z',
      mangaTags: [{ tag: { uuid: 'tag-1', name: '科幻', tagType: { uuid: 'type-1', name: '题材' } } }, {}],
    })
    const client = { request } as unknown as ApiClient

    await expect(getManga(client, 'manga-1')).rejects.toMatchObject({
      name: 'ApiError',
      status: 502,
    })
  })

  it('rejects a malformed successful manga page', async () => {
    const request = jest.fn().mockResolvedValue({ items: null, total: 1, page: 1, limit: 24 })
    const client = { request } as unknown as ApiClient

    await expect(getMangas(client, {
      page: 1,
      sortBy: 'updateAt',
      sortOrder: 'desc',
    })).rejects.toMatchObject({ status: 502 })
  })

  it('continues until all reported items are loaded and stops on an empty page', () => {
    const page = (number: number, count: number, total: number): PageResult<MangaSummary> => ({
      items: Array.from({ length: count }, (_, index) => ({ uuid: `${number}-${index}` })) as MangaSummary[],
      total,
      page: number,
      limit: 24,
    })
    const first = page(1, 24, 25)
    const second = page(2, 1, 25)
    const staleEmpty = page(2, 0, 25)

    expect(nextMangaPage(first, [first])).toBe(2)
    expect(nextMangaPage(second, [first, second])).toBeUndefined()
    expect(nextMangaPage(staleEmpty, [first, staleEmpty])).toBeUndefined()
  })

  it('deduplicates items when offset pages shift between requests', () => {
    const manga = (uuid: string) => ({ uuid }) as MangaSummary
    const pages: PageResult<MangaSummary>[] = [
      { items: [manga('one'), manga('two')], total: 3, page: 1, limit: 2 },
      { items: [manga('two'), manga('three')], total: 3, page: 2, limit: 2 },
    ]
    const lastPage = pages[1]
    if (!lastPage) throw new Error('missing test page')

    expect(uniqueMangas(pages).map(item => item.uuid)).toEqual(['one', 'two', 'three'])
    expect(nextMangaPage(lastPage, pages)).toBeUndefined()
  })
})

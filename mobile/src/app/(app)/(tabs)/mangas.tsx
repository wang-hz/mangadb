import { Ionicons } from '@expo/vector-icons'
import { useInfiniteQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useCallback, useMemo, useState } from 'react'
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native'
import { ApiError } from '@/api/client'
import { getMangas, nextMangaPage, uniqueMangas } from '@/api/mangas'
import type { MangaSortBy, MangaSummary, SortOrder } from '@/api/types'
import { MangaCard } from '@/components/MangaCard'
import { FavoriteFilter } from '@/components/catalog/FavoriteFilter'
import { MangaSortControls } from '@/components/catalog/MangaSortControls'
import { PrimaryButton } from '@/components/PrimaryButton'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { useFavorites } from '@/hooks/useFavorites'
import { useCatalogFilters } from '@/hooks/useCatalogFilters'
import { useAdaptiveGridAnchor } from '@/hooks/useAdaptiveGridAnchor'
import { useRecentReading } from '@/hooks/useRecentReading'
import { useSession } from '@/session/SessionContext'
import { colors } from '@/theme/colors'
import { adaptiveGridLayout } from '@/utils/grid'

const GRID_PADDING = 12
const GRID_GAP = 12

export default function MangasScreen() {
  const { width } = useWindowDimensions()
  const { api, auth, serverUrl } = useSession()
  const catalog = useCatalogFilters(serverUrl, auth?.user.uuid)
  const { filters } = catalog
  const debouncedSearch = useDebouncedValue(filters.search.trim(), 350)
  const recentReading = useRecentReading(serverUrl, auth?.user.uuid)
  const favorites = useFavorites()
  const [favoriteOnly, setFavoriteOnly] = useState(false)
  const [folderId, setFolderId] = useState<string>()
  const folder = favorites.folders?.find(item => item.uuid === folderId)
  const folderMangas = useMemo(() => folder && new Set(folder.mangaUuids), [folder])
  const filteringFavorites = favoriteOnly && favorites.supported === true
  const favoriteUserUuid = filteringFavorites ? auth?.user.uuid : undefined
  const grid = useMemo(() => adaptiveGridLayout(width, {
    horizontalPadding: GRID_PADDING,
    gap: GRID_GAP,
  }), [width])

  const query = useInfiniteQuery({
    queryKey: [
      'mangas',
      serverUrl,
      auth?.user.uuid,
      {
        search: debouncedSearch,
        sortBy: filters.sortBy,
        sortOrder: filters.sortOrder,
        ...(filteringFavorites ? { favoriteOnly: true } : {}),
        ...(folder && filteringFavorites ? { favoriteFolderUuid: folder.uuid } : {}),
      },
    ],
    queryFn: ({ pageParam, signal }) => getMangas(api!, {
      page: pageParam,
      search: debouncedSearch,
      sortBy: filters.sortBy,
      sortOrder: filters.sortOrder,
      ...(favoriteUserUuid ? { favoriteUserUuid } : {}),
      ...(folder && filteringFavorites ? { favoriteFolderUuid: folder.uuid } : {}),
    }, signal),
    initialPageParam: 1,
    getNextPageParam: nextMangaPage,
    enabled: Boolean(api && auth && serverUrl && catalog.loaded),
  })

  const loadedMangas = useMemo(
    () => uniqueMangas(query.data?.pages ?? []),
    [query.data],
  )
  const mangas = filteringFavorites
    ? loadedMangas.filter(({ uuid }) => !favorites.isPendingRemoval('manga', uuid) &&
        (!folderMangas || folderMangas.has(uuid)) && (!query.isStale || favorites.isFavorite('manga', uuid)))
    : loadedMangas
  const progressByManga = useMemo(
    () => new Map(recentReading.allEntries.map(entry => [entry.mangaUuid, entry])),
    [recentReading.allEntries],
  )
  const gridAnchor = useAdaptiveGridAnchor<MangaSummary>(grid.columns, mangas.length)
  const total = Math.max(0, (query.data?.pages[0]?.total ?? 0) - (loadedMangas.length - mangas.length))
  const cardWidth = grid.cardWidth
  const openManga = useCallback((uuid: string) => {
    router.push({ pathname: '/(app)/manga/[uuid]', params: { uuid } })
  }, [])
  const loadMore = () => {
    if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage()
  }
  return (
    <FlatList
      columnWrapperStyle={styles.row}
      contentContainerStyle={styles.content}
      data={mangas}
      initialNumToRender={8}
      key={gridAnchor.key}
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      keyExtractor={item => item.uuid}
      ListEmptyComponent={(
        <LibraryState
          error={query.error}
          favoriteOnly={filteringFavorites}
          loading={query.isPending}
          offline={query.fetchStatus === 'paused' && filteringFavorites && !query.data}
          onRetry={() => { void query.refetch() }}
          searching={Boolean(debouncedSearch)}
        />
      )}
      ListFooterComponent={query.isFetchingNextPage
        ? <ActivityIndicator color={colors.brand} style={styles.footer} />
        : query.isFetchNextPageError
          ? (
              <View style={styles.pageError}>
                <Text style={styles.pageErrorText}>下一页加载失败</Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => { void query.fetchNextPage() }}
                  style={styles.pageRetry}
                >
                  <Text style={styles.pageRetryText}>重试</Text>
                </Pressable>
              </View>
            )
          : mangas.length > 0 && !query.hasNextPage
            ? <Text style={styles.endText}>已加载全部 {total} 本漫画</Text>
            : null}
      ListHeaderComponent={(
        <LibraryHeader
          countLabel={total > 0 ? `共 ${total} 本` : '漫画库'}
          favoriteOnly={filteringFavorites}
          onChangeSearch={search => catalog.updateFilters({ ...filters, search })}
          onChangeSort={sortBy => catalog.updateFilters({ ...filters, sortBy })}
          onToggleOrder={() => catalog.updateFilters({
            ...filters,
            sortOrder: filters.sortOrder === 'desc' ? 'asc' : 'desc',
          })}
          folderName={folder?.name}
          onFilterFolder={uuid => {
            gridAnchor.listRef.current?.scrollToOffset({ offset: 0, animated: false })
            setFolderId(uuid)
            setFavoriteOnly(true)
          }}
          onToggleFavorite={() => {
            setFolderId(undefined)
            gridAnchor.listRef.current?.scrollToOffset({ offset: 0, animated: false })
            setFavoriteOnly(current => !current)
          }}
          search={filters.search}
          sortBy={filters.sortBy}
          sortOrder={filters.sortOrder}
        />
      )}
      maxToRenderPerBatch={8}
      numColumns={grid.columns}
      onEndReached={loadMore}
      onEndReachedThreshold={0.45}
      onScrollToIndexFailed={gridAnchor.onScrollToIndexFailed}
      onViewableItemsChanged={gridAnchor.onViewableItemsChanged}
      ref={gridAnchor.listRef}
      refreshControl={(
        <RefreshControl
          colors={[colors.brand]}
          onRefresh={() => {
            void favorites.refresh()
            void query.refetch()
          }}
          refreshing={query.isRefetching && !query.isFetchingNextPage}
          tintColor={colors.brand}
        />
      )}
      removeClippedSubviews={Platform.OS === 'android'}
      renderItem={({ item }) => (
        <MangaCard
          api={api!}
          serverUrl={serverUrl!}
          userUuid={auth!.user.uuid}
          manga={item}
          onPress={openManga}
          progress={progressByManga.get(item.uuid)}
          width={cardWidth}
        />
      )}
      style={styles.list}
      windowSize={7}
    />
  )
}

interface LibraryHeaderProps {
  search: string
  sortBy: MangaSortBy
  sortOrder: SortOrder
  countLabel: string
  favoriteOnly: boolean
  onChangeSearch: (value: string) => void
  onChangeSort: (value: MangaSortBy) => void
  onToggleOrder: () => void
  folderName?: string
  onFilterFolder: (uuid?: string) => void
  onToggleFavorite: () => void
}

function LibraryHeader({
  countLabel,
  favoriteOnly,
  search,
  sortBy,
  sortOrder,
  onChangeSearch,
  onChangeSort,
  onToggleOrder,
  onToggleFavorite,
  folderName,
  onFilterFolder,
}: LibraryHeaderProps) {
  return (
    <View style={styles.header}>
      <View style={styles.searchBox}>
        <Ionicons color={colors.muted} name="search" size={20} />
        <TextInput
          accessibilityLabel="搜索漫画"
          autoCorrect={false}
          clearButtonMode="while-editing"
          onChangeText={onChangeSearch}
          placeholder="搜索标题"
          placeholderTextColor={colors.muted}
          returnKeyType="search"
          style={styles.searchInput}
          value={search}
        />
      </View>
      <MangaSortControls
        onChangeSort={onChangeSort}
        onToggleOrder={onToggleOrder}
        sortBy={sortBy}
        sortOrder={sortOrder}
      />
      <FavoriteFilter
        active={favoriteOnly}
        onToggle={onToggleFavorite}
        folderName={folderName}
        onFilterFolder={onFilterFolder}
      />
      <Text style={styles.count}>{countLabel}</Text>
    </View>
  )
}

interface LibraryStateProps {
  loading: boolean
  error: Error | null
  searching: boolean
  favoriteOnly: boolean
  offline: boolean
  onRetry: () => void
}

function LibraryState({
  loading,
  error,
  searching,
  favoriteOnly,
  offline,
  onRetry,
}: LibraryStateProps) {
  if (offline) {
    return (
      <View style={styles.state}>
        <Ionicons color={colors.muted} name="cloud-offline-outline" size={42} />
        <Text style={styles.stateTitle}>联网后可查看收藏</Text>
      </View>
    )
  }
  if (loading) {
    return (
      <View style={styles.state}>
        <ActivityIndicator color={colors.brand} size="large" />
        <Text style={styles.stateTitle}>正在加载漫画</Text>
      </View>
    )
  }
  if (error) {
    return (
      <View style={styles.state}>
        <Ionicons color={colors.danger} name="cloud-offline-outline" size={42} />
        <Text style={styles.stateTitle}>漫画加载失败</Text>
        <Text style={styles.stateMessage}>{libraryErrorMessage(error)}</Text>
        <PrimaryButton onPress={onRetry}>重试</PrimaryButton>
      </View>
    )
  }
  return (
    <View style={styles.state}>
      <Ionicons color={colors.muted} name="library-outline" size={42} />
      <Text style={styles.stateTitle}>
        {searching ? '没有匹配的漫画' : favoriteOnly ? '还没有收藏的漫画' : '漫画库还是空的'}
      </Text>
      <Text style={styles.stateMessage}>
        {searching ? '换个关键词再试试。' : favoriteOnly ? '关闭筛选可浏览全部漫画。' : '服务器中添加漫画后，可在这里下拉刷新。'}
      </Text>
    </View>
  )
}

function libraryErrorMessage(error: Error): string {
  if (error instanceof ApiError) {
    if (error.status === 403) return '当前账号没有浏览漫画的权限。'
    if (error.status === 404) return '服务器不支持移动端漫画列表接口。'
    return error.message
  }
  return '请检查网络连接后重试。'
}

const styles = StyleSheet.create({
  list: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    flexGrow: 1,
    gap: GRID_GAP,
    padding: GRID_PADDING,
    paddingBottom: 28,
  },
  row: {
    gap: GRID_GAP,
  },
  header: {
    gap: 12,
    marginBottom: 2,
  },
  searchBox: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingHorizontal: 13,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.surface,
  },
  searchInput: {
    flex: 1,
    color: colors.text,
    fontSize: 16,
  },
  count: {
    color: colors.muted,
    fontSize: 13,
  },
  state: {
    minHeight: 340,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingHorizontal: 28,
  },
  stateTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '700',
    textAlign: 'center',
  },
  stateMessage: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  footer: {
    paddingVertical: 18,
  },
  pageError: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 14,
  },
  pageErrorText: {
    color: colors.danger,
    fontSize: 13,
  },
  pageRetry: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#e8f2ff',
  },
  pageRetryText: {
    color: colors.brand,
    fontSize: 13,
    fontWeight: '700',
  },
  endText: {
    paddingVertical: 14,
    color: colors.muted,
    fontSize: 12,
    textAlign: 'center',
  },
})

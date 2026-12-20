import { Ionicons } from '@expo/vector-icons'
import { useEffect, useRef, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { ApiClient } from '@/api/client'
import type { MangaDetail } from '@/api/types'
import type { PagedDirection } from '@/storage/readerPreferences'
import { ReaderProgressControls } from './ReaderProgressControls'
import { ReaderThumbnails } from './ReaderThumbnails'
import { ReaderTopBar } from './ReaderTopBar'
import { readerChrome } from './readerChrome'

interface ReaderControlsProps {
  manga: MangaDetail
  api: ApiClient
  serverUrl: string
  userUuid: string
  localPageUris?: readonly string[]
  paging?: {
    vertical: boolean
    pages: readonly number[]
    previous: number | undefined
    next: number | undefined
    onTurn: (delta: -1 | 1) => void
  }
  direction: PagedDirection
  pageIndex: number
  onBack: () => void
  onOpenInfo: () => void
  onOpenSettings: () => void
  onJump: (pageIndex: number) => void
  onInteractionChange: (interacting: boolean) => void
}

export function ReaderControls({
  manga, api, serverUrl, userUuid, localPageUris, paging, direction, pageIndex,
  onBack, onOpenInfo, onOpenSettings, onJump, onInteractionChange,
}: ReaderControlsProps) {
  const insets = useSafeAreaInsets()
  const [progressInteracting, setProgressInteracting] = useState(false)
  const [thumbnailsInteracting, setThumbnailsInteracting] = useState(false)
  const interactionRef = useRef(onInteractionChange)
  interactionRef.current = onInteractionChange
  useEffect(() => {
    interactionRef.current(progressInteracting || thumbnailsInteracting)
  }, [progressInteracting, thumbnailsInteracting])
  useEffect(() => () => interactionRef.current(false), [])
  const rtl = direction === 'rtl'
  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      <View style={[styles.top, { top: insets.top + 8, left: insets.left + 12, right: insets.right + 12 }]}>
        <ReaderTopBar title={manga.displayTitle} onBack={onBack} onOpenInfo={onOpenInfo} onOpenSettings={onOpenSettings} />
      </View>
      <View style={[styles.bottom, {
        bottom: Math.max(insets.bottom, 8), left: insets.left + 12, right: insets.right + 12,
        top: insets.top + 76,
      }]} pointerEvents="box-none">
        <ScrollView style={styles.panel} contentContainerStyle={styles.content} bounces={false}>
          <ReaderThumbnails
            api={api}
            manga={manga}
            serverUrl={serverUrl}
            userUuid={userUuid}
            localPageUris={localPageUris}
            pageIndex={pageIndex}
            direction={direction}
            onJump={onJump}
            onInteractionChange={setThumbnailsInteracting}
          />
          <View style={styles.progress}>
            {paging ? (
              <PageButton
                delta={rtl ? 1 : -1}
                target={rtl ? paging.next : paging.previous}
                icon={paging.vertical ? 'chevron-up' : 'chevron-back'}
                onTurn={paging.onTurn}
              />
            ) : null}
            <ReaderProgressControls
              pageIndex={pageIndex}
              pageCount={manga.pages.length}
              spread={paging?.pages}
              onJump={onJump}
              onInteractionChange={setProgressInteracting}
              direction={direction}
            />
            {paging ? (
              <PageButton
                delta={rtl ? -1 : 1}
                target={rtl ? paging.previous : paging.next}
                icon={paging.vertical ? 'chevron-down' : 'chevron-forward'}
                onTurn={paging.onTurn}
              />
            ) : null}
          </View>
        </ScrollView>
      </View>
    </View>
  )
}

function PageButton({ delta, target, onTurn, icon }: {
  delta: -1 | 1
  target: number | undefined
  onTurn: (delta: -1 | 1) => void
  icon: 'chevron-back' | 'chevron-forward' | 'chevron-up' | 'chevron-down'
}) {
  const disabled = target === undefined
  return (
    <Pressable
      accessibilityLabel={delta === 1 ? '下一页' : '上一页'}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => { if (target !== undefined) onTurn(delta) }}
      style={[styles.button, disabled && styles.disabled]}
    >
      <Ionicons color="#ffffff" name={icon} size={23} />
    </Pressable>
  )
}

const styles = StyleSheet.create({
  top: { position: 'absolute' },
  bottom: { position: 'absolute', justifyContent: 'flex-end' },
  panel: { flexGrow: 0, borderRadius: 24, borderWidth: StyleSheet.hairlineWidth, borderColor: readerChrome.border, backgroundColor: readerChrome.surface },
  content: { padding: 10, gap: 6 },
  progress: { flexDirection: 'row', alignItems: 'center' },
  button: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.3 },
})

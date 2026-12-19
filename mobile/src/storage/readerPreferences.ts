import AsyncStorage from '@react-native-async-storage/async-storage'
import { DEFAULT_LAYOUT, normalizeLayout, type ReaderPreferences as LayoutPreferences } from '@/utils/readerLayout'

export type { PagedDirection, PagedFit, ScrollGap } from '@/utils/readerLayout'

const READER_PREFERENCES_KEY = 'mangadb.readerPreferences.v1'
let writeQueue: Promise<void> = Promise.resolve()

export type ControlsAutoHideMs = 3000 | 5000 | null
export type DoubleTapZoomScale = 2 | 3 | null

export interface ReaderPreferences extends LayoutPreferences {
  controlsAutoHideMs: ControlsAutoHideMs
  keepAwake: boolean
  doubleTapZoomScale: DoubleTapZoomScale
}

export const DEFAULT_READER_PREFERENCES: ReaderPreferences = {
  ...DEFAULT_LAYOUT,
  controlsAutoHideMs: 3000,
  keepAwake: false,
  doubleTapZoomScale: 2,
}

export async function loadReaderPreferences(): Promise<ReaderPreferences> {
  await writeQueue.catch(() => {})
  const stored = await AsyncStorage.getItem(READER_PREFERENCES_KEY)
  if (!stored) return { ...DEFAULT_READER_PREFERENCES }

  try {
    return normalizeReaderPreferences(JSON.parse(stored))
  } catch {
    return { ...DEFAULT_READER_PREFERENCES }
  }
}

export async function saveReaderPreferences(
  preferences: ReaderPreferences,
): Promise<ReaderPreferences> {
  const normalized = normalizeReaderPreferences(preferences)
  const operation = writeQueue
    .catch(() => {})
    .then(() => AsyncStorage.setItem(READER_PREFERENCES_KEY, JSON.stringify(normalized)))
  writeQueue = operation
  await operation
  return normalized
}

function normalizeReaderPreferences(value: unknown): ReaderPreferences {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return { ...DEFAULT_READER_PREFERENCES }
  }
  const stored = value as Partial<ReaderPreferences>
  return {
    ...normalizeLayout(stored),
    controlsAutoHideMs: stored.controlsAutoHideMs === 3000 ||
      stored.controlsAutoHideMs === 5000 || stored.controlsAutoHideMs === null
      ? stored.controlsAutoHideMs
      : DEFAULT_READER_PREFERENCES.controlsAutoHideMs,
    keepAwake: typeof stored.keepAwake === 'boolean'
      ? stored.keepAwake
      : DEFAULT_READER_PREFERENCES.keepAwake,
    doubleTapZoomScale: stored.doubleTapZoomScale === 2 ||
      stored.doubleTapZoomScale === 3 || stored.doubleTapZoomScale === null
      ? stored.doubleTapZoomScale
      : DEFAULT_READER_PREFERENCES.doubleTapZoomScale,
  }
}

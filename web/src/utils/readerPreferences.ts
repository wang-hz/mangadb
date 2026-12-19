import { DEFAULT_LAYOUT, normalizeLayout, type ReaderPreferences } from './readerLayout'

const KEY = 'mangadb.readerPreferences.v1'

export function loadReaderPreferences(): ReaderPreferences {
  try {
    return normalizeLayout(JSON.parse(localStorage.getItem(KEY) ?? 'null'))
  } catch {
    return { ...DEFAULT_LAYOUT }
  }
}

export function saveReaderPreferences(value: ReaderPreferences) {
  localStorage.setItem(KEY, JSON.stringify(value))
}

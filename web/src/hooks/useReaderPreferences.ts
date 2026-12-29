import { useState } from 'react'
import type { ReaderPreferences } from '../utils/readerLayout'
import { loadReaderPreferences, saveReaderPreferences } from '../utils/readerPreferences'

export function useReaderPreferences() {
  const [preferences, setPreferences] = useState(loadReaderPreferences)

  function update(patch: Partial<ReaderPreferences>) {
    const next = { ...preferences, ...patch }
    try {
      saveReaderPreferences(next)
    } catch {
      return false
    }
    setPreferences(next)
    return true
  }

  return { preferences, update }
}

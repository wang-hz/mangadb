import { message } from 'antd'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { ReaderPreferences } from '../utils/readerLayout'
import { loadReaderPreferences, saveReaderPreferences } from '../utils/readerPreferences'

export function useReaderPreferences() {
  const { t } = useTranslation()
  const [preferences, setPreferences] = useState(loadReaderPreferences)

  function update(patch: Partial<ReaderPreferences>) {
    const next = { ...preferences, ...patch }
    try {
      saveReaderPreferences(next)
    } catch {
      message.error(t('reader.saveError'))
      return false
    }
    setPreferences(next)
    return true
  }

  return { preferences, update }
}

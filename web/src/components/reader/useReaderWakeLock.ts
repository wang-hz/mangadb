import { useEffect, useState } from 'react'

export function useReaderWakeLock(enabled: boolean) {
  const [unavailable, setUnavailable] = useState(false)

  useEffect(() => {
    setUnavailable(false)
    if (!enabled || !navigator.wakeLock) return

    let lock: WakeLockSentinel | undefined
    let revision = 0
    const release = () => {
      revision++
      void lock?.release().catch(() => {})
      lock = undefined
    }
    // A tab loses the screen lock in the background. Requests can also
    // resolve after the reader exits or a new visibility cycle begins.
    const refresh = async () => {
      release()
      if (document.hidden) return
      const request = revision
      try {
        const acquired = await navigator.wakeLock.request('screen')
        if (revision !== request) {
          void acquired.release().catch(() => {})
          return
        }
        lock = acquired
        setUnavailable(false)
        acquired.addEventListener('release', () => {
          if (lock === acquired && !document.hidden) setUnavailable(true)
        }, { once: true })
      } catch {
        if (revision === request) setUnavailable(true)
      }
    }
    void refresh()
    document.addEventListener('visibilitychange', refresh)
    return () => {
      document.removeEventListener('visibilitychange', refresh)
      release()
    }
  }, [enabled])

  return unavailable
}

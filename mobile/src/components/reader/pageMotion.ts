import { useEffect, useState } from 'react'
import { AccessibilityInfo, AppState } from 'react-native'
import { Easing, ReduceMotion, useReducedMotion } from 'react-native-reanimated'

// Reanimated reports the setting at app startup. Refresh it on return from
// system settings as well as when the platform sends a live change event.
export function usePageMotionReduced() {
  const [reduced, setReduced] = useState(useReducedMotion())
  useEffect(() => {
    let revision = 0
    function refresh() {
      const id = ++revision
      void AccessibilityInfo.isReduceMotionEnabled().then(enabled => {
        if (id === revision) setReduced(enabled)
      }).catch(() => {})
    }
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', enabled => {
      revision++
      setReduced(enabled)
    })
    const app = AppState.addEventListener('change', state => {
      if (state === 'active') refresh()
    })
    refresh()
    return () => {
      revision++
      motion.remove()
      app.remove()
    }
  }, [])
  return reduced
}

// Only used when the live setting permits motion. Avoid applying the stale
// startup value a second time after the user has re-enabled animations.
export function pageTiming(duration: number) {
  return {
    duration,
    easing: Easing.bezier(0.22, 0.61, 0.36, 1),
    reduceMotion: ReduceMotion.Never,
  }
}

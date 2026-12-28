import assert from 'node:assert/strict'
import { it } from 'node:test'
import { DEFAULT_LAYOUT, type ReaderPreferences } from './readerLayout'
import { loadReaderPreferences, saveReaderPreferences } from './readerPreferences'

it('keeps device choices between visits and reports failed writes without replacing the last good settings', t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  })
  let value: string | null = null
  let blocked = false
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: () => value,
      setItem: (_key: string, next: string) => {
        if (blocked) throw new Error('Storage blocked')
        value = next
      },
    },
  })
  assert.deepEqual(loadReaderPreferences(), DEFAULT_LAYOUT)
  value = '{broken'
  assert.deepEqual(loadReaderPreferences(), DEFAULT_LAYOUT)
  const layout: ReaderPreferences = {
    ...DEFAULT_LAYOUT, defaultMode: 'scroll', scrollAxis: 'horizontal', scrollDirection: 'rtl',
    controlsAutoHideMs: null, doubleTapZoomScale: 3, keepAwake: true,
    pageAnimation: 'reveal', pageAnimationDuration: 400,
    scrollSize: 'wide', scrollGap: 8, pagedAxis: 'vertical', pagedLayout: 'double', firstPageAlone: false,
  }
  saveReaderPreferences(layout)
  assert.deepEqual(loadReaderPreferences(), layout)
  blocked = true
  assert.throws(() => saveReaderPreferences(DEFAULT_LAYOUT), /Storage blocked/)
  assert.deepEqual(loadReaderPreferences(), layout)
})

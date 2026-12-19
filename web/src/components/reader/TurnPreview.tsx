import { ReloadOutlined, SwapOutlined } from '@ant-design/icons'
import { useLayoutEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { ReaderPreferences } from '../../utils/readerLayout'
import { TURN_EASING, turnStyle, useReducedMotion } from './turnStyle'

export function TurnPreview({ preferences, open }: { preferences: ReaderPreferences; open: boolean }) {
  const { t } = useTranslation()
  const { pageAnimation, pageAnimationDuration, pagedAxis, pagedDirection } = preferences
  const reduced = useReducedMotion()
  const effect = reduced ? 'none' : pageAnimation
  const vertical = pagedAxis === 'vertical'
  const entrySide = !vertical && pagedDirection === 'rtl' ? -1 : 1
  const current = useRef(0)
  const sample = useRef<HTMLSpanElement>(null)
  const last = useRef({ pageAnimation, pageAnimationDuration })

  const replay = () => {
    if (!sample.current) return
    const destination = 1 - current.current
    Array.from(sample.current.children).forEach((node, index) => {
      const incoming = index === destination
      const frame = (p: number) => turnStyle(effect, p, entrySide, incoming, vertical)
      node.getAnimations?.().forEach(animation => animation.cancel())
      Object.assign((node as HTMLElement).style, turnStyle('none', 1, entrySide, incoming, vertical))
      if (effect !== 'none' && typeof node.animate === 'function') {
        node.animate([frame(0), frame(1)], { duration: pageAnimationDuration, easing: TURN_EASING })
      }
    })
    current.current = destination
  }

  useLayoutEffect(() => {
    const before = last.current
    last.current = { pageAnimation, pageAnimationDuration }
    if (open && (before.pageAnimation !== pageAnimation || before.pageAnimationDuration !== pageAnimationDuration)) {
      replay()
    }
    const frame = sample.current
    return () => frame?.getAnimations?.({ subtree: true }).forEach(animation => animation.cancel())
  }, [open, pageAnimation, pageAnimationDuration, reduced, entrySide, vertical])

  return (
    <>
      <button type="button" className="reader-preview" onClick={replay}>
        <span className="reader-sample" ref={sample} aria-hidden="true">
          {[1, 2].map(number => (
            <span className="reader-sample-page" key={number}>
              <span className="reader-sample-mountains" />
              <strong>{number}</strong>
              <span className="reader-sample-lines" />
            </span>
          ))}
        </span>
        <span className="reader-replay">
          {effect === 'none' ? <SwapOutlined aria-hidden /> : <ReloadOutlined aria-hidden />}
          {t(effect === 'none' ? 'reader.switchSample' : 'reader.replay')}
        </span>
      </button>
      {reduced && pageAnimation !== 'none' && <p className="reader-motion-note">{t('reader.reducedMotion')}</p>}
    </>
  )
}

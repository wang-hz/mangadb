import {
  CheckOutlined, ColumnHeightOutlined, ColumnWidthOutlined, SwapOutlined,
} from '@ant-design/icons'
import { Drawer, Switch } from 'antd'
import { useTranslation } from 'react-i18next'
import {
  modePatch, PAGE_ANIMATIONS, PAGE_ANIMATION_DURATIONS, READING_OPTIONS, type ReaderMode, type ReaderPreferences,
} from '../../utils/readerLayout'
import { TurnPreview } from './TurnPreview'

const icons = {
  horizontalPages: <ColumnWidthOutlined />,
  verticalPages: <ColumnHeightOutlined />,
  verticalScroll: <SwapOutlined rotate={90} />,
  horizontalScroll: <SwapOutlined />,
}

interface ReaderSettingsProps {
  open: boolean
  onClose: () => void
  mode: ReaderMode
  preferences: ReaderPreferences
  onChange: (patch: Partial<ReaderPreferences>) => void
}

export function ReaderSettings({ open, onClose, mode, preferences, onChange }: ReaderSettingsProps) {
  const { t } = useTranslation()
  const paged = mode === 'paged'
  const axis = paged ? preferences.pagedAxis : preferences.scrollAxis
  const direction = paged ? 'pagedDirection' : 'scrollDirection'
  const showDirection = axis === 'horizontal' || (paged && preferences.pagedLayout !== 'single')

  function choices<K extends keyof ReaderPreferences>(
    key: K, title: string, options: [ReaderPreferences[K], string][],
  ) {
    return (
      <fieldset className="reader-field">
        <legend>{t('reader.' + title)}</legend>
        {key === 'pageAnimation' && <TurnPreview preferences={preferences} open={open} />}
        <div className={key === 'pageAnimation' ? 'reader-options reader-effects' : 'reader-options'}>
          {options.map(([value, label]) => (
            <label key={label} className="reader-option">
              <input
                type="radio" name={key} checked={preferences[key] === value}
                onChange={() => onChange({ [key]: value })}
              />
              {t('reader.' + label)}
            </label>
          ))}
        </div>
      </fieldset>
    )
  }

  return (
    <Drawer
      title={t('reader.settings')}
      open={open}
      onClose={onClose}
      width={388}
      rootClassName="reader-settings"
      styles={{ body: { padding: 20 }, header: { padding: '16px 20px' } }}
    >
      <fieldset className="reader-field">
        <legend>{t('reader.mode')}</legend>
        <div className="reader-modes">
          {READING_OPTIONS.map(option => {
            const checked = mode === option.mode && axis === option.axis
            return (
              <label key={option.id} className="reader-mode">
                <input
                  type="radio" name="reader-mode" checked={checked}
                  aria-label={t('reader.' + option.id)}
                  onChange={() => onChange(modePatch(option.mode, option.axis))}
                />
                {icons[option.id]}
                {t('reader.' + option.id)}
                {checked && <CheckOutlined className="reader-check" />}
              </label>
            )
          })}
        </div>
      </fieldset>

      {showDirection && choices(direction, axis === 'vertical' ? 'pairOrder' : 'direction', [
        ['ltr', 'ltr'], ['rtl', 'rtl'],
      ])}
      {paged ? (
        <>
          {choices('pagedLayout', 'layout', [['single', 'single'], ['double', 'double'], ['auto', 'auto']])}
          {preferences.pagedLayout === 'auto' && <p className="reader-hint">{t('reader.autoHelp')}</p>}
          {preferences.pagedLayout !== 'single' && (
            <label className="reader-switch">
              {t('reader.firstPageAlone')}
              <Switch
                aria-label={t('reader.firstPageAlone')} checked={preferences.firstPageAlone}
                onChange={firstPageAlone => onChange({ firstPageAlone })}
              />
            </label>
          )}
          {choices('pagedFit', 'fit', [['contain', 'contain'], ['cover', 'cover']])}
          {choices('pageAnimation', 'animation', PAGE_ANIMATIONS.map(effect => [effect, 'animation.' + effect]))}
          {preferences.pageAnimation !== 'none' && choices('pageAnimationDuration', 'animationSpeed',
            PAGE_ANIMATION_DURATIONS.map(ms => [ms, 'speed.' + ms]))}
        </>
      ) : (
        <>
          {choices('scrollSize', axis === 'vertical' ? 'width' : 'height', [
            ['default', 'default'], ['narrow', 'narrow'], ['wide', 'wide'], ['full', 'full'],
          ])}
          {choices('scrollGap', 'gap', [[0, 'none'], [8, 'small'], [16, 'large']])}
        </>
      )}
      <p className="reader-local">{t('reader.local')}</p>
    </Drawer>
  )
}

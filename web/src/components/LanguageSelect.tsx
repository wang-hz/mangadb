import { Button, Dropdown, Select } from 'antd'
import { useTranslation } from 'react-i18next'

const languages = [
  { value: 'zh', label: '简体中文', short: '简中' },
  { value: 'zh-TW', label: '繁體中文', short: '繁中' },
  { value: 'ja', label: '日本語', short: '日本語' },
  { value: 'en', label: 'English', short: 'EN' },
]

export default function LanguageSelect({ inHeader = false }: { inHeader?: boolean }) {
  const { i18n, t } = useTranslation()
  const current = languages.find(item => item.value === i18n.resolvedLanguage) ?? languages[0]

  if (!inHeader) {
    return (
      <Select
        aria-label={t('user.language')}
        style={{ width: 128 }}
        value={current.value}
        options={languages}
        onChange={value => i18n.changeLanguage(value)}
      />
    )
  }

  return (
    <Dropdown
      menu={{
        items: languages.map(({ value, label }) => ({ key: value, label })),
        selectedKeys: [current.value],
        onClick: ({ key }) => i18n.changeLanguage(key),
      }}
      placement="bottomRight"
    >
      <Button type="text" size="small" style={{ color: 'rgba(255,255,255,0.65)', flexShrink: 0 }}>
        {current.short}
      </Button>
    </Dropdown>
  )
}

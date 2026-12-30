import { ConfigProvider } from 'antd'
import 'antd/dist/reset.css'
import './index.css'
import './i18n'
import enUS from 'antd/locale/en_US'
import zhCN from 'antd/locale/zh_CN'
import React from 'react'
import ReactDOM from 'react-dom/client'
import { useTranslation } from 'react-i18next'
import App from './App'
import { standalone } from './hooks/useCompactLayout'
import { setStatusBarColor } from './utils/statusBar'

const colors = getComputedStyle(document.documentElement)
setStatusBarColor(colors.getPropertyValue(standalone ? '--page-bg' : '--nav-bg').trim())

if (standalone) {
  // Limit browser zoom without intercepting the reader's pointer gestures or plain +/-/0 keys.
  const viewport = document.querySelector<HTMLMetaElement>('meta[name="viewport"]')
  if (viewport) viewport.content += ', maximum-scale=1, user-scalable=no'
  document.documentElement.classList.add('standalone')

  window.addEventListener('wheel', event => {
    if (event.ctrlKey || event.metaKey) event.preventDefault()
  }, { passive: false })
  window.addEventListener('keydown', event => {
    if ((event.ctrlKey || event.metaKey) && !event.altKey && ['+', '=', '-', '0'].includes(event.key)) {
      event.preventDefault()
    }
  })
}

function Root() {
  const { i18n } = useTranslation()
  const locale = i18n.language.startsWith('en') ? enUS : zhCN
  return (
    <ConfigProvider locale={locale}>
      <App />
    </ConfigProvider>
  )
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>,
)

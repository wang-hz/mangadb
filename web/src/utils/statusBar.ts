export function setStatusBarColor(color: string) {
  const root = document.documentElement
  const theme = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  root.style.setProperty('--status-bg', color)
  if (theme) theme.content = color
}

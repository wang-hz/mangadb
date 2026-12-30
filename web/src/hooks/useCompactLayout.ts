import { Grid } from 'antd'

export const standalone = window.matchMedia('(display-mode: standalone)').matches ||
  ('standalone' in navigator && navigator.standalone === true)

export function useCompactLayout() {
  const screens = Grid.useBreakpoint()
  return standalone || !(screens.md ?? window.matchMedia('(min-width: 768px)').matches)
}

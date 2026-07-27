import { useCallback, useState } from 'react'
import { getInitialTheme, storeTheme, type Theme } from '../theme'

/** Current theme plus a toggle that persists the choice and updates <html>. */
export function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState<Theme>(getInitialTheme)
  const toggle = useCallback(() => {
    setTheme((prev) => {
      const next: Theme = prev === 'dark' ? 'light' : 'dark'
      storeTheme(next)
      return next
    })
  }, [])
  return [theme, toggle]
}

// Light/dark theme handling. The chosen theme is persisted in localStorage and
// applied as a `.dark` class on <html> (tailwind darkMode: 'class'). First run
// with no stored preference falls back to the OS setting.
export type Theme = 'light' | 'dark'

const KEY = 'pt.theme'

export function getInitialTheme(): Theme {
  const stored = localStorage.getItem(KEY)
  if (stored === 'light' || stored === 'dark') return stored
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function applyTheme(theme: Theme): void {
  document.documentElement.classList.toggle('dark', theme === 'dark')
}

export function storeTheme(theme: Theme): void {
  localStorage.setItem(KEY, theme)
  applyTheme(theme)
}

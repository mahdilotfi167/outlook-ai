import './styles/index.css'

/**
 * Runs before React paints: resolve language direction and theme from
 * localStorage (or the system) and set them on <html> to avoid a flash.
 */
export const LANG_KEY = 'ui.lang'
export const THEME_KEY = 'ui.theme'

type Theme = 'system' | 'light' | 'dark'

function readLang(): 'en' | 'fa' {
  try {
    const stored = localStorage.getItem(LANG_KEY)
    if (stored === 'en' || stored === 'fa') return stored
  } catch {
    /* storage may be unavailable */
  }
  return navigator.language?.toLowerCase().startsWith('fa') ? 'fa' : 'en'
}

export function resolveTheme(theme: Theme): 'light' | 'dark' {
  if (theme === 'light' || theme === 'dark') return theme
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function readTheme(): Theme {
  try {
    const stored = localStorage.getItem(THEME_KEY)
    if (stored === 'light' || stored === 'dark' || stored === 'system') return stored
  } catch {
    /* ignore */
  }
  return 'system'
}

export function applyDocumentLanguage(lang: 'en' | 'fa') {
  document.documentElement.lang = lang
  document.documentElement.dir = lang === 'fa' ? 'rtl' : 'ltr'
}

export function applyDocumentTheme(theme: Theme) {
  document.documentElement.dataset.theme = resolveTheme(theme)
  document.documentElement.dataset.themeChoice = theme
}

const lang = readLang()
applyDocumentLanguage(lang)
applyDocumentTheme(readTheme())

window
  .matchMedia?.('(prefers-color-scheme: dark)')
  .addEventListener?.('change', () => {
    if (readTheme() === 'system') applyDocumentTheme('system')
  })

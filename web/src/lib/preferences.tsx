import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { applyDocumentLanguage, applyDocumentTheme, resolveTheme, LANG_KEY, THEME_KEY } from '../boot'
import i18n from '../i18n'

export type Lang = 'en' | 'fa'
export type Theme = 'system' | 'light' | 'dark'
export type Calendar = 'auto' | 'gregory' | 'persian'
export type Digits = 'auto' | 'latn' | 'arabext'
export type SendKey = 'enter' | 'mod-enter'

export interface UiPreferences {
  lang: Lang
  theme: Theme
  calendar: Calendar
  digits: Digits
  sendKey: SendKey
  railCollapsed: boolean
}

const KEYS = {
  lang: LANG_KEY,
  theme: THEME_KEY,
  calendar: 'ui.calendar',
  digits: 'ui.digits',
  sendKey: 'ui.sendKey',
  railCollapsed: 'ui.railCollapsed',
} as const

function readRaw(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function writeRaw(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* ignore quota/private mode */
  }
}

export function initialPreferences(): UiPreferences {
  const lang: Lang =
    readRaw(KEYS.lang) === 'fa' || readRaw(KEYS.lang) === 'en'
      ? (readRaw(KEYS.lang) as Lang)
      : navigator.language?.toLowerCase().startsWith('fa')
        ? 'fa'
        : 'en'
  const theme = (['system', 'light', 'dark'].includes(readRaw(KEYS.theme) ?? '')
    ? readRaw(KEYS.theme)
    : 'system') as Theme
  return {
    lang,
    theme,
    calendar: (readRaw(KEYS.calendar) as Calendar) || 'auto',
    digits: (readRaw(KEYS.digits) as Digits) || 'auto',
    sendKey: readRaw(KEYS.sendKey) === 'mod-enter' ? 'mod-enter' : 'enter',
    railCollapsed: readRaw(KEYS.railCollapsed) === 'true',
  }
}

interface PreferencesContextValue {
  prefs: UiPreferences
  setPref: <K extends keyof UiPreferences>(key: K, value: UiPreferences[K]) => void
  effectiveCalendar: 'gregory' | 'persian'
  effectiveDigits: 'latn' | 'arabext'
}

const PreferencesContext = createContext<PreferencesContextValue | null>(null)

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<UiPreferences>(initialPreferences)

  const setPref = useCallback(<K extends keyof UiPreferences>(key: K, value: UiPreferences[K]) => {
    setPrefs((current) => {
      const next = { ...current, [key]: value }
      writeRaw(KEYS[key], String(value))
      return next
    })
  }, [])

  useEffect(() => {
    applyDocumentLanguage(prefs.lang)
    void i18n.changeLanguage(prefs.lang)
  }, [prefs.lang])

  useEffect(() => {
    applyDocumentTheme(prefs.theme)
    const media = window.matchMedia?.('(prefers-color-scheme: dark)')
    if (!media) return
    const onChange = () => {
      if (prefs.theme === 'system') applyDocumentTheme('system')
    }
    media.addEventListener?.('change', onChange)
    return () => media.removeEventListener?.('change', onChange)
  }, [prefs.theme])

  const effectiveCalendar = prefs.calendar === 'auto' ? (prefs.lang === 'fa' ? 'persian' : 'gregory') : prefs.calendar
  const effectiveDigits = prefs.digits === 'auto' ? (prefs.lang === 'fa' ? 'arabext' : 'latn') : prefs.digits

  const value = useMemo<PreferencesContextValue>(
    () => ({ prefs, setPref, effectiveCalendar, effectiveDigits }),
    [prefs, setPref, effectiveCalendar, effectiveDigits],
  )

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>
}

export function usePreferences(): PreferencesContextValue {
  const ctx = useContext(PreferencesContext)
  if (!ctx) throw new Error('usePreferences must be used inside PreferencesProvider')
  return ctx
}

export { resolveTheme }

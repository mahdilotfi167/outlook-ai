import { useMemo } from 'react'
import { usePreferences, type Calendar, type Digits, type Lang } from './preferences'

export const DEFAULT_TIME_ZONE = 'Asia/Tehran'

export interface FormatPrefs {
  lang: Lang
  calendar: Exclude<Calendar, 'auto'>
  digits: Exclude<Digits, 'auto'>
  timeZone?: string
}

const LOCALE_REGION: Record<Lang, string> = { en: 'US', fa: 'IR' }

export function intlLocale(prefs: FormatPrefs) {
  const region = LOCALE_REGION[prefs.lang]
  return `${prefs.lang}-${region}-u-ca-${prefs.calendar}-nu-${prefs.digits}`
}

function toDate(value: string | number | Date): Date {
  return value instanceof Date ? value : new Date(value)
}

function dtf(prefs: FormatPrefs, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat(intlLocale(prefs), {
    timeZone: prefs.timeZone ?? DEFAULT_TIME_ZONE,
    ...options,
  })
}

export function formatNumber(value: number, prefs: FormatPrefs, options?: Intl.NumberFormatOptions) {
  return new Intl.NumberFormat(intlLocale(prefs), options).format(value)
}

export function formatInteger(value: number, prefs: FormatPrefs) {
  return new Intl.NumberFormat(intlLocale(prefs), { maximumFractionDigits: 0 }).format(value)
}

export function formatTime(value: string | number | Date, prefs: FormatPrefs) {
  return dtf(prefs, { hour: '2-digit', minute: '2-digit', hour12: false }).format(toDate(value))
}

export function formatDateShort(value: string | number | Date, prefs: FormatPrefs) {
  return dtf(prefs, { day: 'numeric', month: 'short' }).format(toDate(value))
}

export function formatDateMedium(value: string | number | Date, prefs: FormatPrefs) {
  return dtf(prefs, { day: 'numeric', month: 'short', year: 'numeric' }).format(toDate(value))
}

export function formatDateLong(value: string | number | Date, prefs: FormatPrefs) {
  return dtf(prefs, { day: 'numeric', month: 'long', year: 'numeric' }).format(toDate(value))
}

export function formatWeekday(value: string | number | Date, prefs: FormatPrefs) {
  return dtf(prefs, { weekday: 'long' }).format(toDate(value))
}

export function formatDateTime(value: string | number | Date, prefs: FormatPrefs) {
  return dtf(prefs, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(toDate(value))
}

export function formatMonthShort(value: string | number | Date, prefs: FormatPrefs) {
  return dtf(prefs, { month: 'short' }).format(toDate(value))
}

export function formatDay(value: string | number | Date, prefs: FormatPrefs) {
  return dtf(prefs, { day: 'numeric' }).format(toDate(value))
}

function sameDay(a: Date, b: Date, prefs: FormatPrefs) {
  const fmt = dtf(prefs, { year: 'numeric', month: '2-digit', day: '2-digit' })
  return fmt.format(a) === fmt.format(b)
}

/** Today shows a time; yesterday shows "yesterday"; this week a weekday; older a date. */
export function formatRelative(value: string | number | Date, prefs: FormatPrefs, now = new Date()) {
  const date = toDate(value)
  if (Number.isNaN(date.getTime())) return ''
  if (sameDay(date, now, prefs)) return formatTime(date, prefs)
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (sameDay(date, yesterday, prefs)) {
    return new Intl.RelativeTimeFormat(intlLocale(prefs), { numeric: 'auto' }).format(-1, 'day')
  }
  const diffDays = Math.round((now.getTime() - date.getTime()) / 86_400_000)
  if (diffDays >= 0 && diffDays < 7) return formatWeekday(date, prefs)
  return date.getFullYear() === now.getFullYear()
    ? formatDateShort(date, prefs)
    : formatDateMedium(date, prefs)
}

export function formatMessageDate(value: string | number | Date, prefs: FormatPrefs, now = new Date()) {
  const date = toDate(value)
  if (Number.isNaN(date.getTime())) return ''
  if (sameDay(date, now, prefs)) return formatTime(date, prefs)
  return formatRelative(date, prefs, now)
}

export function formatDuration(ms: number, prefs: FormatPrefs) {
  if (!Number.isFinite(ms) || ms < 0) return ''
  if (ms < 1000) return `${formatNumber(Math.round(ms), prefs, { maximumFractionDigits: 0 })} ms`
  return `${formatNumber(ms / 1000, prefs, { maximumFractionDigits: 1, minimumFractionDigits: 1 })} s`
}

export function formatBytes(bytes: number, prefs: FormatPrefs) {
  const units = ['B', 'KB', 'MB', 'GB']
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit += 1
  }
  return `${formatNumber(value, prefs, { maximumFractionDigits: unit === 0 ? 0 : 1 })} ${units[unit]}`
}

export function useFormat() {
  const { prefs, effectiveCalendar, effectiveDigits } = usePreferences()
  const formatPrefs = useMemo<FormatPrefs>(
    () => ({ lang: prefs.lang, calendar: effectiveCalendar, digits: effectiveDigits }),
    [prefs.lang, effectiveCalendar, effectiveDigits],
  )

  return useMemo(
    () => ({
      prefs: formatPrefs,
      number: (value: number, options?: Intl.NumberFormatOptions) => formatNumber(value, formatPrefs, options),
      integer: (value: number) => formatInteger(value, formatPrefs),
      time: (value: string | number | Date) => formatTime(value, formatPrefs),
      dateShort: (value: string | number | Date) => formatDateShort(value, formatPrefs),
      dateMedium: (value: string | number | Date) => formatDateMedium(value, formatPrefs),
      dateLong: (value: string | number | Date) => formatDateLong(value, formatPrefs),
      dateTime: (value: string | number | Date) => formatDateTime(value, formatPrefs),
      weekday: (value: string | number | Date) => formatWeekday(value, formatPrefs),
      monthShort: (value: string | number | Date) => formatMonthShort(value, formatPrefs),
      day: (value: string | number | Date) => formatDay(value, formatPrefs),
      relative: (value: string | number | Date) => formatRelative(value, formatPrefs),
      messageDate: (value: string | number | Date) => formatMessageDate(value, formatPrefs),
      duration: (ms: number) => formatDuration(ms, formatPrefs),
      bytes: (bytes: number) => formatBytes(bytes, formatPrefs),
    }),
    [formatPrefs],
  )
}

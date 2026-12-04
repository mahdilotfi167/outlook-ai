import { useTranslation } from 'react-i18next'
import { usePreferences } from '../../lib/preferences'
import { cn } from '../../lib/utils'

export function LanguageSwitch({ className }: { className?: string }) {
  const { t } = useTranslation()
  const { prefs, setPref } = usePreferences()
  return (
    <div
      role="group"
      aria-label={t('nav.language')}
      className={cn('inline-flex items-center rounded-[var(--radius-control)] border border-border bg-surface p-0.5', className)}
    >
      <button
        type="button"
        onClick={() => setPref('lang', 'en')}
        aria-pressed={prefs.lang === 'en'}
        className={cn(
          'h-7 rounded px-2 text-[0.75rem] font-medium',
          prefs.lang === 'en' ? 'bg-accent-soft text-accent-soft-ink' : 'text-ink-2 hover:bg-surface-2',
        )}
      >
        English
      </button>
      <button
        type="button"
        onClick={() => setPref('lang', 'fa')}
        aria-pressed={prefs.lang === 'fa'}
        className={cn(
          'h-7 rounded px-2 text-[0.75rem] font-medium',
          prefs.lang === 'fa' ? 'bg-accent-soft text-accent-soft-ink' : 'text-ink-2 hover:bg-surface-2',
        )}
      >
        فارسی
      </button>
    </div>
  )
}

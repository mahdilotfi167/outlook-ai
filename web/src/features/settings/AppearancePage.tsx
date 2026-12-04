import { useTranslation } from 'react-i18next'
import { RotateCcw } from 'lucide-react'
import { useHealth } from '../../api/hooks'
import { SettingsPage, SettingsSection } from '../../components/layout/SettingsLayout'
import { useDocumentTitle } from '../../lib/hooks'
import { usePreferences } from '../../lib/preferences'
import { useFormat } from '../../lib/format'
import { Segmented } from '../../components/ui/segmented'
import { Button } from '../../components/ui/button'
import { Banner } from '../../components/ui/banner'

export function AppearancePage() {
  const { t } = useTranslation()
  useDocumentTitle(t('appearance.title'))
  const { prefs, setPref, effectiveCalendar, effectiveDigits } = usePreferences()
  const format = useFormat()
  const health = useHealth()
  const now = new Date()

  return (
    <SettingsPage title={t('appearance.title')} purpose={t('appearance.purpose')}>
      <SettingsSection>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <p className="field-label">{t('appearance.language')}</p>
            <Segmented
              ariaLabel={t('appearance.language')}
              value={prefs.lang}
              onChange={(value) => setPref('lang', value)}
              options={[
                { value: 'en', label: t('appearance.english') },
                { value: 'fa', label: t('appearance.persian') },
              ]}
            />
          </div>
          <div className="space-y-1.5">
            <p className="field-label">{t('appearance.theme')}</p>
            <Segmented
              ariaLabel={t('appearance.theme')}
              value={prefs.theme}
              onChange={(value) => setPref('theme', value)}
              options={[
                { value: 'system', label: t('appearance.system') },
                { value: 'light', label: t('appearance.light') },
                { value: 'dark', label: t('appearance.dark') },
              ]}
            />
          </div>
          <div className="space-y-1.5">
            <p className="field-label">{t('appearance.calendar')}</p>
            <Segmented
              ariaLabel={t('appearance.calendar')}
              value={effectiveCalendar}
              onChange={(value) => setPref('calendar', value)}
              options={[
                { value: 'gregory', label: t('appearance.gregorian') },
                { value: 'persian', label: t('appearance.jalali') },
              ]}
            />
          </div>
          <div className="space-y-1.5">
            <p className="field-label">{t('appearance.digits')}</p>
            <Segmented
              ariaLabel={t('appearance.digits')}
              value={effectiveDigits}
              onChange={(value) => setPref('digits', value)}
              options={[
                { value: 'latn', label: t('appearance.latin') },
                { value: 'arabext', label: t('appearance.persianDigits') },
              ]}
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <p className="field-label">{t('appearance.sendKey')}</p>
            <Segmented
              ariaLabel={t('appearance.sendKey')}
              value={prefs.sendKey}
              onChange={(value) => setPref('sendKey', value)}
              options={[
                { value: 'enter', label: t('appearance.enter') },
                { value: 'mod-enter', label: t('appearance.modEnter') },
              ]}
            />
          </div>
        </div>

        <div className="rounded-[var(--radius-card)] border border-border bg-surface-2 px-3 py-2.5">
          <p className="text-[0.6875rem] font-medium uppercase tracking-wide text-ink-3">{t('appearance.preview')}</p>
          <p className="mt-0.5 text-[0.875rem] text-ink">
            {format.dateLong(now)} · {format.integer(1234)}
          </p>
        </div>

        <div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setPref('theme', 'system')
              setPref('calendar', 'auto')
              setPref('digits', 'auto')
              setPref('sendKey', 'enter')
              setPref('railCollapsed', false)
            }}
          >
            <RotateCcw aria-hidden className="h-3.5 w-3.5" />
            {t('appearance.resetPrefs')}
          </Button>
        </div>
      </SettingsSection>

      <SettingsSection title={t('appearance.about')}>
        <p className="text-[0.8125rem] text-ink-2">
          {t('appearance.aboutVersion', { version: health.data?.version ?? '—' })}
        </p>
        <Banner tone="success">{t('appearance.safety')}</Banner>
      </SettingsSection>
    </SettingsPage>
  )
}

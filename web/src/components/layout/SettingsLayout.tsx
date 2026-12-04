import { NavLink, Outlet } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Bot, Mail, Palette, Settings, Wrench } from 'lucide-react'
import { cn } from '../../lib/utils'

const items = [
  { path: '/settings/providers', key: 'providers.title', icon: Bot },
  { path: '/settings/mailbox', key: 'mailbox.title', icon: Mail },
  { path: '/settings/agent', key: 'agent.title', icon: Settings },
  { path: '/settings/tools', key: 'toolsPage.title', icon: Wrench },
  { path: '/settings/appearance', key: 'appearance.title', icon: Palette },
] as const

export function SettingsLayout() {
  const { t } = useTranslation()
  return (
    <div className="mx-auto flex max-w-[1040px] flex-col gap-5 px-4 py-4 md:flex-row md:gap-8 md:px-6 md:py-6">
      <h1 className="sr-only">{t('nav.settings')}</h1>
      <nav aria-label={t('nav.settingsNav')} className="shrink-0 md:w-[220px]">
        <ul className="-mx-1 flex gap-0.5 overflow-x-auto px-1 pb-1 md:mx-0 md:flex-col md:gap-0.5 md:overflow-visible md:px-0">
          {items.map((item) => (
            <li key={item.path} className="shrink-0">
              <NavLink
                to={item.path}
                className={({ isActive }) =>
                  cn(
                    'flex h-9 items-center gap-2.5 rounded-[var(--radius-control)] px-2.5 text-[0.8125rem] whitespace-nowrap transition-colors',
                    isActive
                      ? 'bg-accent-soft font-medium text-accent-soft-ink'
                      : 'text-ink-2 hover:bg-surface-2 hover:text-ink',
                  )
                }
              >
                <item.icon aria-hidden className="h-4 w-4" />
                {t(item.key)}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <div className="min-w-0 flex-1 pb-10 md:max-w-[720px]">
        <Outlet />
      </div>
    </div>
  )
}

export function SettingsPage({
  title,
  purpose,
  children,
}: {
  title: string
  purpose: string
  children: React.ReactNode
}) {
  return (
    <div>
      <header className="mb-5">
        <h2 className="t-h2 text-ink">{title}</h2>
        <p className="mt-1 text-[0.875rem] leading-5 text-ink-2">{purpose}</p>
      </header>
      <div className="space-y-6">{children}</div>
    </div>
  )
}

export function SettingsSection({
  title,
  description,
  children,
  className,
}: {
  title?: string
  description?: React.ReactNode
  children: React.ReactNode
  className?: string
}) {
  return (
    <section className={cn('border-t border-border pt-5 first:border-t-0 first:pt-0', className)}>
      {title ? <h3 className="t-h3 text-ink">{title}</h3> : null}
      {description ? <p className="mt-1 text-[0.8125rem] leading-5 text-ink-2">{description}</p> : null}
      <div className={cn(title || description ? 'mt-3' : '', 'space-y-3')}>{children}</div>
    </section>
  )
}

export function StickySaveBar({
  dirty,
  saving,
  onSave,
  onDiscard,
  saveLabel,
  discardLabel,
}: {
  dirty: boolean
  saving?: boolean
  onSave: () => void
  onDiscard: () => void
  saveLabel: string
  discardLabel: string
}) {
  if (!dirty) return null
  return (
    <div className="sticky bottom-0 z-10 -mx-1 mt-6 flex items-center justify-end gap-2 rounded-[var(--radius-card)] border border-border bg-surface/95 px-3 py-2.5 backdrop-blur-sm">
      <button
        type="button"
        onClick={onDiscard}
        className="h-9 rounded-[var(--radius-control)] px-3 text-[0.8125rem] text-ink-2 hover:bg-surface-2 hover:text-ink"
      >
        {discardLabel}
      </button>
      <button
        type="button"
        onClick={onSave}
        disabled={saving}
        aria-busy={saving || undefined}
        className="h-9 rounded-[var(--radius-control)] bg-accent px-3.5 text-[0.8125rem] font-medium text-accent-contrast hover:bg-[color-mix(in_srgb,var(--accent)_88%,black)] disabled:opacity-50"
      >
        {saveLabel}
      </button>
    </div>
  )
}

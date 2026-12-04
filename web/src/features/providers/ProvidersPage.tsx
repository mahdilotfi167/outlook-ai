import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Bot, CircleCheck, CircleHelp, CircleX, Plus, Star } from 'lucide-react'
import { useDeleteProvider, useHealth, useProviders, useSaveSettings, useSettings, useTestProvider } from '../../api/hooks'
import type { Provider, ProviderTestResult } from '../../api/types'
import { SettingsPage } from '../../components/layout/SettingsLayout'
import { useDocumentTitle } from '../../lib/hooks'
import { Button } from '../../components/ui/button'
import { Badge } from '../../components/ui/badge'
import { Skeleton, StatusDot } from '../../components/ui/feedback'
import { ProviderTestBanner } from './ProviderEditor'
import { toast } from 'sonner'

export function ProvidersPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('providers.title'))
  const providers = useProviders()
  const health = useHealth()

  return (
    <SettingsPage title={t('providers.title')} purpose={t('providers.purpose')}>
      <div className="flex items-center justify-end gap-3">
        <Button asChild variant="primary" size="sm">
          <Link to="/settings/providers/new">
            <Plus aria-hidden className="h-4 w-4" />
            {t('providers.add')}
          </Link>
        </Button>
      </div>

      {providers.isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      ) : providers.data?.length ? (
        <div className="space-y-2">
          {providers.data.map((provider) => (
            <ProviderCard key={provider.id} provider={provider} />
          ))}
        </div>
      ) : (
        <div className="rounded-[var(--radius-card)] border border-border bg-surface p-5">
          <p className="t-h3 text-ink">{t('providers.emptyTitle')}</p>
          <p className="mt-1 max-w-[36rem] text-[0.875rem] leading-5 text-ink-2">{t('providers.emptyBody')}</p>
          <div className="mt-4 grid gap-2 sm:grid-cols-3">
            <TypeLink kind="openai_compatible" />
            <TypeLink kind="openrouter" />
            {health.data?.features.codex !== false ? <TypeLink kind="codex_subscription" /> : null}
          </div>
        </div>
      )}
    </SettingsPage>
  )
}

function TypeLink({ kind }: { kind: Provider['kind'] }) {
  const { t } = useTranslation()
  return (
    <Link
      to={`/settings/providers/new/${kind}`}
      className="rounded-[var(--radius-card)] border border-border bg-surface-2/50 p-3 text-start transition-colors hover:border-border-strong"
    >
      <span className="flex items-center gap-1.5 text-[0.8125rem] font-semibold text-ink">
        <Bot aria-hidden className="h-4 w-4 text-ink-2" />
        {t(`providers.kinds.${kind}` as never)}
      </span>
      <span className="mt-1 block text-[0.75rem] leading-4 text-ink-2">{t(`providers.kindBodies.${kind}` as never)}</span>
    </Link>
  )
}

function ProviderCard({ provider }: { provider: Provider }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const remove = useDeleteProvider()
  const test = useTestProvider()
  const settings = useSettings()
  const saveSettings = useSaveSettings()
  const [result, setResult] = useState<ProviderTestResult | null>(null)
  const [confirm, setConfirm] = useState(false)

  const status =
    provider.status === 'ready'
      ? { tone: 'ok' as const, label: t('status.ready'), icon: <CircleCheck /> }
      : provider.status === 'needs_auth'
        ? { tone: 'warn' as const, label: t('status.needsAuth'), icon: <CircleHelp /> }
        : { tone: 'danger' as const, label: t('status.problem'), icon: <CircleX /> }

  const isDefault = settings.data?.default_provider_id === provider.id

  return (
    <div className="rounded-[var(--radius-card)] border border-border bg-surface p-3.5">
      <div className="flex flex-wrap items-start gap-x-3 gap-y-1">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="t-h3 text-ink">{provider.name}</h3>
            <Badge icon={<Bot />} tone="neutral">
              {t(`providers.kindBadge.${provider.kind}` as never)}
            </Badge>
            <Badge icon={status.icon} tone={status.tone}>
              {status.label}
            </Badge>
            {isDefault ? (
              <Badge icon={<Star />} tone="accent">
                {t('providers.default')}
              </Badge>
            ) : null}
            {provider.kind === 'codex_subscription' ? (
              <Badge tone="experimental">{t('providers.experimental')}</Badge>
            ) : null}
          </div>
          <p className="mt-1 text-[0.8125rem] text-ink-2" dir="ltr">
            {provider.account_label || provider.base_url || '—'}
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-[0.75rem] text-ink-3">
            <StatusDot tone={status.tone === 'ok' ? 'ok' : status.tone === 'warn' ? 'warn' : 'danger'} />
            {provider.default_model ?? t('chat.noModels')}
          </p>
          {provider.status_detail ? (
            <p className="mt-1 text-[0.75rem] text-ink-2">{provider.status_detail}</p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            size="sm"
            variant="secondary"
            loading={test.isPending}
            onClick={async () => {
              try {
                const tested = await test.mutateAsync(provider.id)
                setResult(tested)
              } catch {
                setResult({ ok: false, code: 'unknown', detail: null, latency_ms: null })
              }
            }}
          >
            {t('providers.test')}
          </Button>
          <Button size="sm" variant="secondary" onClick={() => navigate(`/settings/providers/${provider.id}`)}>
            {t('common.edit')}
          </Button>
          {!isDefault && settings.data ? (
            <Button
              size="sm"
              variant="ghost"
              loading={saveSettings.isPending}
              onClick={async () => {
                await saveSettings.mutateAsync({
                  ...settings.data!,
                  default_provider_id: provider.id,
                  default_model: provider.default_model ?? settings.data!.default_model,
                })
                toast.success(t('common.saved'))
              }}
            >
              {t('providers.setDefault')}
            </Button>
          ) : null}
          {confirm ? (
            <span className="flex items-center gap-1.5">
              <Button size="sm" variant="secondary" onClick={() => setConfirm(false)}>
                {t('common.cancel')}
              </Button>
              <Button
                size="sm"
                variant="danger"
                loading={remove.isPending}
                onClick={async () => {
                  await remove.mutateAsync(provider.id)
                  toast.success(t('common.saved'))
                }}
              >
                {t('providers.deleteProvider')}
              </Button>
            </span>
          ) : (
            <Button size="sm" variant="danger-ghost" onClick={() => setConfirm(true)}>
              {t('common.delete')}
            </Button>
          )}
        </div>
      </div>
      {result ? (
        <div className="mt-2">
          <ProviderTestBanner result={result} />
        </div>
      ) : null}
    </div>
  )
}

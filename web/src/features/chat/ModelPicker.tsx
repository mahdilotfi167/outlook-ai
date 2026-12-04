import { useMemo, useState } from 'react'
import { useQueries } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Command } from 'cmdk'
import { Check, ChevronDown, Search } from 'lucide-react'
import { api, unwrap } from '../../api/client'
import { queryKeys, useProviders } from '../../api/hooks'
import type { ModelInfo, Provider } from '../../api/types'
import { Skeleton, StatusDot } from '../../components/ui/feedback'
import { Popover, PopoverContent, PopoverTrigger } from '../../components/ui/popover'

export function ModelPicker({
  providerId,
  model,
  onChange,
  disabled,
  triggerRef,
  triggerClassName,
}: {
  providerId: string
  model: string
  onChange: (providerId: string, model: string) => void
  disabled?: boolean
  triggerRef?: React.Ref<HTMLButtonElement>
  triggerClassName?: string
}) {
  const { t } = useTranslation()
  const providers = useProviders()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')

  const providerList = useMemo(() => providers.data ?? [], [providers.data])
  const modelQueries = useQueries({
    queries: providerList.map((provider) => ({
      queryKey: queryKeys.models(provider.id),
      queryFn: () =>
        unwrap(api.GET('/api/providers/{id}/models', { params: { path: { id: provider.id } } })),
      enabled: open && provider.status === 'ready',
      staleTime: 5 * 60_000,
    })),
  })

  const selected = providerList.find((provider) => provider.id === providerId)
  const label = selected?.name ? `${selected.name} · ${model}` : t('chat.chooseModel')

  const groups = useMemo(() => {
    return providerList.map((provider, index) => ({
      provider,
      models: (modelQueries[index]?.data ?? []) as ModelInfo[],
      loading: modelQueries[index]?.isLoading,
    }))
  }, [providerList, modelQueries])

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          ref={triggerRef}
          type="button"
          disabled={disabled}
          aria-label={selected ? `${t('chat.model')}: ${selected.name} · ${model}` : t('chat.chooseModel')}
          className={`inline-flex h-8 max-w-[240px] items-center gap-1.5 rounded-[var(--radius-control)] border border-border bg-surface px-2 text-[0.75rem] text-ink-2 hover:border-border-strong hover:text-ink disabled:opacity-50 ${triggerClassName ?? ''}`}
        >
          <span className="truncate">
            {selected ? (
              <>
                <span className="text-ink-3">{selected.name}</span>
                <span className="px-1 text-ink-3">·</span>
                <span className="font-medium text-ink">{model || t('chat.chooseModel')}</span>
              </>
            ) : (
              label
            )}
          </span>
          <ChevronDown aria-hidden className="h-3.5 w-3.5 shrink-0 text-ink-3" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[300px] p-0">
        <Command shouldFilter>
          <div className="flex items-center gap-2 border-b border-border px-2.5">
            <Search aria-hidden className="h-3.5 w-3.5 text-ink-3" />
            <Command.Input
              value={query}
              onValueChange={setQuery}
              placeholder={t('chat.chooseModel')}
              className="h-9 w-full bg-transparent text-[0.8125rem] outline-none placeholder:text-ink-3"
            />
          </div>
          <Command.List className="max-h-72 overflow-y-auto p-1">
            <Command.Empty className="px-2 py-3 text-[0.8125rem] text-ink-3">{t('common.none')}</Command.Empty>
            {groups.map(({ provider, models, loading }) => (
              <Command.Group
                key={provider.id}
                heading={provider.name}
                className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1 [&_[cmdk-group-heading]]:text-[0.6875rem] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wide [&_[cmdk-group-heading]]:text-ink-3"
              >
                {provider.status !== 'ready' ? (
                  <ProviderProblem provider={provider} />
                ) : loading ? (
                  <div className="space-y-1 p-1.5">
                    <Skeleton className="h-4 w-2/3" />
                    <Skeleton className="h-4 w-1/2" />
                  </div>
                ) : models.length ? (
                  models.map((item) => (
                    <Command.Item
                      key={`${provider.id}-${item.id}`}
                      value={`${provider.name} ${item.label} ${item.id}`}
                      onSelect={() => {
                        onChange(provider.id, item.id)
                        setOpen(false)
                        setQuery('')
                      }}
                      className="flex cursor-default select-none items-center gap-2 rounded-[4px] px-2 py-1.5 text-[0.8125rem] data-[selected=true]:bg-surface-2"
                    >
                      <span className="w-3.5 shrink-0 text-accent-text">
                        {provider.id === providerId && item.id === model ? (
                          <Check aria-hidden className="h-3.5 w-3.5" />
                        ) : null}
                      </span>
                      <span className="min-w-0 flex-1 truncate">{item.label}</span>
                      <span className="shrink-0 font-mono text-[0.6875rem] text-ink-3">{item.id}</span>
                    </Command.Item>
                  ))
                ) : (
                  <p className="px-2 py-1.5 text-[0.75rem] text-ink-3">{t('chat.noModels')}</p>
                )}
              </Command.Group>
            ))}
          </Command.List>
        </Command>
      </PopoverContent>
    </Popover>
  )
}

function ProviderProblem({ provider }: { provider: Provider }) {
  const { t } = useTranslation()
  const tone = provider.status === 'needs_auth' ? 'warn' : 'danger'
  return (
    <div className="flex items-center gap-2 px-2 py-1.5 text-[0.75rem]">
      <StatusDot tone={tone} />
      <span className="min-w-0 flex-1 truncate text-ink-2">
        {provider.status === 'needs_auth' ? t('status.needsAuth') : t('status.problem')}
      </span>
      <Link
        to={`/settings/providers/${provider.id}`}
        className="shrink-0 text-accent-text underline"
        onClick={(event) => event.stopPropagation()}
      >
        {t('chat.fixProvider')}
      </Link>
    </div>
  )
}

export function mailboxTone(status: string): 'ok' | 'danger' | 'neutral' {
  return status === 'connected' ? 'ok' : status === 'error' ? 'danger' : 'neutral'
}

import { useEffect, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useTranslation } from 'react-i18next'
import { Copy, ExternalLink, KeyRound, RotateCcw } from 'lucide-react'
import {
  useCompleteCodex,
  useCreateProvider,
  useDeleteProvider,
  useModels,
  useStartCodex,
  useTestProvider,
  useUpdateProvider,
} from '../../api/hooks'
import type { Provider, ProviderKind, ProviderTestResult } from '../../api/types'
import { ApiError } from '../../api/client'
import { Button } from '../../components/ui/button'
import { Field, Input, PasswordInput } from '../../components/ui/field'
import { Combobox } from '../../components/ui/combobox'
import { Banner } from '../../components/ui/banner'
import { VerticalStepper } from '../../components/ui/stepper'
import { Spinner } from '../../components/ui/feedback'
import { useCopy } from '../../lib/copy'
import { useFormat } from '../../lib/format'
import { toast } from 'sonner'

const schema = z.object({
  name: z.string().min(1),
  base_url: z.string().optional(),
  api_key: z.string().optional(),
  default_model: z.string().optional(),
})
type Values = z.infer<typeof schema>

function defaults(provider?: Provider): Values {
  return {
    name: provider?.name ?? '',
    base_url: provider?.base_url ?? '',
    api_key: '',
    default_model: provider?.default_model ?? '',
  }
}

export function ProviderTestBanner({ result }: { result: ProviderTestResult }) {
  const { t } = useTranslation()
  const format = useFormat()
  const message =
    result.code === 'ok'
      ? t('providers.testOk', { latency: format.duration(result.latency_ms ?? 0) })
      : result.code === 'unreachable'
        ? t('providers.testCodes.unreachable')
        : result.code === 'auth_failed'
          ? t('providers.testCodes.auth_failed')
          : result.code === 'model_not_found'
            ? t('providers.testCodes.model_not_found')
            : result.code === 'model_no_tools'
              ? t('providers.testCodes.model_no_tools')
              : result.code === 'rate_limited'
                ? t('providers.testCodes.rate_limited')
                : t('providers.testCodes.unknown')
  return (
    <Banner tone={result.ok ? 'success' : result.code === 'rate_limited' ? 'warn' : 'error'}>
      {message}
      {result.detail && !result.ok ? (
        <details className="mt-1">
          <summary className="cursor-pointer text-[0.75rem]">{t('common.technicalDetail')}</summary>
          <pre dir="ltr" className="mt-1 overflow-x-auto rounded bg-surface-2 p-2 font-mono text-[0.6875rem]">
            {result.detail}
          </pre>
        </details>
      ) : null}
    </Banner>
  )
}

export function ProviderEditor({
  kind,
  provider,
  onProviderReady,
  onDelete,
}: {
  kind: ProviderKind
  provider?: Provider
  onProviderReady?: (provider: Provider) => void
  onDelete?: () => void
}) {
  const { t } = useTranslation()
  const create = useCreateProvider()
  const update = useUpdateProvider()
  const remove = useDeleteProvider()
  const test = useTestProvider()
  const [saved, setSaved] = useState<Provider | undefined>(provider)
  const [testResult, setTestResult] = useState<ProviderTestResult | null>(null)
  const [modelsRequested, setModelsRequested] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const models = useModels(saved?.id, modelsRequested)

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors, isDirty },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: defaults(provider) })

  useEffect(() => {
    if (provider) setSaved(provider)
    reset(defaults(provider))
  }, [provider, reset])

  const format = useFormat()
  const baseUrl = watch('base_url') ?? ''
  const selectedModel = watch('default_model') ?? ''
  const insecure =
    baseUrl.startsWith('http://') &&
    !/^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/i.test(baseUrl)

  const modelOptions = useMemo(
    () =>
      (models.data ?? []).map((model) => ({
        value: model.id,
        label: model.label,
        description: model.context_window
          ? t('providers.contextWindow', { count: format.integer(model.context_window) })
          : undefined,
      })),
    [models.data, t, format],
  )

  const persist = async (values: Values): Promise<Provider | null> => {
    if (!values.name.trim()) {
      toast.error(t('providers.requiredName'))
      return null
    }
    if (kind === 'openai_compatible') {
      if (!values.base_url?.trim()) {
        toast.error(t('providers.requiredBaseUrl'))
        return null
      }
      try {
        const url = new URL(values.base_url)
        if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error()
      } catch {
        toast.error(t('providers.baseUrlInvalid'))
        return null
      }
    }
    if (kind === 'openrouter' && !saved && !values.api_key?.trim()) {
      toast.error(t('providers.requiredKey'))
      return null
    }

    try {
      if (saved) {
        const changed = isDirty || Boolean(values.api_key)
        if (!changed) return saved
        const updated = await update.mutateAsync({
          id: saved.id,
          body: {
            name: values.name,
            base_url: values.base_url || null,
            default_model: values.default_model || null,
            ...(values.api_key ? { api_key: values.api_key } : {}),
          },
        })
        setSaved(updated)
        reset({ ...defaults(updated), api_key: '' })
        onProviderReady?.(updated)
        return updated
      }
      const created = await create.mutateAsync({
        name: values.name,
        kind,
        base_url: kind === 'openrouter' ? undefined : values.base_url || null,
        ...(values.api_key ? { api_key: values.api_key } : {}),
        default_model: values.default_model || null,
      })
      setSaved(created)
      reset({ ...defaults(created), api_key: '' })
      onProviderReady?.(created)
      return created
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('common.errorGeneric'))
      return null
    }
  }

  const onSave = handleSubmit(async (values) => {
    const result = await persist(values)
    if (result) toast.success(t('common.saved'))
  })

  const onTest = handleSubmit(async (values) => {
    const result = await persist(values)
    if (!result) return
    try {
      const tested = await test.mutateAsync(result.id)
      setTestResult(tested)
    } catch {
      setTestResult({ ok: false, code: 'unknown', detail: null, latency_ms: null })
    }
  })

  const busy = create.isPending || update.isPending || test.isPending

  if (kind === 'codex_subscription') {
    return (
      <CodexEditor
        provider={provider}
        onProviderReady={onProviderReady}
        onDelete={confirmDelete ? undefined : onDelete}
        confirmDelete={confirmDelete}
        setConfirmDelete={setConfirmDelete}
        remove={remove}
      />
    )
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Input
          label={t('providers.name')}
          placeholder={t('providers.namePlaceholder')}
          error={errors.name ? t('providers.requiredName') : undefined}
          {...register('name')}
        />
        {kind === 'openai_compatible' ? (
          <Input
            label={t('providers.baseUrl')}
            help={t('providers.baseUrlHelp')}
            dir="ltr"
            placeholder="https://llm.example.com/v1"
            error={errors.base_url ? t('providers.baseUrlInvalid') : undefined}
            {...register('base_url')}
          />
        ) : (
          <Field label={t('providers.baseUrl')}>
            {() => <p className="input flex items-center font-mono text-[0.75rem] text-ink-2" dir="ltr">https://openrouter.ai/api/v1</p>}
          </Field>
        )}
        <div className="sm:col-span-2">
          <PasswordInput
            label={t('providers.apiKey')}
            optionalLabel={kind === 'openai_compatible' ? t('common.optional') : undefined}
            help={t('providers.apiKeyHelp')}
            placeholder={saved?.has_secret ? t('providers.savedKey') : t('providers.keyPlaceholder')}
            autoComplete="off"
            {...register('api_key')}
          />
        </div>
        <div className="sm:col-span-2">
          <Field
            label={t('providers.defaultModel')}
            help={t('providers.defaultModelHelp')}
          >
            {({ id }) => (
              <div className="flex gap-2">
                <Combobox
                  id={id}
                  className="flex-1"
                  ariaLabel={t('providers.defaultModel')}
                  value={selectedModel}
                  onChange={(value) => setValue('default_model', value, { shouldDirty: true })}
                  options={modelOptions}
                  placeholder={t('providers.freeTextModel')}
                  searchPlaceholder={t('providers.searchModels')}
                  emptyLabel={t('common.none')}
                  allowFreeText
                  freeTextLabel={(query) => `${t('providers.freeTextModel')}: ${query}`}
                  loading={models.isLoading}
                  error={models.isError ? t('providers.modelsFailed') : null}
                />
                <Button
                  type="button"
                  variant="secondary"
                  loading={models.isFetching}
                  onClick={handleSubmit(async (values) => {
                    const result = await persist(values)
                    if (!result) return
                    setModelsRequested(true)
                    if (modelsRequested) void models.refetch()
                  })}
                >
                  <KeyRound aria-hidden className="h-4 w-4" />
                  {t('providers.loadModels')}
                </Button>
              </div>
            )}
          </Field>
          {models.data ? (
            <p className="mt-1 text-[0.75rem] text-ink-3">{t('providers.modelsLoaded', { count: models.data.length })}</p>
          ) : null}
          {models.isError ? <p className="mt-1 text-[0.75rem] text-danger">{t('providers.modelsFailed')}</p> : null}
        </div>
      </div>

      {insecure ? <Banner tone="warn">{t('providers.plainHttpWarning')}</Banner> : null}
      {testResult ? <ProviderTestBanner result={testResult} /> : null}

      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
        <Button type="button" variant="secondary" loading={test.isPending} disabled={busy} onClick={onTest}>
          {test.isPending ? t('providers.testing') : t('providers.test')}
        </Button>
        <Button type="button" variant="primary" loading={create.isPending || update.isPending} onClick={onSave}>
          {t('providers.save')}
        </Button>
        <span className="text-[0.75rem] text-ink-3">{t('providers.testFirst')}</span>
        {onDelete && saved ? (
          <div className="ms-auto">
            {confirmDelete ? (
              <div className="flex items-center gap-2">
                <span className="text-[0.75rem] text-ink-2">{t('providers.deleteTitle')}</span>
                <Button variant="secondary" size="sm" onClick={() => setConfirmDelete(false)}>
                  {t('common.cancel')}
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  loading={remove.isPending}
                  onClick={async () => {
                    await remove.mutateAsync(saved.id)
                    onDelete()
                  }}
                >
                  {t('providers.deleteProvider')}
                </Button>
              </div>
            ) : (
              <Button variant="danger-ghost" size="sm" onClick={() => setConfirmDelete(true)}>
                {t('common.delete')}
              </Button>
            )}
          </div>
        ) : null}
      </div>
    </div>
  )
}

function CodexEditor({
  provider,
  onProviderReady,
  onDelete,
  confirmDelete,
  setConfirmDelete,
  remove,
}: {
  provider?: Provider
  onProviderReady?: (provider: Provider) => void
  onDelete?: () => void
  confirmDelete: boolean
  setConfirmDelete: (value: boolean) => void
  remove: ReturnType<typeof useDeleteProvider>
}) {
  const { t } = useTranslation()
  const start = useStartCodex()
  const complete = useCompleteCodex()
  const test = useTestProvider()
  const update = useUpdateProvider()
  const copy = useCopy()
  const [oauth, setOauth] = useState<{ auth_url: string; state: string } | null>(null)
  const [step, setStep] = useState(provider ? 3 : 0)
  const [callback, setCallback] = useState('')
  const [errorCode, setErrorCode] = useState<string | null>(null)
  const [created, setCreated] = useState<Provider | undefined>(provider)
  const [testResult, setTestResult] = useState<ProviderTestResult | null>(null)
  const [model, setModel] = useState(provider?.default_model ?? 'codex-mini')

  const begin = async () => {
    setErrorCode(null)
    try {
      const result = await start.mutateAsync()
      setOauth(result)
      setStep(1)
      window.open(result.auth_url, '_blank', 'noopener,noreferrer')
    } catch {
      setErrorCode('unknown')
    }
  }

  const finish = async () => {
    if (!oauth) return
    setErrorCode(null)
    try {
      const result = await complete.mutateAsync({ state: oauth.state, callback_url: callback.trim() })
      setCreated(result)
      setStep(3)
      onProviderReady?.(result)
    } catch (error) {
      if (error instanceof ApiError) setErrorCode(error.code)
      else setErrorCode('unknown')
    }
  }

  const saveModel = async () => {
    if (!created) return
    const updated = await update.mutateAsync({ id: created.id, body: { default_model: model } })
    setCreated(updated)
    onProviderReady?.(updated)
    toast.success(t('common.saved'))
  }

  if (created) {
    return (
      <div className="space-y-4">
        <Banner tone="success">
          {t('providers.codex.success', { account: created.account_label ?? '—' })}
        </Banner>
        <Field label={t('providers.defaultModel')} help={t('providers.defaultModelHelp')}>
          {({ id }) => (
            <Combobox
              id={id}
              ariaLabel={t('providers.defaultModel')}
              value={model}
              onChange={setModel}
              options={[
                { value: 'codex-mini', label: 'Codex mini' },
                { value: 'codex', label: 'Codex' },
              ]}
              placeholder={t('providers.freeTextModel')}
              searchPlaceholder={t('providers.searchModels')}
              allowFreeText
            />
          )}
        </Field>
        {testResult ? <ProviderTestBanner result={testResult} /> : null}
        <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
          <Button variant="primary" onClick={saveModel}>
            {t('common.save')}
          </Button>
          <Button
            variant="secondary"
            loading={test.isPending}
            onClick={async () => {
              const result = await test.mutateAsync(created.id)
              setTestResult(result)
            }}
          >
            {t('providers.test')}
          </Button>
          {onDelete ? (
            <div className="ms-auto">
              {confirmDelete ? (
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="secondary" onClick={() => setConfirmDelete(false)}>
                    {t('common.cancel')}
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    loading={remove.isPending}
                    onClick={async () => {
                      await remove.mutateAsync(created.id)
                      onDelete()
                    }}
                  >
                    {t('providers.deleteProvider')}
                  </Button>
                </div>
              ) : (
                <Button size="sm" variant="danger-ghost" onClick={() => setConfirmDelete(true)}>
                  {t('common.delete')}
                </Button>
              )}
            </div>
          ) : null}
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <Banner tone="warn" title={t('providers.experimental')}>
        {t('providers.codex.experimentalNote')}
      </Banner>
      <VerticalStepper
        current={step}
        steps={[
          {
            title: t('providers.codex.signInTitle'),
            body: (
              <div className="space-y-2">
                <p className="text-[0.8125rem] leading-5 text-ink-2">{t('providers.codex.signInBody')}</p>
                <div className="flex flex-wrap gap-2">
                  <Button variant="primary" loading={start.isPending} onClick={begin}>
                    <ExternalLink aria-hidden className="h-4 w-4" />
                    {t('providers.codex.openSignIn')}
                  </Button>
                  {oauth ? (
                    <Button variant="secondary" onClick={() => copy(oauth.auth_url)}>
                      <Copy aria-hidden className="h-4 w-4" />
                      {t('providers.codex.copyLink')}
                    </Button>
                  ) : null}
                </div>
              </div>
            ),
          },
          {
            title: t('providers.codex.copyAddressTitle'),
            body: (
              <div className="space-y-2">
                <p className="text-[0.8125rem] leading-5 text-ink-2">{t('providers.codex.copyAddressBody')}</p>
                <svg viewBox="0 0 320 56" className="w-full max-w-[360px]" role="img" aria-label={t('providers.codex.addressBarLabel')}>
                  <rect x="0.5" y="0.5" width="319" height="55" rx="8" fill="var(--surface-2)" stroke="var(--border-strong)" />
                  <circle cx="18" cy="28" r="4" fill="var(--border-strong)" />
                  <circle cx="32" cy="28" r="4" fill="var(--border)" />
                  <rect x="48" y="15" width="256" height="26" rx="5" fill="var(--surface)" stroke="var(--border-strong)" />
                  <text x="58" y="32" fontFamily="var(--font-mono)" fontSize="10" fill="var(--ink-3)">
                    http://localhost:1455/auth/callback?code=…
                  </text>
                </svg>
                <div className="flex gap-2">
                  <Button variant="secondary" size="sm" onClick={() => setStep(2)}>
                    {t('common.continue')}
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => { setStep(0); setOauth(null) }}>
                    {t('common.back')}
                  </Button>
                </div>
              </div>
            ),
          },
          {
            title: t('providers.codex.pasteTitle'),
            body: (
              <div className="space-y-2">
                <Field label={t('providers.codex.pasteLabel')}>
                  {({ id }) => (
                    <input
                      id={id}
                      className="input font-mono text-[0.75rem]"
                      dir="ltr"
                      value={callback}
                      onChange={(event) => setCallback(event.currentTarget.value)}
                      placeholder={t('providers.codex.pastePlaceholder')}
                    />
                  )}
                </Field>
                {errorCode ? (
                  <Banner tone="error">
                    {errorCode === 'state_mismatch'
                      ? t('providers.codex.errors.state')
                      : errorCode === 'expired'
                        ? t('providers.codex.errors.expired')
                        : errorCode === 'invalid_url'
                          ? t('providers.codex.errors.invalid_url')
                          : errorCode === 'exchange'
                            ? t('providers.codex.errors.exchange')
                            : t('providers.codex.errors.unknown')}
                  </Banner>
                ) : null}
                <div className="flex flex-wrap gap-2">
                  <Button variant="primary" loading={complete.isPending} disabled={!callback.trim()} onClick={finish}>
                    {t('providers.codex.finish')}
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setOauth(null)
                      setCallback('')
                      setErrorCode(null)
                      setStep(0)
                    }}
                  >
                    <RotateCcw aria-hidden className="h-4 w-4" />
                    {t('providers.codex.startOver')}
                  </Button>
                </div>
                {complete.isPending ? (
                  <p className="flex items-center gap-2 text-[0.75rem] text-ink-2">
                    <Spinner /> {t('common.working')}
                  </p>
                ) : null}
              </div>
            ),
          },
        ]}
      />
      {!oauth && step === 0 ? (
        <p className="text-[0.75rem] text-ink-3">{t('providers.codex.experimentalNote')}</p>
      ) : null}
    </div>
  )
}

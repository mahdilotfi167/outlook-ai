import { useEffect, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useTranslation } from 'react-i18next'
import { ChevronDown, ChevronRight, Eye } from 'lucide-react'
import { useMailbox, useSaveMailbox, useTestMailbox } from '../../api/hooks'
import type { Mailbox, MailboxTestResult } from '../../api/types'
import { ApiError } from '../../api/client'
import { Button } from '../../components/ui/button'
import { Field, Input, PasswordInput } from '../../components/ui/field'
import { Combobox } from '../../components/ui/combobox'
import { Switch } from '../../components/ui/switch'
import { Banner } from '../../components/ui/banner'
import { Select } from '../../components/ui/select'
import { useFormat } from '../../lib/format'
import { cn } from '../../lib/utils'

const schema = z.object({
  server: z.string().min(1),
  email: z.string().min(1),
  username: z.string().min(1),
  password: z.string().optional(),
  auth: z.enum(['ntlm', 'basic']),
  timezone: z.string().min(1),
  verify_tls: z.boolean(),
})

export type MailboxFormValues = z.infer<typeof schema>

function toValues(mailbox: Mailbox | undefined): MailboxFormValues {
  return {
    server: mailbox?.server ?? '',
    email: mailbox?.email ?? '',
    username: mailbox?.username ?? '',
    password: '',
    auth: mailbox?.auth ?? 'ntlm',
    timezone: mailbox?.timezone ?? 'Asia/Tehran',
    verify_tls: mailbox?.verify_tls ?? true,
  }
}

export function MailboxTestPanel({
  result,
  host,
  className,
}: {
  result: MailboxTestResult
  host: string
  className?: string
}) {
  const { t } = useTranslation()
  const format = useFormat()
  const folders = format.integer(result.folders ?? 0)
  const name = result.mailbox_name ?? ''
  const message =
    result.code === 'ok'
      ? name
        ? t('mailbox.codes.ok', { name, count: folders })
        : t('mailbox.codes.okNoName', { count: folders })
      : result.code === 'auth_failed'
        ? t('mailbox.codes.auth_failed')
        : result.code === 'unreachable'
          ? t('mailbox.codes.unreachable', { host })
          : result.code === 'tls'
            ? t('mailbox.codes.tls')
            : result.code === 'throttled'
              ? t('mailbox.codes.throttled')
              : result.code === 'not_configured'
                ? t('mailbox.codes.not_configured')
                : t('mailbox.codes.unknown')

  const tone =
    result.code === 'ok' ? 'success' : result.code === 'throttled' || result.code === 'not_configured' ? 'warn' : 'error'

  return (
    <div className={className}>
      <Banner tone={tone}>{message}</Banner>
      {result.code === 'unknown' && result.detail ? (
        <details className="mt-2 text-[0.75rem] text-ink-2">
          <summary className="cursor-pointer">{t('common.technicalDetail')}</summary>
          <pre dir="ltr" className="mt-1 overflow-x-auto rounded bg-surface-2 p-2 font-mono text-[0.6875rem]">
            {result.detail}
          </pre>
        </details>
      ) : null}
    </div>
  )
}

export function MailboxForm({
  variant = 'settings',
  onTested,
  onSaved,
}: {
  variant?: 'settings' | 'setup'
  onTested?: (result: MailboxTestResult, mailbox: Mailbox | undefined) => void
  onSaved?: (mailbox: Mailbox) => void
}) {
  const { t } = useTranslation()
  const mailbox = useMailbox()
  const save = useSaveMailbox()
  const test = useTestMailbox()
  const [result, setResult] = useState<MailboxTestResult | null>(null)
  const [testFailed, setTestFailed] = useState(false)
  const [changePassword, setChangePassword] = useState(false)
  const [advancedOpen, setAdvancedOpen] = useState(false)

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    getValues,
    setError,
    formState: { errors, isDirty },
  } = useForm<MailboxFormValues>({
    resolver: zodResolver(schema),
    defaultValues: toValues(mailbox.data),
  })

  useEffect(() => {
    if (mailbox.data && !isDirty) reset(toValues(mailbox.data))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mailbox.data])

  const timezoneOptions = useMemo(() => {
    const zones = (Intl as unknown as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf?.('timeZone')
    return (zones ?? ['Asia/Tehran', 'UTC']).map((zone) => ({ value: zone, label: zone }))
  }, [])

  const verifyTls = watch('verify_tls')
  const hasPassword = mailbox.data?.has_password ?? false
  const showPasswordField = !hasPassword || changePassword

  const persist = async (values: MailboxFormValues): Promise<Mailbox | null> => {
    if (!hasPassword && !changePassword && !values.password) {
      setPasswordRequired()
      return null
    }
    try {
      const saved = await save.mutateAsync({
        server: values.server,
        email: values.email,
        username: values.username,
        auth: values.auth,
        timezone: values.timezone,
        verify_tls: values.verify_tls,
        ...(values.password ? { password: values.password } : {}),
      })
      reset(toValues(saved))
      setChangePassword(false)
      setResult(null)
      onSaved?.(saved)
      return saved
    } catch (error) {
      setResult({
        ok: false,
        code: error instanceof ApiError && error.code ? 'unknown' : 'unknown',
        detail: error instanceof Error ? error.message : null,
      })
      return null
    }
  }

  const setPasswordRequired = () => {
    setError('password', { type: 'required', message: t('mailbox.requiredPassword') })
  }

  const onSave = handleSubmit(async (values) => {
    await persist(values)
  })

  const onTest = handleSubmit(async (values) => {
    const saved = await persist(values)
    if (!saved) return
    try {
      const tested = await test.mutateAsync()
      setResult(tested)
      setTestFailed(tested.code === 'auth_failed')
      onTested?.(tested, saved)
    } catch (error) {
      setResult({ ok: false, code: 'unknown', detail: error instanceof Error ? error.message : null })
    }
  })

  const busy = save.isPending || test.isPending

  return (
    <div className="space-y-4" onChange={() => setTestFailed(false)}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Input
          label={t('mailbox.server')}
          help={t('mailbox.serverHelp')}
          error={errors.server ? t('mailbox.requiredServer') : undefined}
          autoComplete="off"
          dir="ltr"
          {...register('server')}
        />
        <Input
          label={t('mailbox.email')}
          type="email"
          autoComplete="username"
          dir="ltr"
          error={errors.email ? t('mailbox.requiredEmail') : undefined}
          {...register('email')}
        />
        <Input
          label={t('mailbox.username')}
          help={t('mailbox.usernameHelp')}
          autoComplete="username"
          dir="ltr"
          error={errors.username ? t('mailbox.requiredUsername') : undefined}
          {...register('username')}
        />
        <div>
          {showPasswordField ? (
            <PasswordInput
              label={t('mailbox.password')}
              autoComplete="off"
              error={errors.password?.message}
              {...register('password')}
            />
          ) : (
            <Field label={t('mailbox.password')}>
              {({ id }) => (
                <div className="flex h-9 items-center gap-2">
                  <span id={id} className="input flex flex-1 items-center font-mono tracking-widest text-ink-2" dir="ltr">
                    ••••••••
                  </span>
                  <Button type="button" variant="secondary" size="sm" onClick={() => setChangePassword(true)}>
                    {t('mailbox.passwordChange')}
                  </Button>
                </div>
              )}
            </Field>
          )}
          <p className="mt-1 text-[0.75rem] leading-4 text-ink-3">{t('mailbox.passwordPrivacy')}</p>
        </div>
      </div>

      <button
        type="button"
        className="flex items-center gap-1.5 text-[0.8125rem] font-medium text-ink-2 hover:text-ink"
        aria-expanded={advancedOpen}
        onClick={() => setAdvancedOpen((open) => !open)}
      >
        {advancedOpen ? <ChevronDown aria-hidden className="h-3.5 w-3.5" /> : <ChevronRight aria-hidden className="h-3.5 w-3.5 rtl:-scale-x-100" />}
        {t('mailbox.advanced')}
      </button>

      {advancedOpen ? (
        <div className="grid gap-3 rounded-[var(--radius-card)] border border-border bg-surface-2/60 p-3 sm:grid-cols-2">
          <Field label={t('mailbox.auth')}>
            {({ id }) => (
              <Select
                id={id}
                ariaLabel={t('mailbox.auth')}
                value={getValues('auth')}
                onChange={(value) => setValue('auth', value as 'ntlm' | 'basic', { shouldDirty: true })}
                options={[
                  { value: 'ntlm', label: t('mailbox.authNtlm') },
                  { value: 'basic', label: t('mailbox.authBasic') },
                ]}
              />
            )}
          </Field>
          <Field label={t('mailbox.timezone')}>
            {({ id }) => (
              <Combobox
                id={id}
                ariaLabel={t('mailbox.timezone')}
                value={getValues('timezone')}
                onChange={(value) => setValue('timezone', value, { shouldDirty: true })}
                options={timezoneOptions}
                placeholder={t('mailbox.timezone')}
                searchPlaceholder={t('common.search')}
                emptyLabel={t('common.unknown')}
              />
            )}
          </Field>
          <div className="flex items-center justify-between gap-3 sm:col-span-2">
            <span className="text-[0.8125rem] font-medium text-ink">{t('mailbox.verifyTls')}</span>
            <Switch
              checked={verifyTls}
              onCheckedChange={(checked) => setValue('verify_tls', checked, { shouldDirty: true })}
              aria-label={t('mailbox.verifyTls')}
            />
          </div>
          {!verifyTls ? (
            <div className="sm:col-span-2">
              <Banner tone="warn">{t('mailbox.verifyTlsWarning')}</Banner>
            </div>
          ) : null}
        </div>
      ) : null}

      {result ? <MailboxTestPanel result={result} host={getValues('server')} /> : null}

      <div className={cn('flex flex-wrap items-center gap-2', variant === 'settings' && 'border-t border-border pt-4')}>
        <Button type="button" variant="secondary" loading={test.isPending} disabled={save.isPending || testFailed} onClick={onTest}>
          <Eye aria-hidden className="h-4 w-4" />
          {test.isPending ? t('mailbox.testing') : t('mailbox.test')}
        </Button>
        {testFailed ? <span className="text-[0.75rem] text-ink-3">{t('mailbox.testAgainLocked')}</span> : null}
        <Button type="button" variant="primary" loading={save.isPending} disabled={test.isPending} onClick={onSave}>
          {t('common.save')}
        </Button>
        {isDirty && variant === 'settings' ? (
          <Button type="button" variant="ghost" onClick={() => reset(toValues(mailbox.data))} disabled={busy}>
            {t('common.discard')}
          </Button>
        ) : null}
      </div>
    </div>
  )
}

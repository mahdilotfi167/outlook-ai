import { useEffect, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useNavigate, Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Bot, CheckCircle2, Cloud, KeyRound } from 'lucide-react'
import { useAuthMe, useHealth, useMailbox, useProviders, useSetup } from '../../api/hooks'
import { ApiError } from '../../api/client'
import type { ProviderKind } from '../../api/types'
import { AuthLayout } from '../auth/AuthLayout'
import { StepBar } from '../../components/ui/stepper'
import { Button } from '../../components/ui/button'
import { PasswordInput } from '../../components/ui/field'
import { Banner } from '../../components/ui/banner'
import { RadioCard, RadioCardGroup } from '../../components/ui/radio-card'
import { Badge } from '../../components/ui/badge'
import { Postmark } from '../../components/ui/postmark'
import { MailboxForm } from '../mailbox/MailboxForm'
import { ProviderEditor } from '../providers/ProviderEditor'
import { useDocumentTitle } from '../../lib/hooks'

const schema = z.object({ password: z.string().min(1), confirm: z.string().min(1) })
type PasswordValues = z.infer<typeof schema>

export function SetupPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  useDocumentTitle(t('setup.title'))
  const auth = useAuthMe()
  const mailbox = useMailbox()
  const providers = useProviders()
  const health = useHealth()
  const setup = useSetup()

  const [step, setStep] = useState<number | null>(null)
  const [mailboxPassed, setMailboxPassed] = useState(false)
  const [providerReady, setProviderReady] = useState(false)
  const [kind, setKind] = useState<ProviderKind>('openai_compatible')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (step !== null) return
    if (auth.isPending || mailbox.isPending || providers.isPending) return
    if (!auth.data) return
    if (auth.data.setup_required) {
      setStep(1)
    } else if (!mailbox.data?.configured) {
      setStep(2)
    } else if (!providers.data?.length) {
      setStep(3)
    } else {
      setStep(4)
    }
  }, [step, auth, mailbox, providers])

  useEffect(() => {
    if (mailbox.data?.configured) setMailboxPassed(true)
  }, [mailbox.data?.configured])

  const content = step ?? 1
  const setupComplete = !auth.data?.setup_required

  return (
    <AuthLayout width={480}>
      <div className="rounded-[var(--radius-card)] border border-border bg-surface p-5 sm:p-6">
        <h1 className="t-h1 text-ink">{t('setup.title')}</h1>
        <p className="mt-1 text-[0.875rem] leading-5 text-ink-2">{t('setup.intro')}</p>

        <StepBar
          current={Math.min(content, 3)}
          total={3}
          label={t('setup.step', { current: Math.min(content, 3), total: 3 })}
          className="mt-4"
        />

        <div className="mt-5">
          {content === 1 ? (
            setupComplete ? (
              <div className="space-y-4">
                <Banner tone="success" title={t('setup.passwordSet')}>
                  {t('setup.passwordSetBody')}
                </Banner>
                <Button variant="primary" onClick={() => setStep(2)}>
                  {t('common.continue')}
                </Button>
              </div>
            ) : (
              <PasswordStep
                pending={setup.isPending}
                error={error}
                onSubmit={async (password) => {
                  setError(null)
                  try {
                    await setup.mutateAsync(password)
                    setStep(2)
                  } catch (cause) {
                    if (cause instanceof ApiError && cause.code === 'already_setup') {
                      setStep(2)
                    } else {
                      setError(cause instanceof Error ? cause.message : t('common.errorGeneric'))
                    }
                  }
                }}
              />
            )
          ) : null}

          {content === 2 ? (
            <div className="space-y-4">
              <h2 className="t-h3 text-ink">{t('setup.mailboxTitle')}</h2>
              <p className="text-[0.8125rem] leading-5 text-ink-2">{t('setup.mailboxBody')}</p>
              <MailboxForm variant="setup" onTested={(result) => setMailboxPassed(result.ok)} />
              <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
                <Button variant="ghost" onClick={() => setStep(1)}>
                  {t('common.back')}
                </Button>
                <Button variant="ghost" onClick={() => setStep(3)}>
                  {t('setup.skipStep')}
                </Button>
                <Button variant="primary" className="ms-auto" disabled={!mailboxPassed} onClick={() => setStep(3)}>
                  {t('common.continue')}
                </Button>
              </div>
            </div>
          ) : null}

          {content === 3 ? (
            <div className="space-y-4">
              <h2 className="t-h3 text-ink">{t('setup.providerTitle')}</h2>
              <p className="text-[0.8125rem] leading-5 text-ink-2">{t('setup.providerBody')}</p>
              <RadioCardGroup value={kind} onChange={(value) => setKind(value as ProviderKind)} ariaLabel={t('setup.providerTitle')}>
                <RadioCard
                  value="openai_compatible"
                  title={t('providers.kinds.openai_compatible')}
                  description={t('providers.kindBodies.openai_compatible')}
                  icon={<Bot />}
                />
                <RadioCard
                  value="openrouter"
                  title={t('providers.kinds.openrouter')}
                  description={t('providers.kindBodies.openrouter')}
                  icon={<Cloud />}
                />
                {health.data?.features.codex !== false ? (
                  <RadioCard
                    value="codex_subscription"
                    title={t('providers.kinds.codex_subscription')}
                    description={t('providers.kindBodies.codex_subscription')}
                    icon={<KeyRound />}
                    badge={<Badge tone="experimental">{t('providers.experimental')}</Badge>}
                  />
                ) : null}
              </RadioCardGroup>
              <div className="rounded-[var(--radius-card)] border border-border bg-surface-2/40 p-3">
                <ProviderEditor key={kind} kind={kind} onProviderReady={() => setProviderReady(true)} />
              </div>
              <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
                <Button variant="ghost" onClick={() => setStep(2)}>
                  {t('common.back')}
                </Button>
                <Button variant="ghost" onClick={() => setStep(4)}>
                  {t('setup.skipStep')}
                </Button>
                <Button
                  variant="primary"
                  className="ms-auto"
                  disabled={!providerReady && !providers.data?.length}
                  onClick={() => setStep(4)}
                >
                  {t('common.continue')}
                </Button>
              </div>
            </div>
          ) : null}

          {content >= 4 ? (
            <SetupDone
              startChatting={() => navigate('/')}
              mailboxLabel={
                mailbox.data?.configured
                  ? t('setup.mailboxConnected', { name: mailbox.data.email ?? mailbox.data.server ?? '' })
                  : null
              }
              providerLabel={
                providers.data?.[0]
                  ? t('setup.providerConnected', {
                      provider: providers.data[0].name,
                      model: providers.data[0].default_model ?? '—',
                    })
                  : null
              }
            />
          ) : null}
        </div>
      </div>
    </AuthLayout>
  )
}

function PasswordStep({
  pending,
  error,
  onSubmit,
}: {
  pending: boolean
  error: string | null
  onSubmit: (password: string) => Promise<void>
}) {
  const { t } = useTranslation()
  const [serverError, setServerError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    watch,
    setError,
    formState: { errors },
  } = useForm<PasswordValues>({ resolver: zodResolver(schema), defaultValues: { password: '', confirm: '' } })

  const password = watch('password')
  const strength = useMemo(() => {
    if (password.length >= 14 && /[0-9]/.test(password) && /[A-Za-z]/.test(password)) return 'Strong'
    if (password.length >= 10) return 'Fair'
    return 'Weak'
  }, [password])

  const submit = handleSubmit(async (values) => {
    if (values.password.length < 10) {
      setError('password', { message: t('setup.passwordTooShort') })
      return
    }
    if (values.password !== values.confirm) {
      setError('confirm', { message: t('setup.passwordMismatch') })
      return
    }
    setServerError(null)
    try {
      await onSubmit(values.password)
    } catch (cause) {
      setServerError(cause instanceof Error ? cause.message : t('common.errorGeneric'))
    }
  })

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div>
        <h2 className="t-h3 text-ink">{t('setup.passwordTitle')}</h2>
        <p className="mt-1 text-[0.8125rem] leading-5 text-ink-2">{t('setup.passwordBody')}</p>
      </div>
      {error || serverError ? <Banner tone="error">{error ?? serverError}</Banner> : null}
      <PasswordInput
        label={t('setup.newPassword')}
        help={`${t('setup.passwordHint')} · ${t('setup.strength', {
          label: t(`setup.strength${strength}` as never),
        })}`}
        autoComplete="new-password"
        error={errors.password?.message}
        {...register('password')}
      />
      <PasswordInput
        label={t('setup.confirmPassword')}
        autoComplete="new-password"
        error={errors.confirm?.message}
        {...register('confirm')}
      />
      <Button type="submit" variant="primary" className="w-full" loading={pending}>
        {t('common.continue')}
      </Button>
    </form>
  )
}

function SetupDone({
  mailboxLabel,
  providerLabel,
  startChatting,
}: {
  mailboxLabel: string | null
  providerLabel: string | null
  startChatting: () => void
}) {
  const { t } = useTranslation()
  return (
    <div className="space-y-5 text-center">
      <div className="flex justify-center pt-1">
        <Postmark kind="ready" press />
      </div>
      <div>
        <h2 className="t-h1 text-ink">{t('setup.doneTitle')}</h2>
        <p className="mt-1 text-[0.875rem] leading-5 text-ink-2">{t('setup.doneBody')}</p>
      </div>
      <ul className="space-y-1.5 text-start">
        <li className="flex items-start gap-2 text-[0.8125rem] leading-5">
          <CheckCircle2 aria-hidden className={mailboxLabel ? 'mt-0.5 h-4 w-4 shrink-0 text-ok' : 'mt-0.5 h-4 w-4 shrink-0 text-ink-3'} />
          {mailboxLabel ?? (
            <span>
              {t('setup.notConnected')} ·{' '}
              <Link className="underline" to="/settings/mailbox">
                {t('chat.connectMailbox')}
              </Link>
            </span>
          )}
        </li>
        <li className="flex items-start gap-2 text-[0.8125rem] leading-5">
          <CheckCircle2 aria-hidden className={providerLabel ? 'mt-0.5 h-4 w-4 shrink-0 text-ok' : 'mt-0.5 h-4 w-4 shrink-0 text-ink-3'} />
          {providerLabel ?? (
            <span>
              {t('setup.notConnected')} ·{' '}
              <Link className="underline" to="/settings/providers/new">
                {t('chat.addProvider')}
              </Link>
            </span>
          )}
        </li>
      </ul>
      <Button variant="primary" className="w-full" onClick={startChatting}>
        {t('setup.startChatting')}
      </Button>
    </div>
  )
}

import { AlertCircle } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Button } from '../../../components/ui/button'
import { CodeBlock } from '../../../components/ui/code'

const KNOWN = ['auth_failed', 'rate_limited', 'model_no_tools', 'network', 'mailbox']

export function ErrorBlock({
  error,
  providerName,
  modelName,
  onRetry,
  onChooseModel,
}: {
  error: Error
  providerName?: string
  modelName?: string
  onRetry: () => void
  onChooseModel?: () => void
}) {
  const { t } = useTranslation()
  const message = error.message ?? ''
  const code = KNOWN.find((item) => message.toLowerCase().includes(item)) ?? 'generic'

  const text =
    code === 'auth_failed'
      ? t('errors.auth_failed', { provider: providerName ?? '—' })
      : code === 'rate_limited'
        ? t('errors.rate_limited', { provider: providerName ?? '—' })
        : code === 'model_no_tools'
          ? t('errors.model_no_tools', { model: modelName ?? '—' })
          : code === 'network'
            ? t('errors.network')
            : code === 'mailbox'
              ? t('errors.mailbox')
              : t('errors.generic')

  return (
    <div className="ms-8 rounded-[var(--radius-card)] border border-danger/25 bg-danger-soft p-3" role="alert">
      <div className="flex items-start gap-2">
        <AlertCircle aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
        <div className="min-w-0 flex-1">
          <p className="text-[0.875rem] leading-5 text-ink" dir="auto">
            {text}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {code === 'auth_failed' ? (
              <Button asChild size="sm" variant="secondary">
                <Link to="/settings/providers">{t('errors.signInAgain')}</Link>
              </Button>
            ) : null}
            {code === 'model_no_tools' && onChooseModel ? (
              <Button size="sm" variant="secondary" onClick={onChooseModel}>
                {t('errors.chooseModel')}
              </Button>
            ) : null}
            {code === 'mailbox' ? (
              <Button asChild size="sm" variant="secondary">
                <Link to="/settings/mailbox">{t('errors.fixMailbox')}</Link>
              </Button>
            ) : null}
            <Button size="sm" variant="primary" onClick={onRetry}>
              {t('chat.retry')}
            </Button>
          </div>
          {code === 'generic' && message ? (
            <details className="mt-2 text-[0.75rem] text-ink-2">
              <summary className="cursor-pointer">{t('common.technicalDetail')}</summary>
              <div className="mt-1">
                <CodeBlock text={message} label={t('common.technicalDetail')} maxHeight={160} />
              </div>
            </details>
          ) : null}
        </div>
      </div>
    </div>
  )
}

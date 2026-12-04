import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Bot, ChevronLeft, Cloud, FlaskConical, KeyRound } from 'lucide-react'
import { useHealth } from '../../api/hooks'
import { SettingsPage } from '../../components/layout/SettingsLayout'
import { useDocumentTitle } from '../../lib/hooks'
import { Badge } from '../../components/ui/badge'

export function ProviderTypePage() {
  const { t } = useTranslation()
  useDocumentTitle(t('providers.chooseTitle'))
  const health = useHealth()

  const cards = [
    {
      kind: 'openai_compatible',
      icon: <Bot />,
      title: t('providers.kinds.openai_compatible'),
      body: t('providers.kindBodies.openai_compatible'),
    },
    {
      kind: 'openrouter',
      icon: <Cloud />,
      title: t('providers.kinds.openrouter'),
      body: t('providers.kindBodies.openrouter'),
    },
    ...(health.data?.features.codex !== false
      ? [
          {
            kind: 'codex_subscription',
            icon: <KeyRound />,
            title: t('providers.kinds.codex_subscription'),
            body: t('providers.kindBodies.codex_subscription'),
            experimental: true,
          },
        ]
      : []),
  ]

  return (
    <SettingsPage title={t('providers.chooseTitle')} purpose={t('providers.chooseBody')}>
      <Link
        to="/settings/providers"
        className="inline-flex items-center gap-1 text-[0.8125rem] text-ink-2 hover:text-ink"
      >
        <ChevronLeft aria-hidden className="h-3.5 w-3.5 rtl:-scale-x-100" />
        {t('providers.backToList')}
      </Link>
      <div className="grid gap-2">
        {cards.map((card) => (
          <Link
            key={card.kind}
            to={`/settings/providers/new/${card.kind}`}
            className="flex items-start gap-3 rounded-[var(--radius-card)] border border-border bg-surface p-3.5 transition-colors hover:border-border-strong"
          >
            <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-[var(--radius-control)] bg-surface-2 text-ink-2">
              {card.icon}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-2">
                <span className="t-ui font-semibold text-ink">{card.title}</span>
                {card.experimental ? (
                  <Badge tone="experimental" icon={<FlaskConical />}>
                    {t('providers.experimental')}
                  </Badge>
                ) : null}
              </span>
              <span className="mt-0.5 block text-[0.8125rem] leading-5 text-ink-2">{card.body}</span>
            </span>
          </Link>
        ))}
      </div>
    </SettingsPage>
  )
}

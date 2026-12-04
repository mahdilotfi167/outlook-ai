import { Link, useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ChevronLeft } from 'lucide-react'
import { useHealth, useProvider } from '../../api/hooks'
import type { ProviderKind } from '../../api/types'
import { SettingsPage } from '../../components/layout/SettingsLayout'
import { useDocumentTitle } from '../../lib/hooks'
import { ProviderEditor } from './ProviderEditor'
import { Skeleton } from '../../components/ui/feedback'
import { Banner } from '../../components/ui/banner'

const kinds: ProviderKind[] = ['openai_compatible', 'openrouter', 'codex_subscription']

export function ProviderFormPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const params = useParams<{ id?: string; kind?: string }>()
  const editing = useProvider(params.id)
  const health = useHealth()
  const isEdit = Boolean(params.id)

  const kind = (isEdit ? editing.data?.kind : (params.kind as ProviderKind | undefined)) ?? 'openai_compatible'
  const valid = kinds.includes(kind)
  const codexDisabled = kind === 'codex_subscription' && health.data?.features.codex === false
  const title = isEdit ? t('providers.editTitle') : t('providers.chooseTitle')
  useDocumentTitle(title)

  return (
    <SettingsPage title={title} purpose={t('providers.purpose')}>
      <Link
        to="/settings/providers"
        className="inline-flex items-center gap-1 text-[0.8125rem] text-ink-2 hover:text-ink"
      >
        <ChevronLeft aria-hidden className="h-3.5 w-3.5 rtl:-scale-x-100" />
        {t('providers.backToList')}
      </Link>

      {isEdit && editing.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-9 w-1/2" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
        </div>
      ) : isEdit && !editing.data ? (
        <Banner tone="error">{t('common.errorGeneric')}</Banner>
      ) : !valid ? (
        <Banner tone="error">{t('common.errorGeneric')}</Banner>
      ) : codexDisabled ? (
        <Banner tone="warn" title={t('providers.experimental')}>
          {t('providers.kindBodies.codex_subscription')}
        </Banner>
      ) : (
        <ProviderEditor
          key={editing.data?.id ?? kind}
          kind={kind}
          provider={editing.data}
          onDelete={() => navigate('/settings/providers')}
        />
      )}
    </SettingsPage>
  )
}

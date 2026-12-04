import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuthMe } from '../../api/hooks'
import { Banner } from '../../components/ui/banner'
import { Button } from '../../components/ui/button'
import { BrandMark } from '../../components/ui/brand'
import { Spinner } from '../../components/ui/feedback'

export function BootScreen() {
  const { t } = useTranslation()
  return (
    <div className="grid min-h-dvh place-items-center bg-ground">
      <div className="flex flex-col items-center gap-3 text-ink-2">
        <BrandMark size={36} className="text-accent-text" />
        <div className="flex items-center gap-2 text-[0.8125rem]">
          <Spinner />
          {t('common.loadingPage')}
        </div>
      </div>
    </div>
  )
}

export function ServerUnreachable({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation()
  return (
    <div className="grid min-h-dvh place-items-center bg-ground p-4">
      <div className="w-full max-w-[520px]">
        <Banner
          tone="error"
          title={t('errors.appUnreachable')}
          action={
            <Button size="sm" variant="secondary" onClick={onRetry}>
              {t('errors.retryNow')}
            </Button>
          }
        >
          {t('errors.appUnreachableBody')}
        </Banner>
      </div>
    </div>
  )
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const auth = useAuthMe()
  const location = useLocation()
  if (auth.isPending) return <BootScreen />
  if (auth.isError) return <ServerUnreachable onRetry={() => void auth.refetch()} />
  if (auth.data?.setup_required) return <Navigate to="/setup" replace />
  if (!auth.data?.authenticated) {
    const next = encodeURIComponent(`${location.pathname}${location.search}`)
    return <Navigate to={`/login?next=${next}`} replace />
  }
  return <>{children}</>
}

export function SetupGate({ children }: { children: ReactNode }) {
  const auth = useAuthMe()
  if (auth.isPending) return <BootScreen />
  if (auth.isError) return <ServerUnreachable onRetry={() => void auth.refetch()} />
  if (!auth.data?.setup_required && !auth.data?.authenticated) {
    return <Navigate to="/login" replace />
  }
  return <>{children}</>
}

export function LoginGate({ children }: { children: ReactNode }) {
  const auth = useAuthMe()
  const location = useLocation()
  if (auth.isPending) return <BootScreen />
  if (auth.isError) return <ServerUnreachable onRetry={() => void auth.refetch()} />
  if (auth.data?.setup_required) return <Navigate to="/setup" replace />
  if (auth.data?.authenticated) {
    const params = new URLSearchParams(location.search)
    const next = params.get('next')
    return <Navigate to={next && next.startsWith('/') ? next : '/'} replace />
  }
  return <>{children}</>
}

import { lazy, Suspense, useEffect, type ReactNode } from 'react'
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Shell } from './components/layout/Shell'
import { SettingsLayout } from './components/layout/SettingsLayout'
import { LoginGate, RequireAuth, SetupGate } from './features/auth/guards'
import { Button } from './components/ui/button'
import { Skeleton } from './components/ui/feedback'
import { useDocumentTitle } from './lib/hooks'

const HomePage = lazy(() => import('./features/chat/HomePage').then((module) => ({ default: module.HomePage })))
const ConversationPage = lazy(() =>
  import('./features/chat/ConversationPage').then((module) => ({ default: module.ConversationPage })),
)
const LoginPage = lazy(() => import('./features/auth/LoginPage').then((module) => ({ default: module.LoginPage })))
const SetupPage = lazy(() => import('./features/setup/SetupPage').then((module) => ({ default: module.SetupPage })))
const ProvidersPage = lazy(() =>
  import('./features/providers/ProvidersPage').then((module) => ({ default: module.ProvidersPage })),
)
const ProviderTypePage = lazy(() =>
  import('./features/providers/ProviderTypePage').then((module) => ({ default: module.ProviderTypePage })),
)
const ProviderFormPage = lazy(() =>
  import('./features/providers/ProviderFormPage').then((module) => ({ default: module.ProviderFormPage })),
)
const MailboxPage = lazy(() =>
  import('./features/mailbox/MailboxPage').then((module) => ({ default: module.MailboxPage })),
)
const AgentPage = lazy(() =>
  import('./features/settings/AgentPage').then((module) => ({ default: module.AgentPage })),
)
const AppearancePage = lazy(() =>
  import('./features/settings/AppearancePage').then((module) => ({ default: module.AppearancePage })),
)
const ToolsPage = lazy(() => import('./features/tools/ToolsPage').then((module) => ({ default: module.ToolsPage })))

function PageFallback() {
  return (
    <div className="space-y-3 p-4">
      <Skeleton className="h-7 w-48" />
      <Skeleton className="h-4 w-full max-w-[520px]" />
      <Skeleton className="h-24 w-full max-w-[720px]" />
    </div>
  )
}

function page(element: ReactNode) {
  return <Suspense fallback={<PageFallback />}>{element}</Suspense>
}

function NotFound() {
  const { t } = useTranslation()
  useDocumentTitle(t('errors.notFoundTitle'))
  return (
    <div className="mx-auto max-w-[520px] px-4 py-16 text-center">
      <h1 className="t-h2 text-ink">{t('errors.notFoundTitle')}</h1>
      <p className="mt-1.5 text-[0.875rem] leading-5 text-ink-2">{t('errors.notFoundBody')}</p>
      <Button asChild variant="primary" className="mt-5">
        <a href="/">{t('errors.goToChat')}</a>
      </Button>
    </div>
  )
}

/** Focus moves to the page heading on route change. */
function RouteFocus() {
  const location = useLocation()
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const heading = document.querySelector<HTMLElement>('main h1:not(.sr-only), main h2')
      if (heading) {
        heading.setAttribute('tabindex', '-1')
        heading.focus({ preventScroll: true })
      }
    })
    return () => cancelAnimationFrame(frame)
  }, [location.pathname])
  return null
}

export function AppRoutes() {
  return (
    <>
      <RouteFocus />
      <Routes>
        <Route
          path="/setup"
          element={
            <SetupGate>
              {page(<SetupPage />)}
            </SetupGate>
          }
        />
        <Route
          path="/login"
          element={
            <LoginGate>
              {page(<LoginPage />)}
            </LoginGate>
          }
        />

        <Route
          element={
            <RequireAuth>
              <Shell>
                <Outlet />
              </Shell>
            </RequireAuth>
          }
        >
          <Route index element={page(<HomePage />)} />
          <Route path="/c/:id" element={page(<ConversationPage />)} />
          <Route path="/settings" element={<Navigate to="/settings/providers" replace />} />
          <Route path="/settings" element={<SettingsLayout />}>
            <Route path="providers" element={page(<ProvidersPage />)} />
            <Route path="providers/new" element={page(<ProviderTypePage />)} />
            <Route path="providers/new/:kind" element={page(<ProviderFormPage />)} />
            <Route path="providers/:id" element={page(<ProviderFormPage />)} />
            <Route path="mailbox" element={page(<MailboxPage />)} />
            <Route path="agent" element={page(<AgentPage />)} />
            <Route path="tools" element={page(<ToolsPage />)} />
            <Route path="appearance" element={page(<AppearancePage />)} />
          </Route>
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </>
  )
}

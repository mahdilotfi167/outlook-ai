import { QueryClientProvider } from '@tanstack/react-query'
import { DirectionProvider } from '@radix-ui/react-direction'
import { BrowserRouter } from 'react-router-dom'
import { Toaster } from 'sonner'
import { queryClient } from './lib/query'
import { PreferencesProvider, usePreferences } from './lib/preferences'
import { TooltipProvider } from './components/ui/tooltip'
import { AppRoutes } from './routes'

function ThemedApp() {
  const { prefs } = usePreferences()
  const direction = prefs.lang === 'fa' ? 'rtl' : 'ltr'
  return (
    <DirectionProvider dir={direction}>
      <TooltipProvider delayDuration={250}>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
        <Toaster
          position={direction === 'rtl' ? 'bottom-left' : 'bottom-right'}
          theme={prefs.theme}
          duration={5000}
          closeButton
          toastOptions={{
            classNames: {
              toast: '!bg-surface !text-ink !border-border !shadow-[var(--shadow-popover)]',
              description: '!text-ink-2',
            },
          }}
        />
      </TooltipProvider>
    </DirectionProvider>
  )
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <PreferencesProvider>
        <ThemedApp />
      </PreferencesProvider>
    </QueryClientProvider>
  )
}

import { useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Menu, Search } from 'lucide-react'
import { useHealth } from '../../api/hooks'
import { usePreferences } from '../../lib/preferences'
import { useMediaQuery } from '../../lib/hooks'
import { Rail } from './Rail'
import { CommandPalette } from './CommandPalette'
import { Dialog, DialogContent } from '../ui/dialog'
import { Banner } from '../ui/banner'
import { Button } from '../ui/button'
import { BrandSlot } from '../ui/brand'

export function Shell({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const { prefs, setPref } = usePreferences()
  const desktop = useMediaQuery('(min-width: 1024px)')
  const wide = useMediaQuery('(min-width: 1280px)')
  const [midExpanded, setMidExpanded] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const health = useHealth()

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setPaletteOpen((open) => !open)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const collapsed = wide ? prefs.railCollapsed : !midExpanded

  return (
    <div className="flex h-dvh overflow-hidden bg-ground">
      <a
        href="#main"
        className="sr-only z-50 rounded bg-surface px-3 py-2 text-ink shadow-[var(--shadow-popover)] focus:not-sr-only focus:fixed focus:start-2 focus:top-2"
      >
        {t('common.skipToContent')}
      </a>

      {desktop ? (
        <Rail
          collapsed={collapsed}
          onToggleCollapsed={() => {
            if (wide) setPref('railCollapsed', !prefs.railCollapsed)
            else setMidExpanded((value) => !value)
          }}
          onOpenSearch={() => setPaletteOpen(true)}
        />
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        {!desktop ? (
          <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border bg-surface px-2">
            <Button variant="ghost" size="icon" aria-label={t('nav.openMenu')} onClick={() => setMobileOpen(true)}>
              <Menu aria-hidden className="h-4 w-4" />
            </Button>
            <BrandSlot className="text-ink" />
            <Button
              variant="ghost"
              size="icon"
              className="ms-auto"
              aria-label={t('nav.search')}
              onClick={() => setPaletteOpen(true)}
            >
              <Search aria-hidden className="h-4 w-4" />
            </Button>
          </div>
        ) : null}

        <main id="main" tabIndex={-1} className="min-h-0 flex-1 overflow-y-auto">
          {health.isError ? (
            <div className="p-3">
              <Banner
                tone="error"
                title={t('errors.appUnreachable')}
                action={
                  <Button size="sm" variant="secondary" onClick={() => void health.refetch()}>
                    {t('errors.retryNow')}
                  </Button>
                }
              >
                {t('errors.appUnreachableBody')}
              </Banner>
            </div>
          ) : null}
          {children}
        </main>
      </div>

      <Dialog open={mobileOpen} onOpenChange={setMobileOpen}>
        <DialogContent
          title={t('nav.mainNavigation')}
          titleClassName="sr-only"
          side="start"
          hideClose
          className="w-[280px] border-0 p-0"
        >
          <Rail
            collapsed={false}
            onNavigate={() => setMobileOpen(false)}
            onOpenSearch={() => {
              setMobileOpen(false)
              setPaletteOpen(true)
            }}
          />
        </DialogContent>
      </Dialog>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
    </div>
  )
}

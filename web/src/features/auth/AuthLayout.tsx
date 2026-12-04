import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { BrandMark } from '../../components/ui/brand'
import { LanguageSwitch } from '../../components/ui/language-switch'

export function AuthLayout({ children, width = 480 }: { children: ReactNode; width?: number }) {
  const { t } = useTranslation()
  return (
    <div className="min-h-dvh bg-ground">
      <div className="mx-auto flex min-h-dvh w-full flex-col px-4 py-6">
        <header className="flex w-full items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-ink">
            <BrandMark size={26} className="text-accent-text" />
            <span className="text-[0.9375rem] font-semibold">{t('common.appName')}</span>
          </div>
          <LanguageSwitch />
        </header>
        <main className="flex flex-1 items-center justify-center py-8">
          <div className="w-full" style={{ maxWidth: width }}>
            {children}
          </div>
        </main>
        <p className="text-center text-[0.75rem] text-ink-3">{t('common.brandTagline')}</p>
      </div>
    </div>
  )
}

import logoRaw from '../../brand/logo.svg?raw'
import { useTranslation } from 'react-i18next'
import { cn } from '../../lib/utils'

export function BrandMark({ className, size = 28 }: { className?: string; size?: number }) {
  return (
    <span
      aria-hidden
      className={cn('inline-block shrink-0 [&>svg]:block [&>svg]:h-full [&>svg]:w-full', className)}
      style={{ width: size, height: size }}
      dangerouslySetInnerHTML={{ __html: logoRaw }}
    />
  )
}

export function BrandSlot({ compact = false, className }: { compact?: boolean; className?: string }) {
  const { t } = useTranslation()
  return (
    <div className={cn('flex items-center gap-2 text-rail-ink', className)}>
      <BrandMark size={28} />
      {!compact ? <span className="truncate text-[0.9375rem] font-semibold">{t('common.appName')}</span> : null}
    </div>
  )
}

import type { ReactNode } from 'react'
import { AlertCircle, CheckCircle2, Info, TriangleAlert } from 'lucide-react'
import { cn } from '../../lib/utils'

export type BannerTone = 'info' | 'warn' | 'error' | 'success'

const styles: Record<BannerTone, { box: string; icon: ReactNode }> = {
  info: { box: 'bg-accent-soft text-accent-soft-ink', icon: <Info /> },
  warn: { box: 'bg-warn-soft text-warn', icon: <TriangleAlert /> },
  error: { box: 'bg-danger-soft text-danger', icon: <AlertCircle /> },
  success: { box: 'bg-ok-soft text-ok', icon: <CheckCircle2 /> },
}

export function Banner({
  tone,
  title,
  children,
  action,
  className,
  compact,
}: {
  tone: BannerTone
  title?: string
  children?: ReactNode
  action?: ReactNode
  className?: string
  compact?: boolean
}) {
  const style = styles[tone]
  return (
    <div
      className={cn(
        'flex items-start gap-2.5 rounded-[var(--radius-control)] px-3',
        compact ? 'py-2' : 'py-2.5',
        style.box,
        className,
      )}
      role={tone === 'error' ? 'alert' : 'status'}
    >
      <span aria-hidden className="mt-0.5 shrink-0 [&>svg]:h-4 [&>svg]:w-4">
        {style.icon}
      </span>
      <div className="min-w-0 flex-1 text-[0.8125rem] leading-5">
        {title ? <p className="font-semibold">{title}</p> : null}
        {children ? <div className={cn(title && 'mt-0.5 opacity-90')}>{children}</div> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  )
}

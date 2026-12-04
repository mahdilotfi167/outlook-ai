import type { ReactNode } from 'react'
import { LoaderCircle } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn } from '../../lib/utils'

export function Spinner({ className, label }: { className?: string; label?: string }) {
  const { t } = useTranslation()
  return (
    <span className="inline-flex items-center gap-1.5">
      <LoaderCircle aria-hidden className={cn('spinner h-4 w-4 text-accent-text', className)} />
      <span className="sr-only">{label ?? t('common.working')}</span>
    </span>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn('animate-pulse rounded bg-surface-2', className)} />
}

export function StatusDot({ tone }: { tone: 'ok' | 'warn' | 'danger' | 'neutral' }) {
  const color =
    tone === 'ok' ? 'bg-ok' : tone === 'warn' ? 'bg-warn' : tone === 'danger' ? 'bg-danger' : 'bg-ink-3'
  return <span aria-hidden className={cn('inline-block h-2 w-2 shrink-0 rounded-full', color)} />
}

export function EmptyState({
  icon,
  title,
  children,
  action,
  className,
}: {
  icon?: ReactNode
  title: ReactNode
  children?: ReactNode
  action?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('rounded-[var(--radius-card)] border border-border bg-surface px-5 py-8 text-center', className)}>
      {icon ? <div className="mb-3 flex justify-center text-ink-3 [&>svg]:h-7 [&>svg]:w-7">{icon}</div> : null}
      <p className="t-h3 text-ink">{title}</p>
      {children ? <div className="mx-auto mt-1.5 max-w-[36rem] text-[0.875rem] leading-5 text-ink-2">{children}</div> : null}
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  )
}

export function Separator({ className }: { className?: string }) {
  return <hr className={cn('border-0 border-t border-border', className)} />
}

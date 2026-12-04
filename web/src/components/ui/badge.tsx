import type { ReactNode } from 'react'
import { cn } from '../../lib/utils'

export type BadgeTone = 'neutral' | 'accent' | 'ok' | 'warn' | 'danger' | 'experimental'

const tones: Record<BadgeTone, string> = {
  neutral: 'bg-surface-2 text-ink-2 border-border',
  accent: 'bg-accent-soft text-accent-soft-ink border-transparent',
  ok: 'bg-ok-soft text-ok border-transparent',
  warn: 'bg-warn-soft text-warn border-transparent',
  danger: 'bg-danger-soft text-danger border-transparent',
  experimental: 'bg-surface-2 text-ink-2 border-border-strong border-dashed',
}

export function Badge({
  tone = 'neutral',
  icon,
  children,
  className,
}: {
  tone?: BadgeTone
  icon?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <span
      className={cn(
        'inline-flex h-[22px] items-center gap-1 rounded-full border px-2 text-[0.75rem] font-medium leading-none whitespace-nowrap',
        tones[tone],
        className,
      )}
    >
      {icon ? <span aria-hidden className="grid h-3 w-3 place-items-center [&>svg]:h-3 [&>svg]:w-3">{icon}</span> : null}
      {children}
    </span>
  )
}

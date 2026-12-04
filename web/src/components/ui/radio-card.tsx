import * as RadioGroup from '@radix-ui/react-radio-group'
import type { ReactNode } from 'react'
import { cn } from '../../lib/utils'

export function RadioCardGroup({
  value,
  onChange,
  ariaLabel,
  children,
  className,
}: {
  value: string
  onChange: (value: string) => void
  ariaLabel: string
  children: ReactNode
  className?: string
}) {
  return (
    <RadioGroup.Root
      value={value}
      onValueChange={onChange}
      aria-label={ariaLabel}
      className={cn('grid gap-2', className)}
    >
      {children}
    </RadioGroup.Root>
  )
}

export function RadioCard({
  value,
  title,
  description,
  badge,
  icon,
  disabled,
}: {
  value: string
  title: string
  description?: ReactNode
  badge?: ReactNode
  icon?: ReactNode
  disabled?: boolean
}) {
  return (
    <RadioGroup.Item
      value={value}
      disabled={disabled}
      className={cn(
        'group flex w-full items-start gap-3 rounded-[var(--radius-card)] border border-border bg-surface p-3 text-start transition-colors duration-[var(--dur-fast)] hover:border-border-strong data-[state=checked]:border-accent data-[state=checked]:bg-accent-soft/40 disabled:opacity-50',
      )}
    >
      {icon ? (
        <span aria-hidden className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-[var(--radius-control)] bg-surface-2 text-ink-2 [&>svg]:h-4 [&>svg]:w-4">
          {icon}
        </span>
      ) : null}
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="t-ui font-semibold text-ink">{title}</span>
          {badge}
        </span>
        {description ? <span className="mt-0.5 block text-[0.8125rem] leading-5 text-ink-2">{description}</span> : null}
      </span>
      <span
        aria-hidden
        className="mt-1 grid h-4 w-4 shrink-0 place-items-center rounded-full border border-border-strong group-data-[state=checked]:border-accent"
      >
        <span className="h-2 w-2 rounded-full bg-accent opacity-0 group-data-[state=checked]:opacity-100" />
      </span>
    </RadioGroup.Item>
  )
}

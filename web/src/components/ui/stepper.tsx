import { useTranslation } from 'react-i18next'
import { cn } from '../../lib/utils'

export function StepBar({
  current,
  total,
  label,
  className,
}: {
  current: number
  total: number
  label?: string
  className?: string
}) {
  const { t } = useTranslation()
  return (
    <div className={cn('space-y-2', className)}>
      {label ? <p className="t-caption text-ink-2">{label}</p> : null}
      <div
        role="progressbar"
        aria-valuemin={1}
        aria-valuemax={total}
        aria-valuenow={current}
        aria-label={label ?? t('setup.step', { current, total })}
        className="flex gap-1"
      >
        {Array.from({ length: total }, (_, index) => (
          <span
            key={index}
            className={cn('h-1 flex-1 rounded-full', index < current ? 'bg-accent' : 'bg-border')}
          />
        ))}
      </div>
    </div>
  )
}

export function VerticalStepper({
  steps,
  current,
  className,
}: {
  steps: Array<{ title: string; body?: React.ReactNode }>
  current: number
  className?: string
}) {
  return (
    <ol className={cn('space-y-0', className)}>
      {steps.map((step, index) => {
        const active = index === current
        const done = index < current
        return (
          <li key={step.title} className="relative flex gap-3 pb-5 last:pb-0">
            {index < steps.length - 1 ? (
              <span
                aria-hidden
                className={cn('absolute start-[11px] top-6 h-full w-px', done ? 'bg-accent' : 'bg-border')}
              />
            ) : null}
            <span
              aria-hidden
              className={cn(
                'relative z-10 mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full border text-[0.75rem] font-semibold',
                done && 'border-accent bg-accent text-accent-contrast',
                active && 'border-accent bg-surface text-accent-text',
                !done && !active && 'border-border-strong bg-surface text-ink-3',
              )}
            >
              {done ? '✓' : index + 1}
            </span>
            <div className="min-w-0 flex-1">
              <p className={cn('text-[0.875rem] font-semibold', active || done ? 'text-ink' : 'text-ink-3')}>
                {step.title}
              </p>
              {active && step.body ? <div className="mt-2">{step.body}</div> : null}
            </div>
          </li>
        )
      })}
    </ol>
  )
}

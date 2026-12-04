import * as SwitchPrimitive from '@radix-ui/react-switch'
import { cn } from '../../lib/utils'

export function Switch({
  checked,
  onCheckedChange,
  disabled,
  className,
  'aria-label': ariaLabel,
}: {
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  disabled?: boolean
  className?: string
  'aria-label'?: string
}) {
  return (
    <SwitchPrimitive.Root
      checked={checked}
      onCheckedChange={onCheckedChange}
      disabled={disabled}
      aria-label={ariaLabel}
      className={cn(
        'relative h-5 w-9 shrink-0 rounded-full border border-border-strong bg-surface-2 transition-colors duration-[var(--dur-fast)] data-[state=checked]:border-accent data-[state=checked]:bg-accent disabled:opacity-50',
        className,
      )}
    >
      <SwitchPrimitive.Thumb className="absolute start-0.5 top-0.5 block h-4 w-4 rounded-full bg-surface shadow-sm transition-[inset-inline-start] duration-[var(--dur-fast)] data-[state=checked]:start-[18px]" />
    </SwitchPrimitive.Root>
  )
}

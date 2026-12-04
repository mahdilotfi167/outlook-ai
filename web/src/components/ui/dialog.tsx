import * as DialogPrimitive from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn } from '../../lib/utils'

export const Dialog = DialogPrimitive.Root
export const DialogTrigger = DialogPrimitive.Trigger
export const DialogTitle = DialogPrimitive.Title

export function DialogContent({
  children,
  className,
  title,
  description,
  side = 'center',
  hideClose,
  titleClassName,
}: {
  children: React.ReactNode
  className?: string
  title: string
  description?: string
  side?: 'center' | 'start'
  hideClose?: boolean
  titleClassName?: string
}) {
  const { t } = useTranslation()
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-[var(--scrim)] data-[state=open]:animate-in" />
      <DialogPrimitive.Content
        className={cn(
          'fixed z-50 border border-border bg-surface text-ink shadow-[var(--shadow-popover)] focus:outline-none',
          side === 'center'
            ? 'start-1/2 top-1/2 w-[min(92vw,560px)] -translate-x-1/2 -translate-y-1/2 rounded-[var(--radius-overlay)] p-4 rtl:translate-x-1/2'
            : 'inset-y-0 start-0 w-[min(88vw,320px)] overflow-y-auto border-y-0 border-s-0 p-3',
          className,
        )}
      >
        <DialogPrimitive.Title
          className={cn(
            't-h3 pe-8',
            description ? 'mb-1' : 'mb-3',
            titleClassName,
          )}
        >
          {title}
        </DialogPrimitive.Title>
        {description ? (
          <DialogPrimitive.Description className="mb-4 text-[0.8125rem] leading-5 text-ink-2">
            {description}
          </DialogPrimitive.Description>
        ) : null}
        {!hideClose ? (
          <DialogPrimitive.Close
            className="absolute end-2 top-2 grid h-8 w-8 place-items-center rounded-[var(--radius-control)] text-ink-3 hover:bg-surface-2 hover:text-ink"
            aria-label={t('common.close')}
          >
            <X aria-hidden className="h-4 w-4" />
          </DialogPrimitive.Close>
        ) : null}
        {children}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  )
}

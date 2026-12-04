import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowUp, Square } from 'lucide-react'
import { usePreferences } from '../../lib/preferences'
import { useAutosizeTextarea } from '../../lib/hooks'
import { cn } from '../../lib/utils'
import { Button } from '../../components/ui/button'

export function Composer({
  value,
  onChange,
  onSubmit,
  onStop,
  streaming,
  disabled,
  placeholder,
  focusKey,
}: {
  value: string
  onChange: (value: string) => void
  onSubmit: () => void
  onStop: () => void
  streaming: boolean
  disabled?: boolean
  placeholder?: string
  focusKey?: number
}) {
  const { t } = useTranslation()
  const { prefs } = usePreferences()
  const ref = useRef<HTMLTextAreaElement>(null)
  useAutosizeTextarea(ref, value, 8)

  useEffect(() => {
    if (focusKey === undefined) return
    ref.current?.focus()
  }, [focusKey])

  const submit = () => {
    if (streaming || disabled) return
    if (!value.trim()) return
    onSubmit()
  }

  return (
    <div>
      <div
        className={cn(
          'flex items-end gap-1.5 rounded-[var(--radius-card)] border border-border-strong bg-surface p-1.5 ps-3 transition-shadow focus-within:outline-2 focus-within:outline-offset-0 focus-within:outline-accent-text',
          disabled && 'opacity-70',
        )}
      >
        <textarea
          ref={ref}
          dir="auto"
          rows={1}
          value={value}
          disabled={disabled && !streaming}
          placeholder={placeholder ?? t('chat.placeholder')}
          aria-label={t('chat.placeholder')}
          onChange={(event) => onChange(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || event.keyCode === 229) return
            if (event.key === 'Escape' && streaming) {
              event.preventDefault()
              onStop()
              return
            }
            if (event.key !== 'Enter') return
            const submitKey =
              prefs.sendKey === 'enter'
                ? !event.shiftKey
                : event.metaKey || event.ctrlKey
            if (submitKey) {
              event.preventDefault()
              submit()
            }
          }}
          className="max-h-48 min-h-9 flex-1 resize-none bg-transparent py-1.5 text-[0.9375rem] leading-6 text-ink outline-none placeholder:text-ink-3"
        />
        {streaming ? (
          <Button
            type="button"
            variant="primary"
            size="icon"
            className="h-9 w-9 shrink-0 rounded-full"
            aria-label={t('chat.stop')}
            title={t('chat.stopHint')}
            onClick={onStop}
          >
            <Square aria-hidden className="h-3.5 w-3.5 fill-current" />
          </Button>
        ) : (
          <Button
            type="button"
            variant="primary"
            size="icon"
            className="h-9 w-9 shrink-0 rounded-full"
            aria-label={t('chat.messageAssistant')}
            disabled={disabled || !value.trim()}
            onClick={submit}
          >
            <ArrowUp aria-hidden className="h-4 w-4" />
          </Button>
        )}
      </div>
      <p className="mt-1.5 text-center text-[0.75rem] leading-4 text-ink-3">{t('chat.safetyLine')}</p>
    </div>
  )
}

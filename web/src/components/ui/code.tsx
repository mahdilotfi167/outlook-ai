import { useMemo, useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useCopy } from '../../lib/copy'
import { cn, safeJson } from '../../lib/utils'
import { Button } from './button'

export function CodeBlock({
  text,
  label,
  className,
  maxHeight = 320,
}: {
  text: string
  label?: string
  className?: string
  maxHeight?: number
}) {
  const { t } = useTranslation()
  const copy = useCopy()
  const [copied, setCopied] = useState(false)
  return (
    <div className={cn('overflow-hidden rounded-[var(--radius-control)] border border-border bg-surface-2', className)}>
      <div className="flex h-8 items-center justify-between gap-2 border-b border-border px-2">
        <span className="truncate text-[0.6875rem] font-medium uppercase tracking-wide text-ink-3">{label}</span>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="h-6 w-6"
          aria-label={t('common.copy')}
          onClick={async () => {
            await copy(text)
            setCopied(true)
            setTimeout(() => setCopied(false), 1500)
          }}
        >
          {copied ? <Check aria-hidden className="h-3.5 w-3.5" /> : <Copy aria-hidden className="h-3.5 w-3.5" />}
        </Button>
      </div>
      <pre
        dir="ltr"
        className="overflow-auto p-2.5 text-start font-mono text-[0.75rem] leading-5 text-ink"
        style={{ maxHeight }}
      >
        <code>{text}</code>
      </pre>
    </div>
  )
}

export function JsonView({
  value,
  label,
  maxHeight = 320,
  maxBytes = 20_000,
  className,
}: {
  value: unknown
  label?: string
  maxHeight?: number
  maxBytes?: number
  className?: string
}) {
  const { t } = useTranslation()
  const [showAll, setShowAll] = useState(false)
  const serialized = useMemo(() => safeJson(value, maxBytes), [value, maxBytes])
  return (
    <div className={cn('space-y-1', className)}>
      <CodeBlock
        text={showAll ? (JSON.stringify(value, null, 2) ?? '') : serialized.text}
        label={label}
        maxHeight={maxHeight}
      />
      {serialized.truncated && !showAll ? (
        <div className="flex items-center justify-between gap-2 text-[0.75rem] text-ink-3">
          <span>{t('tool.truncated')}</span>
          <Button type="button" variant="ghost" size="sm" onClick={() => setShowAll(true)}>
            {t('tool.showAll')}
          </Button>
        </div>
      ) : null}
    </div>
  )
}

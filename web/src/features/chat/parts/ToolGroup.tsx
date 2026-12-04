import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronDown, Wrench } from 'lucide-react'
import { cn } from '../../../lib/utils'
import { isDraftOutput } from '../../../lib/summarize-tool'
import { ToolCard, type ToolPartLike } from './ToolCard'

interface ChatMessageLike {
  id?: string
  role?: string
  parts?: Array<{ type: string; output?: unknown; state?: string }>
}

export function ToolGroup({
  parts,
  messages,
  onRespond,
  streaming,
  createdAt,
}: {
  parts: ToolPartLike[]
  messages: ChatMessageLike[]
  onRespond: (id: string, approved: boolean) => void
  streaming: boolean
  createdAt?: string
}) {
  const { t } = useTranslation()
  const [expanded, setExpanded] = useState(false)
  const special = parts.some(
    (part) =>
      part.state === 'output-error' ||
      part.state === 'output-denied' ||
      part.state === 'approval-requested' ||
      (part.state === 'approval-responded' && part.approval?.approved === false) ||
      isDraftOutput(part.type.replace(/^tool-/, ''), part.output),
  )
  const forceOpen = streaming || special
  const open = expanded || forceOpen

  return (
    <div className="rounded-[var(--radius-card)] border border-border bg-surface">
      {!forceOpen ? (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setExpanded((value) => !value)}
          className="flex h-9 w-full items-center gap-2 rounded-[var(--radius-card)] px-2.5 text-start hover:bg-surface-2/60"
        >
          <span aria-hidden className="grid h-6 w-6 place-items-center rounded-[var(--radius-control)] bg-surface-2 text-ink-2">
            <Wrench className="h-3.5 w-3.5" />
          </span>
          <span className="flex-1 text-[0.8125rem] font-medium text-ink">
            {t('tool.usedTools', { count: parts.length })}
          </span>
          <ChevronDown
            aria-hidden
            className={cn('h-3.5 w-3.5 text-ink-3 transition-transform duration-[var(--dur-fast)]', open && 'rotate-180')}
          />
        </button>
      ) : null}
      {open ? (
        <div className={cn('space-y-1', forceOpen ? '' : 'border-t border-border p-1.5')}>
          {parts.map((part) => (
            <ToolCard
              key={part.toolCallId ?? part.type}
              part={part}
              messages={messages}
              onRespond={onRespond}
              streaming={streaming}
              animateStamp={streaming}
              createdAt={createdAt}
            />
          ))}
        </div>
      ) : null}
    </div>
  )
}

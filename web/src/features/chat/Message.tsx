import { memo, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Copy, RefreshCw, Square } from 'lucide-react'
import { BrandMark } from '../../components/ui/brand'
import { useCopy } from '../../lib/copy'
import { useFormat } from '../../lib/format'
import { cn } from '../../lib/utils'
import { Markdown } from './Markdown'
import { ToolCard, type ToolPartLike } from './parts/ToolCard'
import { ToolGroup } from './parts/ToolGroup'

export interface UIMessageLike {
  id?: string
  role?: string
  metadata?: { createdAt?: string; model?: string; provider?: string } | null
  parts?: Array<{ type: string; text?: string; [key: string]: unknown }>
}

function isToolPart(part: { type: string }) {
  return part.type.startsWith('tool-') || part.type === 'dynamic-tool'
}

export const Message = memo(function Message({
  message,
  messages,
  streaming,
  isLastAssistant,
  onRegenerate,
  onRespond,
}: {
  message: UIMessageLike
  messages: UIMessageLike[]
  streaming: boolean
  isLastAssistant: boolean
  onRegenerate: () => void
  onRespond: (id: string, approved: boolean) => void
}) {
  const { t } = useTranslation()
  const format = useFormat()
  const copy = useCopy()
  const parts = useMemo(() => message.parts ?? [], [message.parts])
  const createdAt = message.metadata?.createdAt

  if (message.role === 'user') {
    const text = parts
      .filter((part) => part.type === 'text')
      .map((part) => part.text ?? '')
      .join('\n')
    return (
      <div className="group/message flex justify-end">
        <div className="max-w-[85%]">
          <div
            dir="auto"
            className="rounded-[var(--radius-card)] rounded-te-[2px] bg-accent-soft px-3 py-2 text-[0.9375rem] leading-6 text-accent-soft-ink whitespace-pre-wrap [overflow-wrap:anywhere]"
          >
            {text}
          </div>
          {createdAt ? (
            <p className="mt-0.5 text-end text-[0.6875rem] text-ink-3 opacity-0 transition-opacity group-hover/message:opacity-100 group-focus-within/message:opacity-100">
              <time dateTime={createdAt} className="tabular-nums">
                {format.time(createdAt)}
              </time>
            </p>
          ) : null}
        </div>
      </div>
    )
  }

  if (message.role !== 'assistant') return null

  const allText = parts
    .filter((part) => part.type === 'text')
    .map((part) => part.text ?? '')
    .join('\n')

  const blocks: Array<{ kind: 'text'; text: string } | { kind: 'tools'; tools: ToolPartLike[] }> = []
  for (const part of parts) {
    if (isToolPart(part)) {
      const last = blocks[blocks.length - 1]
      if (last?.kind === 'tools') last.tools.push(part as unknown as ToolPartLike)
      else blocks.push({ kind: 'tools', tools: [part as unknown as ToolPartLike] })
    } else if (part.type === 'text') {
      const text = part.text ?? ''
      if (text) blocks.push({ kind: 'text', text })
    }
  }

  const finished = !streaming
  const lastTextIndex = blocks.map((block) => block.kind).lastIndexOf('text')

  return (
    <div className="group/message flex gap-2.5">
      <span className="mt-0.5 shrink-0 text-accent-text" aria-hidden>
        <BrandMark size={24} />
      </span>
      <div className="min-w-0 flex-1 space-y-1">
        {blocks.map((block, index) => {
          if (block.kind === 'text') {
            return (
              <div key={`text-${index}`} className="relative">
                <Markdown text={block.text} />
                {streaming && index === lastTextIndex ? <span aria-hidden className="stream-caret" /> : null}
              </div>
            )
          }
          const count = block.tools.length
          if (count >= 3 && finished) {
            return (
              <ToolGroup
                key={`tools-${index}`}
                parts={block.tools}
                messages={messages}
                onRespond={onRespond}
                streaming={false}
                createdAt={createdAt}
              />
            )
          }
          return (
            <div key={`tools-${index}`} className="space-y-1">
              {block.tools.map((tool) => (
                <ToolCard
                  key={tool.toolCallId ?? tool.type}
                  part={tool}
                  messages={messages}
                  onRespond={onRespond}
                  streaming={streaming}
                  animateStamp={streaming}
                  createdAt={createdAt}
                />
              ))}
            </div>
          )
        })}

        {message.metadata?.model ? (
          <p className="text-[0.6875rem] text-ink-3">
            {message.metadata.provider ? `${message.metadata.provider} · ` : ''}
            <bdi>{message.metadata.model}</bdi>
          </p>
        ) : null}

        <div
          className={cn(
            'flex items-center gap-1 pt-0.5 opacity-100 transition-opacity sm:opacity-0 sm:group-hover/message:opacity-100 sm:group-focus-within/message:opacity-100',
          )}
        >
          <button
            type="button"
            onClick={() => copy(allText)}
            aria-label={t('chat.copyMessage')}
            className="grid h-7 w-7 place-items-center rounded text-ink-3 hover:bg-surface-2 hover:text-ink"
          >
            <Copy aria-hidden className="h-3.5 w-3.5" />
          </button>
          {isLastAssistant ? (
            <button
              type="button"
              onClick={onRegenerate}
              aria-label={t('chat.retry')}
              className="grid h-7 w-7 place-items-center rounded text-ink-3 hover:bg-surface-2 hover:text-ink"
            >
              <RefreshCw aria-hidden className="h-3.5 w-3.5" />
            </button>
          ) : null}
          {createdAt ? (
            <span className="ms-1 text-[0.6875rem] text-ink-3 tabular-nums">{format.time(createdAt)}</span>
          ) : null}
        </div>
      </div>
    </div>
  )
})

export function StoppedBadge() {
  const { t } = useTranslation()
  return (
    <div className="flex items-center gap-1.5 ps-8 text-[0.75rem] text-ink-3">
      <Square aria-hidden className="h-2.5 w-2.5" />
      <span>{t('chat.stopped')}</span>
    </div>
  )
}

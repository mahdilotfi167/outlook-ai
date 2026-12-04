import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { AlertTriangle, ChevronRight, PauseCircle } from 'lucide-react'
import type { MessageSummary } from '../../../api/types'
import { useFormat } from '../../../lib/format'
import { toolRisk, toolSummary } from '../../../lib/summarize-tool'
import { Button } from '../../../components/ui/button'
import { CodeBlock } from '../../../components/ui/code'

interface Part {
  type: string
  input?: unknown
  approval?: { id: string }
  toolCallId?: string
}

interface ChatMessageLike {
  id?: string
  role?: string
  parts?: Array<{ type: string; output?: unknown; state?: string }>
}

function collectAffected(messages: ChatMessageLike[]): Map<string, MessageSummary> {
  const map = new Map<string, MessageSummary>()
  for (const message of messages) {
    for (const part of message.parts ?? []) {
      if (!part.type.startsWith('tool-') || !part.output || typeof part.output !== 'object') continue
      const output = part.output as Record<string, any>
      if (Array.isArray(output.items)) {
        for (const item of output.items) {
          if (item?.handle && item?.subject) map.set(item.handle, item as MessageSummary)
        }
      }
      if (output.handle && output.subject && output.from) {
        map.set(output.handle, output as MessageSummary)
      }
    }
  }
  return map
}

export function ApprovalCard({
  part,
  messages,
  onRespond,
}: {
  part: Part
  messages: ChatMessageLike[]
  onRespond: (id: string, approved: boolean) => void
}) {
  const { t } = useTranslation()
  const format = useFormat()
  const name = part.type.replace(/^tool-/, '')
  const input = (part.input ?? {}) as Record<string, any>
  const affected = useMemo(() => collectAffected(messages), [messages])
  const handles: string[] = Array.isArray(input.handles)
    ? input.handles
    : input.handle
      ? [input.handle]
      : Array.isArray(input.message_handles)
        ? input.message_handles
        : []
  const items = handles.map((handle) => ({ handle, message: affected.get(handle) }))
  const risk = toolRisk(name)

  const summary =
    (name === 'delete_messages' || name === 'move_messages') && handles.length
      ? t('approval.moveTo', {
          count: format.integer(handles.length),
          folder: input.folder ?? t('approval.deletedItems'),
        })
      : toolSummary(name, input, t, format) || t('approval.title')

  return (
    <div
      role="alert"
      data-approval-id={part.approval?.id}
      className="rounded-[var(--radius-card)] border border-warn/30 border-s-[3px] border-s-warn bg-warn-soft p-3"
    >
      <div className="flex items-start gap-2">
        <PauseCircle aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-warn" />
        <div className="min-w-0 flex-1">
          <p className="text-[0.875rem] font-semibold text-warn" tabIndex={-1} data-approval-title>
            {t('approval.title')}
          </p>
          <p className="mt-1 text-[0.875rem] leading-5 text-ink [unicode-bidi:plaintext]" dir="auto">
            {summary}
          </p>

          {items.length ? (
            <ul className="mt-2 space-y-1">
              {items.slice(0, 5).map((item) => (
                <li key={item.handle} className="flex items-start gap-1.5 text-[0.8125rem] leading-5 text-ink-2">
                  <ChevronRight aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0 rtl:-scale-x-100" />
                  {item.message ? (
                    <span className="min-w-0 [unicode-bidi:plaintext]" dir="auto">
                      <span className="font-medium text-ink">“{item.message.subject}”</span>
                      <span className="text-ink-3">
                        {' '}
                        — {item.message.from.name || item.message.from.email},{' '}
                        <span className="tnum">{format.dateShort(item.message.received)}</span>
                      </span>
                    </span>
                  ) : (
                    <span className="font-mono text-[0.75rem] text-ink-2" dir="ltr">
                      {t('approval.unmatched', { handle: item.handle })}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          ) : null}
          {items.length > 5 ? (
            <p className="mt-1 ps-5 text-[0.75rem] text-ink-2">
              {t('approval.moreItems', { count: format.integer(items.length - 5) })}
            </p>
          ) : null}

          <p className="mt-2 flex items-start gap-1.5 text-[0.75rem] leading-4 text-ink-2">
            <AlertTriangle aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            {risk === 'destructive' ? t('approval.riskDelete') : t('approval.riskWrite')}
          </p>

          <details className="mt-2 text-[0.75rem] text-ink-2">
            <summary className="cursor-pointer">{t('approval.technical')}</summary>
            <div className="mt-1.5">
              <CodeBlock text={JSON.stringify(part.input ?? {}, null, 2)} label={t('tool.arguments')} maxHeight={200} />
            </div>
          </details>

          <div className="mt-3 flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => onRespond(part.approval!.id, false)}>
              {t('approval.decline')}
            </Button>
            <Button variant="primary" size="sm" onClick={() => onRespond(part.approval!.id, true)}>
              {t('approval.approve')}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

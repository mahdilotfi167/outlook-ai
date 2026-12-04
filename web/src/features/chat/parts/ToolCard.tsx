import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { BookOpen, ChevronDown, Pencil, Trash2 } from 'lucide-react'
import type { DraftResult } from '../../../api/types'
import { useFormat } from '../../../lib/format'
import { isDraftOutput, resultSummary, runningTitle, toolRisk, toolSummary, toolTitle } from '../../../lib/summarize-tool'
import { cn } from '../../../lib/utils'
import { Spinner } from '../../../components/ui/feedback'
import { SmallPostmark } from '../../../components/ui/postmark'
import { JsonView } from '../../../components/ui/code'
import { DraftCard } from './DraftCard'
import { ApprovalCard } from './ApprovalCard'
import { ToolResult } from '../renderers'

export interface ToolPartLike {
  type: string
  toolCallId?: string
  toolName?: string
  state?: string
  input?: unknown
  output?: unknown
  errorText?: string
  approval?: { id: string; approved?: boolean }
}

interface ChatMessageLike {
  id?: string
  role?: string
  parts?: Array<{ type: string; output?: unknown; state?: string }>
}

const riskIcon = {
  read: <BookOpen />,
  write: <Pencil />,
  destructive: <Trash2 />,
}

export function ToolCard({
  part,
  messages,
  onRespond,
  streaming,
  animateStamp,
  createdAt,
}: {
  part: ToolPartLike
  messages: ChatMessageLike[]
  onRespond: (id: string, approved: boolean) => void
  streaming: boolean
  animateStamp: boolean
  createdAt?: string
}) {
  const { t } = useTranslation()
  const format = useFormat()
  const [expanded, setExpanded] = useState(false)

  const name = part.type === 'dynamic-tool' ? (part.toolName ?? 'tool') : part.type.replace(/^tool-/, '')
  const state = part.state ?? 'input-streaming'
  const risk = toolRisk(name)
  const draft = isDraftOutput(name, part.output)
  const approved = part.approval?.approved
  const denied = state === 'output-denied' || (state === 'approval-responded' && approved === false)

  if (state === 'approval-requested') {
    return <ApprovalCard part={part} messages={messages} onRespond={onRespond} />
  }

  const running = state === 'input-streaming' || state === 'input-available' || state === 'approval-responded'
  const failed = state === 'output-error'
  const detailsOpen = expanded || failed || denied

  const summary = toolSummary(name, part.input, t, format)
  const result = failed ? part.errorText : resultSummary(name, part.output, t, format)

  const iconTone =
    risk === 'destructive'
      ? 'bg-danger-soft text-danger'
      : risk === 'write'
        ? 'bg-accent-soft text-accent-soft-ink'
        : 'bg-surface-2 text-ink-2'

  return (
    <div
      className="rounded-[var(--radius-card)] border border-border bg-surface"
      data-tool-call-id={part.toolCallId}
    >
      <div className="flex items-stretch">
        <button
          type="button"
          aria-expanded={detailsOpen}
          onClick={() => setExpanded((value) => !value)}
          className="flex min-w-0 flex-1 items-center gap-2.5 rounded-s-[var(--radius-card)] px-2.5 py-2 text-start hover:bg-surface-2/60"
        >
          <span aria-hidden className={cn('grid h-7 w-7 shrink-0 place-items-center rounded-[var(--radius-control)] [&>svg]:h-3.5 [&>svg]:w-3.5', iconTone)}>
            {riskIcon[risk]}
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-baseline gap-x-1.5">
              <span className="text-[0.8125rem] font-semibold text-ink">
                {running ? runningTitle(name, t) : toolTitle(name, t)}
              </span>
              {summary ? (
                <span className="min-w-0 truncate text-[0.75rem] text-ink-2 [unicode-bidi:plaintext]" dir="auto">
                  · {summary}
                </span>
              ) : null}
            </span>
            {!running && state !== 'output-denied' && result ? (
              <span
                className={cn(
                  'mt-0.5 block truncate text-[0.75rem] leading-4',
                  failed ? 'whitespace-normal text-danger' : 'text-ink-2',
                )}
                dir="auto"
              >
                {result}
              </span>
            ) : null}
          </span>
          <span className="flex shrink-0 items-center gap-2 text-[0.75rem] text-ink-3">
            {state === 'output-available' && part.output && typeof (part.output as any).duration_ms === 'number' ? (
              <span className="tabular-nums">{format.duration((part.output as any).duration_ms)}</span>
            ) : null}
            {running ? (
              <Spinner />
            ) : denied ? (
              <SmallPostmark kind="declined" time={format.time(createdAt ?? new Date())} />
            ) : failed ? (
              <span className="text-danger">{t('tool.status.error')}</span>
            ) : state === 'output-available' && approved === true ? (
              <SmallPostmark kind="approved" time={format.time(createdAt ?? new Date())} />
            ) : state === 'output-available' ? (
              <svg aria-hidden width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--ok)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="m4 12.5 5 5L20 6.5" />
              </svg>
            ) : null}
            <ChevronDown
              aria-hidden
              className={cn('h-3.5 w-3.5 transition-transform duration-[var(--dur-fast)]', detailsOpen && 'rotate-180')}
            />
          </span>
        </button>
      </div>

      {draft ? (
        <div className="border-t border-border p-2.5">
          <DraftCard output={part.output as DraftResult} animateStamp={animateStamp} />
        </div>
      ) : null}

      {detailsOpen ? (
        <div className="space-y-2 border-t border-border px-2.5 py-2">
          {denied ? <p className="text-[0.8125rem] leading-5 text-ink-2">{t('tool.deniedBody')}</p> : null}
          <p className="text-[0.75rem] leading-4 text-ink-3">
            {t(`tool.risk.${risk === 'destructive' ? 'delete' : risk}` as never)}
            {' · '}
            {t(`tool.risk.${risk === 'destructive' ? 'deleteBody' : risk === 'write' ? 'writeBody' : 'readBody'}` as never)}
          </p>
          {state === 'output-available' && !draft ? <ToolResult name={name} output={part.output} /> : null}
          {part.input !== undefined ? (
            <JsonView value={part.input} label={t('tool.input')} maxHeight={160} />
          ) : null}
          {part.output !== undefined && !draft ? (
            <JsonView value={part.output} label={t('tool.output')} maxHeight={320} />
          ) : null}
          {draft && part.output !== undefined ? (
            <JsonView value={part.output} label={t('tool.output')} maxHeight={320} />
          ) : null}
          {streaming && state === 'input-available' ? (
            <p className="flex items-center gap-1.5 text-[0.75rem] text-ink-3">
              <Spinner /> {runningTitle(name, t)}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

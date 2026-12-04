import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Flag, Paperclip } from 'lucide-react'
import type { MessageListResult, MessageSummary } from '../../../api/types'
import { useFormat } from '../../../lib/format'
import { Button } from '../../../components/ui/button'

export function MessageRows({
  output,
}: {
  output: { items: MessageSummary[]; total?: number | null } | MessageSummary[] | MessageListResult
}) {
  const { t } = useTranslation()
  const format = useFormat()
  const [showAll, setShowAll] = useState(false)
  const items = Array.isArray(output) ? output : (output.items ?? [])
  if (!items.length) {
    return <p className="px-1 py-2 text-[0.8125rem] text-ink-3">{t('messages.noResults')}</p>
  }
  const visible = showAll ? items : items.slice(0, 8)
  const more = items.length - visible.length

  return (
    <div className="overflow-hidden rounded-[var(--radius-control)] border border-border bg-surface">
      <ul className="divide-y divide-border">
        {visible.map((message) => (
          <li
            key={message.handle}
            className="flex min-h-9 items-center gap-2 px-2 py-1.5 text-[0.8125rem] leading-5"
          >
            <span
              aria-hidden
              className={
                message.is_read
                  ? 'h-1.5 w-1.5 shrink-0 rounded-full bg-transparent'
                  : 'h-1.5 w-1.5 shrink-0 rounded-full bg-accent'
              }
            />
            <span className="sr-only">{message.is_read ? '' : t('messages.unread')}</span>
            <div className="flex min-w-0 flex-1 flex-col sm:flex-row sm:items-center sm:gap-2">
              <span
                className={
                  message.is_read
                    ? 'w-[130px] shrink-0 truncate text-ink-2 [unicode-bidi:plaintext]'
                    : 'w-[130px] shrink-0 truncate font-semibold text-ink [unicode-bidi:plaintext]'
                }
                dir="auto"
              >
                {message.from.name || message.from.email}
              </span>
              <span className="min-w-0 flex-1 truncate text-ink [unicode-bidi:plaintext]" dir="auto">
                {message.subject}
              </span>
            </div>
            <span className="hidden shrink-0 items-center gap-1 sm:flex">
              {message.categories.slice(0, 2).map((category) => (
                <span
                  key={category}
                  className="rounded-full bg-surface-2 px-1.5 text-[0.6875rem] leading-4 text-ink-2"
                >
                  {category}
                </span>
              ))}
              {message.categories.length > 2 ? (
                <span className="text-[0.6875rem] text-ink-3">+{format.integer(message.categories.length - 2)}</span>
              ) : null}
            </span>
            {message.has_attachments ? (
              <Paperclip aria-label={t('messages.hasAttachment')} className="h-3.5 w-3.5 shrink-0 text-ink-3" />
            ) : null}
            {message.flag ? <Flag aria-label={t('messages.flagged')} className="h-3.5 w-3.5 shrink-0 text-warn" /> : null}
            <time
              dateTime={message.received}
              title={format.dateTime(message.received)}
              aria-label={format.dateTime(message.received)}
              className="shrink-0 text-[0.75rem] tabular-nums text-ink-3"
            >
              {format.messageDate(message.received)}
            </time>
          </li>
        ))}
      </ul>
      {more > 0 ? (
        <div className="border-t border-border p-1">
          <Button variant="ghost" size="sm" onClick={() => setShowAll(true)}>
            {t('messages.showMore', { count: format.integer(more) })}
          </Button>
        </div>
      ) : null}
    </div>
  )
}

import { useTranslation } from 'react-i18next'
import type { CalendarEvent, FolderNode, MessageDetail, MessageSummary } from '../../../api/types'
import { useFormat } from '../../../lib/format'
import { MessageRows } from './MessageRows'
import { MessageCard } from './MessageCard'
import { EventCards } from './EventCard'
import { FolderTree } from './FolderTree'
import { KeyValue } from './KeyValue'

function MutationSummary({ output }: { output: { changed?: number; failed?: number; target?: string | null } }) {
  const { t } = useTranslation()
  const format = useFormat()
  return (
    <div className="flex items-center justify-between gap-2 rounded-[var(--radius-control)] border border-border bg-surface px-3 py-2 text-[0.8125rem]">
      <span className="text-ink">
        {t('tool.changed', {
          changed: format.integer(output.changed ?? 0),
          failed: format.integer(output.failed ?? 0),
        })}
      </span>
      {output.target ? <span className="text-ink-3">{output.target}</span> : null}
    </div>
  )
}

/**
 * Rich result renderers. Every other tool falls back to the generic JSON view
 * that ToolCard renders below the row.
 */
export function ToolResult({
  name,
  output,
}: {
  name: string
  output: unknown
}) {
  if (!output || typeof output !== 'object') return null

  if (name === 'list_messages' || name === 'search_messages' || name === 'get_thread') {
    return <MessageRows output={output as { items: MessageSummary[]; total: number | null }} />
  }
  if (name === 'get_message') {
    return <MessageCard output={output as MessageDetail} />
  }
  if (name === 'list_events' || name === 'get_availability') {
    const items = Array.isArray((output as { items?: CalendarEvent[] }).items)
      ? (output as { items: CalendarEvent[] }).items
      : output && 'subject' in (output as object)
        ? [output as CalendarEvent]
        : []
    return <EventCards events={items} />
  }
  if (name === 'get_event' || name === 'create_event' || name === 'update_event') {
    const single = output as CalendarEvent
    return 'start' in single ? <EventCards events={[single]} /> : <KeyValue value={output} />
  }
  if (name === 'list_folders') {
    const items = (output as { items?: FolderNode[] }).items
    return <FolderTree output={items ? { items } : (output as FolderNode[])} />
  }
  if (
    name === 'get_mailbox_info' ||
    name === 'get_inbox_rules' ||
    name === 'get_out_of_office' ||
    name === 'search_contacts' ||
    name === 'resolve_name'
  ) {
    return <KeyValue value={output} />
  }
  if (
    name === 'mark_read' ||
    name === 'set_flag' ||
    name === 'set_categories' ||
    name === 'move_messages' ||
    name === 'create_folder' ||
    name === 'delete_messages' ||
    name === 'delete_event' ||
    name === 'delete_folder'
  ) {
    return <MutationSummary output={output as { changed?: number; failed?: number; target?: string | null }} />
  }
  return null
}

import type { TFunction } from 'i18next'
import type { useFormat } from './format'
import type { CalendarEvent, DraftResult, FolderListResult, MessageDetail, MessageListResult } from '../api/types'

type Formatters = ReturnType<typeof useFormat>

const RUNNING: Record<string, string> = {
  search_messages: 'searching',
  get_thread: 'readingThread',
  get_message: 'readingMessage',
  list_attachments: 'checkingAttachment',
  read_attachment: 'checkingAttachment',
  list_folders: 'listingFolders',
  get_mailbox_info: 'checkingMailbox',
  list_events: 'checkingCalendar',
  get_event: 'checkingCalendar',
  get_availability: 'checkingCalendar',
  create_event: 'creatingEvent',
  update_event: 'creatingEvent',
  mark_read: 'updatingMailbox',
  set_flag: 'updatingMailbox',
  set_categories: 'updatingMailbox',
  move_messages: 'updatingMailbox',
  create_folder: 'updatingMailbox',
  create_draft: 'writingDraft',
  create_reply_draft: 'writingDraft',
  update_draft: 'writingDraft',
  delete_messages: 'movingDeleted',
  delete_event: 'movingDeleted',
  delete_folder: 'movingDeleted',
  search_contacts: 'lookingUp',
  resolve_name: 'lookingUp',
  get_inbox_rules: 'lookingUp',
  get_out_of_office: 'lookingUp',
}

export function runningTitle(name: string, t: TFunction) {
  const key = RUNNING[name] ?? 'default'
  return t(`tool.running.${key}` as never)
}

function asRecord(value: unknown): Record<string, any> {
  return value && typeof value === 'object' ? (value as Record<string, any>) : {}
}

export function toolTitle(name: string, t: TFunction) {
  return String(t(`tool.titles.${name}` as never, { defaultValue: t('tool.fallback', { name }) } as never))
}

export function toolSummary(name: string, input: unknown, t: TFunction, format: Formatters): string {
  const value = asRecord(input)
  const parts: string[] = []
  if (name === 'list_messages' || name === 'search_messages' || name === 'get_thread') {
    if (value.folder) parts.push(String(value.folder))
    if (value.unread_only) parts.push(t('tool.summary.unread'))
    if (value.query) parts.push(t('tool.summary.query', { query: value.query }))
    if (value.date_from) parts.push(format.dateShort(value.date_from))
    if (value.sender) parts.push(String(value.sender))
    if (value.category) parts.push(String(value.category))
    return parts.join(' · ')
  }
  if (name === 'get_message') return value.subject ? String(value.subject) : String(value.handle ?? '')
  if (name === 'list_attachments' || name === 'read_attachment') {
    return String(value.name ?? value.handle ?? value.message_handle ?? '')
  }
  if (name === 'list_events' || name === 'get_availability') {
    if (value.start && value.end) return `${format.dateShort(value.start)} – ${format.dateShort(value.end)}`
    return ''
  }
  if (name === 'get_event' || name === 'create_event' || name === 'update_event') {
    return String(value.subject ?? value.title ?? value.handle ?? '')
  }
  if (name === 'create_folder') return String(value.name ?? value.path ?? '')
  if (name === 'search_contacts' || name === 'resolve_name') return String(value.query ?? value.name ?? '')
  if (name === 'create_draft' || name === 'create_reply_draft' || name === 'update_draft') {
    const to = Array.isArray(value.to)
      ? value.to.map((recipient: any) => recipient?.name ?? recipient?.email ?? '').filter(Boolean).join(', ')
      : String(value.to ?? '')
    if (to) parts.push(t('tool.summary.to', { name: to }))
    if (value.subject) parts.push(String(value.subject))
    if (value.handle) parts.push(String(value.handle))
    return parts.join(' · ')
  }
  if (name === 'mark_read' || name === 'set_flag' || name === 'set_categories' || name === 'move_messages' || name === 'delete_messages') {
    const count = Array.isArray(value.handles) ? value.handles.length : value.handle ? 1 : 0
    if (count) parts.push(t('tool.summary.messages', { count: format.integer(count) }))
    if (value.folder) parts.push(String(value.folder))
    if (value.flag) parts.push(String(value.flag))
    return parts.join(' · ')
  }
  if (name === 'delete_folder' || name === 'delete_event') return String(value.handle ?? value.folder ?? value.subject ?? '')
  return ''
}

export function resultSummary(name: string, output: unknown, t: TFunction, format: Formatters): string {
  if (!output || typeof output !== 'object') return ''
  const value = output as Record<string, any>
  if (Array.isArray(value.items)) {
    const total = typeof value.total === 'number' ? value.total : value.items.length
    if (name === 'list_events' || name === 'get_availability') {
      return t('tool.summary.events', { count: format.integer(total) })
    }
    if (name === 'list_folders') {
      return t('tool.summary.folders', { count: format.integer(total) })
    }
    return t('tool.resultCount', { count: format.integer(total) })
  }
  if (typeof value.changed === 'number') {
    return t('tool.changed', {
      changed: format.integer(value.changed),
      failed: format.integer(value.failed ?? 0),
    })
  }
  if (typeof value.subject === 'string' && typeof value.saved_at === 'string') {
    return (value as DraftResult).subject
  }
  if (typeof value.subject === 'string' && typeof value.received === 'string') {
    return (value as MessageDetail).subject
  }
  if (typeof value.name === 'string') return value.name
  if (typeof value.display_name === 'string') return value.display_name
  if (typeof value.email === 'string') return value.email
  return ''
}

const WRITE_TOOLS = new Set([
  'mark_read',
  'set_flag',
  'set_categories',
  'move_messages',
  'create_folder',
  'create_draft',
  'create_reply_draft',
  'update_draft',
  'create_event',
  'update_event',
])

const DESTRUCTIVE_TOOLS = new Set(['delete_messages', 'delete_event', 'delete_folder'])

export function toolRisk(name: string): 'read' | 'write' | 'destructive' {
  if (DESTRUCTIVE_TOOLS.has(name)) return 'destructive'
  if (WRITE_TOOLS.has(name)) return 'write'
  return 'read'
}

export function isDraftOutput(name: string, output: unknown) {
  if (!output || typeof output !== 'object') return false
  return (
    name === 'create_draft' ||
    name === 'create_reply_draft' ||
    name === 'update_draft' ||
    (typeof (output as DraftResult).saved_at === 'string' && typeof (output as DraftResult).body === 'string')
  )
}

export type { MessageListResult, FolderListResult, CalendarEvent }

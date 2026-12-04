import type { components } from './schema'

type Schemas = components['schemas']

export type AuthMe = Schemas['AuthState']
export type Mailbox = Schemas['MailboxView']
export type MailboxUpdate = Schemas['MailboxUpdate']
export type MailboxTestCode =
  | 'ok'
  | 'not_configured'
  | 'unreachable'
  | 'tls'
  | 'auth_failed'
  | 'throttled'
  | 'unknown'
export type MailboxTestResult = Omit<Schemas['ConnectionReport'], 'code' | 'detail'> & {
  code: MailboxTestCode
  detail: string | null
}
export type Provider = Schemas['ProviderView']
export type ProviderKind = Schemas['ProviderView']['kind']
export type ProviderCreate = Schemas['ProviderCreate']
export type ProviderUpdate = Schemas['ProviderUpdate']
export type ProviderTestCode =
  | 'ok'
  | 'unreachable'
  | 'auth_failed'
  | 'model_not_found'
  | 'model_no_tools'
  | 'rate_limited'
  | 'unknown'
export type ProviderTestResult = Omit<Schemas['ProviderReport'], 'code' | 'detail' | 'latency_ms'> & {
  code: ProviderTestCode | string
  detail: string | null
  latency_ms: number | null
}
export type ModelInfo = Schemas['ModelInfo']
export type CodexStart = Schemas['OAuthStart']
export type Settings = Schemas['Settings']
export type ApprovalMode = Settings['approval_mode']
export type ToolInfo = Schemas['ToolInfo']
export type Conversation = Schemas['ConversationView']
export type ConversationDetail = Schemas['ConversationDetail']
export type Health = Schemas['Health']
export type ToolRisk = ToolInfo['risk']

export interface ApiErrorBody {
  error: { code: string; message: string }
}

/* Tool result shapes. They mirror docs/contracts/tools.json (plan 03). */
export interface MailAddress {
  name: string | null
  email: string
}

export interface MessageSummary {
  handle: string
  subject: string
  from: MailAddress
  received: string
  is_read: boolean
  flag: string | null
  categories: string[]
  has_attachments: boolean
  importance: 'low' | 'normal' | 'high'
  preview?: string | null
  folder?: string | null
}

export interface AttachmentInfo {
  handle: string
  name: string
  content_type: string
  size: number
}

export interface MessageDetail extends MessageSummary {
  to: MailAddress[]
  cc: MailAddress[]
  body: string
  attachments: AttachmentInfo[]
  truncated?: boolean
}

export interface MessageListResult {
  items: MessageSummary[]
  total: number | null
  next_offset: number | null
  hint?: string | null
}

export interface FolderNode {
  handle: string
  name: string
  path: string
  unread: number
  total: number
  children?: FolderNode[]
}

export interface FolderListResult {
  items: FolderNode[]
  total?: number | null
  next_offset?: number | null
  hint?: string | null
}

export interface CalendarEvent {
  handle: string
  subject: string
  start: string
  end: string
  is_all_day: boolean
  location: string | null
  preview?: string | null
  categories?: string[]
}

export interface EventListResult {
  items: CalendarEvent[]
  total?: number | null
  next_offset?: number | null
  hint?: string | null
}

export interface DraftRecipient {
  name: string | null
  email: string
}

export interface DraftResult {
  handle: string
  kind: 'new' | 'reply' | 'reply_all' | 'forward' | 'update'
  to: DraftRecipient[]
  cc: DraftRecipient[]
  subject: string
  body: string
  saved_at: string
  folder?: string
  attachments?: AttachmentInfo[]
}

export interface MutationResult {
  changed: number
  failed: number
  target?: string | null
}

export interface MailboxInfoResult {
  email: string
  display_name: string | null
  timezone: string
  folders: number
  unread?: number
  [key: string]: unknown
}

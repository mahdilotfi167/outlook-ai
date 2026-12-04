import type {
  Conversation,
  ConversationDetail,
  Mailbox,
  Provider,
  Settings,
  ToolInfo,
} from '../api/types'
import { mailboxServer, seededConversations, seededModels, seededProvider } from './fixtures'

const TOOL_NAMES: Array<{ name: string; risk: ToolInfo['risk']; title: string }> = [
  { name: 'get_mailbox_info', risk: 'read', title: 'Mailbox information' },
  { name: 'list_folders', risk: 'read', title: 'Folder list' },
  { name: 'list_messages', risk: 'read', title: 'List messages' },
  { name: 'search_messages', risk: 'read', title: 'Search mail' },
  { name: 'get_message', risk: 'read', title: 'Read message' },
  { name: 'get_thread', risk: 'read', title: 'Read thread' },
  { name: 'list_attachments', risk: 'read', title: 'List attachments' },
  { name: 'read_attachment', risk: 'read', title: 'Read attachment' },
  { name: 'list_events', risk: 'read', title: 'List calendar events' },
  { name: 'get_event', risk: 'read', title: 'Read event' },
  { name: 'get_availability', risk: 'read', title: 'Check availability' },
  { name: 'search_contacts', risk: 'read', title: 'Search contacts' },
  { name: 'resolve_name', risk: 'read', title: 'Resolve a name' },
  { name: 'get_inbox_rules', risk: 'read', title: 'List inbox rules' },
  { name: 'get_out_of_office', risk: 'read', title: 'Read automatic replies' },
  { name: 'mark_read', risk: 'write', title: 'Mark as read' },
  { name: 'set_flag', risk: 'write', title: 'Set flag' },
  { name: 'set_categories', risk: 'write', title: 'Set categories' },
  { name: 'move_messages', risk: 'write', title: 'Move messages' },
  { name: 'create_folder', risk: 'write', title: 'Create folder' },
  { name: 'create_draft', risk: 'write', title: 'Create draft' },
  { name: 'create_reply_draft', risk: 'write', title: 'Create reply draft' },
  { name: 'update_draft', risk: 'write', title: 'Update draft' },
  { name: 'create_event', risk: 'write', title: 'Create event' },
  { name: 'update_event', risk: 'write', title: 'Update event' },
  { name: 'delete_messages', risk: 'destructive', title: 'Delete messages' },
  { name: 'delete_event', risk: 'destructive', title: 'Delete event' },
  { name: 'delete_folder', risk: 'destructive', title: 'Delete folder' },
]

const DESCRIPTIONS: Record<string, string> = {
  list_messages: 'List messages in a folder, newest first.',
  search_messages: 'Search the mailbox for text.',
  get_message: 'Read one message as clean text.',
  create_reply_draft: 'Save a reply as a draft in Drafts. Never sends.',
  delete_messages: 'Move messages to Deleted Items. Soft delete only.',
}

function buildTools(): ToolInfo[] {
  return TOOL_NAMES.map((tool) => ({
    name: tool.name,
    title: tool.title,
    description: DESCRIPTIONS[tool.name] ?? `${tool.title} in the connected mailbox.`,
    risk: tool.risk,
    enabled: true,
  }))
}

function seedMailbox(): Mailbox {
  return {
    configured: true,
    server: mailboxServer,
    email: 'you@bluteam.ir',
    username: 'you@bluteam.ir',
    auth: 'ntlm',
    timezone: 'Asia/Tehran',
    verify_tls: true,
    has_password: true,
    status: 'connected',
    status_detail: null,
  }
}

function seedSettings(): Settings {
  return {
    default_provider_id: seededProvider.id,
    default_model: 'work-model',
    approval_mode: 'destructive_only',
    user_instructions: 'Reply in the language I write in. Keep answers short and concrete.',
    timezone: 'Asia/Tehran',
  }
}

export class MockStore {
  setupRequired = false
  authenticated = true
  password = 'password123'
  failedLogins = 0
  mailbox: Mailbox = seedMailbox()
  providers: Provider[] = [{ ...seededProvider }]
  settings: Settings = seedSettings()
  tools: ToolInfo[] = buildTools()
  conversations = new Map<string, ConversationDetail>()
  codexSessions = new Map<string, { createdAt: number; authUrl: string }>()
  health = { status: 'ok' as const, version: '0.1.0-mock', features: { codex: true, mcp: true } }
  lastMailboxAuthFailed = false

  constructor() {
    let mode: 'fresh' | 'ready' = 'ready'
    try {
      mode = sessionStorage.getItem('__mock_mode') === 'fresh' ? 'fresh' : 'ready'
    } catch {
      /* ignore */
    }
    this.reset(mode)
  }

  reset(mode: 'fresh' | 'ready') {
    try {
      sessionStorage.setItem('__mock_mode', mode)
    } catch {
      /* ignore */
    }
    this.failedLogins = 0
    this.lastMailboxAuthFailed = false
    this.codexSessions.clear()
    this.tools = buildTools()
    this.conversations.clear()

    if (mode === 'fresh') {
      this.setupRequired = true
      this.authenticated = false
      this.password = 'password123'
      this.mailbox = {
        configured: false,
        server: 'email.bluteam.ir',
        email: '',
        username: '',
        auth: 'ntlm',
        timezone: 'Asia/Tehran',
        verify_tls: true,
        has_password: false,
        status: 'unknown',
        status_detail: null,
      }
      this.providers = []
      this.settings = {
        default_provider_id: null,
        default_model: null,
        approval_mode: 'destructive_only',
        user_instructions: '',
        timezone: 'Asia/Tehran',
      }
      for (const conversation of seededConversations) {
        this.conversations.set(conversation.id, {
          ...conversation,
          title: conversation.title,
          messages: conversation.messages as never[],
        })
      }
      return
    }

    this.setupRequired = false
    this.authenticated = true
    this.password = 'password123'
    this.mailbox = seedMailbox()
    this.providers = [{ ...seededProvider }]
    this.settings = seedSettings()
    for (const conversation of seededConversations) {
      this.conversations.set(conversation.id, {
        ...conversation,
        messages: conversation.messages as never[],
      })
    }
  }

  listConversations(): Conversation[] {
    return [...this.conversations.values()]
      .map(({ messages: _messages, ...conversation }) => conversation)
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
  }

  createConversation(body: { provider_id?: string | null; model?: string | null } = {}): Conversation {
    const provider =
      this.providers.find((p) => p.id === body.provider_id) ??
      this.providers.find((p) => p.id === this.settings.default_provider_id) ??
      this.providers[0]
    const id = `c_${Math.random().toString(36).slice(2, 10)}`
    const conversation: ConversationDetail = {
      id,
      title: '',
      provider_id: provider?.id ?? null,
      model: body.model ?? provider?.default_model ?? null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      messages: [],
    }
    this.conversations.set(id, conversation)
    return conversation
  }

  touchConversation(id: string) {
    const conversation = this.conversations.get(id)
    if (conversation) conversation.updated_at = new Date().toISOString()
  }

  modelsFor(provider: Provider | undefined) {
    if (!provider) return []
    if (provider.id === seededProvider.id) return seededModels
    if (provider.kind === 'openrouter') {
      return [
        { id: 'openai/gpt-5.1', label: 'GPT-5.1', context_window: 400_000 },
        { id: 'anthropic/claude-sonnet-4.5', label: 'Claude Sonnet 4.5', context_window: 200_000 },
        { id: 'google/gemini-3-pro', label: 'Gemini 3 Pro', context_window: 1_000_000 },
        { id: 'meta/llama-4-70b', label: 'Llama 4 70B', context_window: 128_000 },
      ]
    }
    if (provider.kind === 'codex_subscription') {
      return [
        { id: 'codex-mini', label: 'Codex mini (ChatGPT plan)', context_window: 200_000 },
        { id: 'codex', label: 'Codex (ChatGPT plan)', context_window: 200_000 },
      ]
    }
    return seededModels
  }

  addProvider(input: {
    name: string
    kind: Provider['kind']
    base_url?: string | null
    default_model?: string | null
    account_label?: string | null
  }): Provider {
    const provider: Provider = {
      id: `p_${Math.random().toString(36).slice(2, 10)}`,
      name: input.name,
      kind: input.kind,
      base_url:
        input.base_url ?? (input.kind === 'openrouter' ? 'https://openrouter.ai/api/v1' : null),
      status: 'ready',
      status_detail: null,
      account_label: input.account_label ?? null,
      default_model: input.default_model ?? null,
      has_secret: input.kind !== 'codex_subscription',
      created_at: new Date().toISOString(),
    }
    this.providers.push(provider)
    if (!this.settings.default_provider_id) {
      this.settings.default_provider_id = provider.id
      this.settings.default_model = provider.default_model
    }
    return provider
  }
}

export const store = new MockStore()

export { TOOL_NAMES }

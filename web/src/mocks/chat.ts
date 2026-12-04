import type { DraftResult, EventListResult, MessageDetail, MessageListResult } from '../api/types'
import { events, messageDetails, messages, seededProvider } from './fixtures'
import { store } from './store'

interface TextPart {
  type: 'text'
  text: string
}
interface ToolPart {
  type: string
  toolCallId?: string
  state?: string
  approval?: { id: string; approved?: boolean }
  output?: unknown
}
interface UIMessageLike {
  id?: string
  role?: string
  parts?: Array<TextPart | ToolPart>
}
interface ChatBody {
  id?: string
  messages?: UIMessageLike[]
  provider_id?: string | null
  model?: string | null
}

type Chunk = Record<string, unknown>

const encoder = new TextEncoder()

export function sseStream(chunks: Chunk[], options: { failAfter?: number } = {}) {
  return new ReadableStream<Uint8Array>({
    async start(controller) {
      let index = 0
      for (const chunk of chunks) {
        if (options.failAfter !== undefined && index === options.failAfter) {
          controller.error(new Error('network_error'))
          return
        }
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(chunk)}\n\n`))
        index += 1
        await sleep(chunkDelay(chunk))
      }
      controller.enqueue(encoder.encode('data: [DONE]\n\n'))
      controller.close()
    },
  })
}

function chunkDelay(chunk: Chunk) {
  if (chunk.type === 'text-delta') return 18
  if (chunk.type === 'start' || chunk.type === 'start-step') return 40
  if (chunk.type === 'tool-input-start') return 90
  if (chunk.type === 'tool-output-available') return 180
  if (chunk.type === 'tool-approval-request') return 40
  return 10
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function textChunks(text: string, id: string): Chunk[] {
  const chunks: Chunk[] = [{ type: 'text-start', id }]
  const words = text.match(/\S+\s*/g) ?? [text]
  for (const word of words) chunks.push({ type: 'text-delta', id, delta: word })
  chunks.push({ type: 'text-end', id })
  return chunks
}

function toolStart(callId: string, name: string, input: unknown): Chunk[] {
  return [
    { type: 'tool-input-start', toolCallId: callId, toolName: name },
    {
      type: 'tool-input-delta',
      toolCallId: callId,
      inputTextDelta: JSON.stringify(input),
    },
    { type: 'tool-input-available', toolCallId: callId, toolName: name, input },
  ]
}

function toolOutput(callId: string, output: unknown, name: string): Chunk[] {
  return [
    { type: 'tool-output-available', toolCallId: callId, toolName: name, output },
  ]
}

function errorChunk(code: string): Chunk[] {
  return [{ type: 'error', errorText: code }]
}

function startChunks(body: ChatBody) {
  const messageId = `msg_${Math.random().toString(36).slice(2, 10)}`
  const provider = store.providers.find((p) => p.id === body.provider_id) ?? store.providers[0]
  return {
    messageId,
    chunks: [
      { type: 'start', messageId },
      { type: 'start-step' },
    ] as Chunk[],
    metadata: {
      createdAt: new Date().toISOString(),
      model: body.model ?? provider?.default_model ?? 'work-model',
      provider: provider?.name ?? seededProvider.name,
    },
  }
}

function finishChunks(metadata: Record<string, unknown>): Chunk[] {
  return [{ type: 'finish-step' }, { type: 'finish', messageMetadata: metadata }]
}

export function detectScenario(text: string): number {
  const explicit = text.match(/\/s(\d{1,2})\b/i)
  if (explicit) return Number(explicit[1])
  if (/delete|remove|حذف|پاک/i.test(text)) return 4
  if (/draft|reply|پیش‌نویس|پاسخ/i.test(text)) return 3
  if (/calendar|event|تقویم|فردا|tomorrow/i.test(text)) return 11
  if (/search|find|invoice|فاکتور|پیدا/i.test(text)) return 3
  return 1
}

function lastUserText(messagesList: UIMessageLike[]): string {
  for (let i = messagesList.length - 1; i >= 0; i -= 1) {
    const message = messagesList[i]!
    if (message.role !== 'user') continue
    const text = (message.parts ?? [])
      .filter((part): part is TextPart => part.type === 'text')
      .map((part) => part.text)
      .join(' ')
    if (text) return text
  }
  return ''
}

function pendingApproval(messagesList: UIMessageLike[]) {
  for (let i = messagesList.length - 1; i >= 0; i -= 1) {
    const message = messagesList[i]!
    if (message.role !== 'assistant') continue
    for (const part of message.parts ?? []) {
      const tool = part as ToolPart
      if (part.type.startsWith('tool-') && tool.state === 'approval-responded') {
        if (tool.approval && typeof tool.approval.approved === 'boolean') {
          return {
            part: tool,
            approved: tool.approval.approved,
            id: tool.approval.id,
            messageId: message.id,
          }
        }
      }
    }
  }
  return null
}

function draftResult(): DraftResult {
  const message = messageDetails[0]!
  return {
    handle: 'd_draft001',
    kind: 'reply',
    to: [message.from],
    cc: [{ name: 'Sara Karimi', email: 'sara.karimi@bluteam.ir' }],
    subject: 'Re: Q3 invoice reminder — INV-2026-0412',
    body: 'Hello Ali,\n\nThanks for the reminder. I confirm the amount of 148,500,000 IRR and cost centre BLU-220. Please release the payment this week.\n\nBest regards',
    saved_at: new Date().toISOString(),
    folder: 'Drafts',
  }
}

function messageList(items = messages.slice(0, 3), total = items.length): MessageListResult {
  return { items, total, next_offset: null, hint: null }
}

function continuationChunks(
  body: ChatBody,
  approval: NonNullable<ReturnType<typeof pendingApproval>>,
): Chunk[] {
  const { chunks, metadata } = startChunks(body)
  if (approval.messageId) chunks[0] = { type: 'start', messageId: approval.messageId }
  const callId = approval.part.toolCallId ?? 'call_delete'
  const name = approval.part.type.replace(/^tool-/, '')
  if (approval.approved) {
    chunks.push(
      ...toolOutput(
        callId,
        { changed: 3, failed: 0, target: 'Deleted Items' },
        name,
      ),
      ...textChunks(
        'Moved 3 messages to Deleted Items. You can restore them from there if you change your mind.',
        `text_${Math.random().toString(36).slice(2, 8)}`,
      ),
    )
  } else {
    chunks.push(
      { type: 'tool-output-denied', toolCallId: callId },
      ...textChunks('Understood — I left the messages in your inbox and changed nothing.', 'text_denied'),
    )
  }
  chunks.push(...finishChunks(metadata))
  return chunks
}

export function chatStream(body: ChatBody): { stream: ReadableStream<Uint8Array>; failAfter?: number } {
  const messagesList = body.messages ?? []
  const approval = pendingApproval(messagesList)
  if (approval) return { stream: sseStream(continuationChunks(body, approval)) }

  const text = lastUserText(messagesList)
  const scenario = detectScenario(text)
  const { chunks, metadata } = startChunks(body)
  let failAfter: number | undefined

  switch (scenario) {
    case 2: {
      chunks.push(
        ...textChunks(
          'ایمیل‌های این هفته را بررسی کردم. سه پیام مهم وجود دارد:\n\n۱. **فاکتور سه‌ماههٔ سوم** از واحد مالی — مبلغ ۱۴۸٬۵۰۰٬۰۰۰ ریال، سررسید پنجشنبه.\n۲. پیام Sara Karimi دربارهٔ پیش‌نویس قرارداد (contract-draft-v3.pdf).\n۳. یادآوری جلسهٔ بودجه در تاریخ ۱۲ آذر ساعت ۱۰:۰۰.\n\nلطفاً تأیید کنید که مبلغ 148,500,000 IRR درست است یا خیر.',
          'text_fa',
        ),
      )
      break
    }
    case 3: {
      const found = messages.slice(0, 3)
      const detail: MessageDetail = messageDetails[0]!
      chunks.push(
        ...textChunks("I'll search your inbox for the invoice reminder.", 'text_search'),
        ...toolStart('call_search_invoice', 'search_messages', {
          query: 'Q3 invoice',
          folder: 'inbox',
          unread_only: false,
        }),
        ...toolOutput('call_search_invoice', messageList(found), 'search_messages'),
        ...toolStart('call_read_invoice', 'get_message', { handle: found[0]!.handle }),
        ...toolOutput('call_read_invoice', detail, 'get_message'),
        ...textChunks(
          "Here's the message from Finance. I drafted a short reply confirming the amount and cost centre. Nothing has been sent.",
          'text_before_draft',
        ),
        ...toolStart('call_draft_invoice', 'create_reply_draft', {
          handle: found[0]!.handle,
          body: 'Confirm amount and cost centre BLU-220.',
        }),
        ...toolOutput('call_draft_invoice', draftResult(), 'create_reply_draft'),
        ...textChunks(
          'The draft is saved in your Drafts folder. Open Outlook to review it and send it yourself.',
          'text_after_draft',
        ),
      )
      break
    }
    case 4:
    case 5: {
      const found = messages.slice(0, 3)
      chunks.push(
        ...textChunks("I'll move the three oldest Jira notifications to Deleted Items.", 'text_delete'),
        ...toolStart('call_search_delete', 'search_messages', {
          query: 'jira',
          folder: 'inbox',
        }),
        ...toolOutput('call_search_delete', messageList(found), 'search_messages'),
        ...toolStart('call_delete_messages', 'delete_messages', {
          handles: found.map((message) => message.handle),
        }),
        {
          type: 'tool-approval-request',
          toolCallId: 'call_delete_messages',
          approvalId: 'approval_delete_1',
          reason: 'Deleting messages needs your approval.',
        },
      )
      break
    }
    case 6: {
      chunks.push(
        ...textChunks('Searching for the attachment.', 'text_err_1'),
        ...toolStart('call_fail_search', 'search_messages', { query: 'contract attachment' }),
        {
          type: 'tool-output-error',
          toolCallId: 'call_fail_search',
          errorText: 'The mailbox timed out while searching.',
        },
        ...textChunks(
          'That search timed out. Trying a smaller search within the last seven days.',
          'text_err_2',
        ),
        ...toolStart('call_retry_search', 'search_messages', {
          query: 'contract',
          date_from: new Date(Date.now() - 7 * 86_400_000).toISOString(),
        }),
        ...toolOutput(
          'call_retry_search',
          messageList(messages.slice(6, 8), 2),
          'search_messages',
        ),
        ...textChunks(
          'Found it. The attachment is on the message from Maryam Ahmadi about the server contract.',
          'text_err_3',
        ),
      )
      break
    }
    case 7: {
      chunks.push(
        ...textChunks(
          'I started looking through your inbox. The first messages I see are about the budget review and the server contract, and there is also a build notification from this morning.',
          'text_cut',
        ),
      )
      failAfter = chunks.length
      break
    }
    case 8: {
      chunks.push(...errorChunk('auth_failed'))
      break
    }
    case 9: {
      chunks.push(...textChunks('Checking the folders you use most.', 'text_12_start'))
      const folderNames = ['Inbox', 'Drafts', 'Sent Items', 'Deleted Items', 'Junk Email', 'Archive', 'Inbox/jira', 'Inbox/ci', 'Inbox/jenkins', 'Calendar', 'Contacts', 'Notes']
      for (let i = 0; i < 12; i += 1) {
        const callId = `call_folder_${i}`
        chunks.push(
          ...toolStart(callId, 'list_messages', { folder: folderNames[i], limit: 5 }),
          ...toolOutput(callId, messageList(messages.slice(i, i + 2), 2), 'list_messages'),
        )
      }
      chunks.push(...textChunks('I checked 12 folders. The busiest one is your Inbox.', 'text_12_end'))
      break
    }
    case 10: {
      chunks.push(
        ...textChunks('Here is the full inbox list for the last two months.', 'text_long'),
        ...toolStart('call_long_list', 'list_messages', { folder: 'inbox', limit: 50 }),
        ...toolOutput(
          'call_long_list',
          {
            items: Array.from({ length: 50 }, (_, index) => messages[index % messages.length]!),
            total: 50,
            next_offset: 50,
            hint: 'More messages are available; page with offset.',
          },
          'list_messages',
        ),
        ...textChunks('The list is capped at 50 messages, so I can page further if you need.', 'text_long_end'),
      )
      break
    }
    case 11: {
      const eventResult: EventListResult = { items: events, total: events.length, next_offset: null, hint: null }
      chunks.push(
        ...textChunks('Here is your calendar for the next two weeks.', 'text_cal'),
        ...toolStart('call_events', 'list_events', {
          start: new Date().toISOString(),
          end: new Date(Date.now() + 14 * 86_400_000).toISOString(),
        }),
        ...toolOutput('call_events', eventResult, 'list_events'),
        ...textChunks(
          'Thursday is the busiest day: the budget review in the morning and the release window in the afternoon.',
          'text_cal_end',
        ),
      )
      break
    }
    case 12: {
      chunks.push(...errorChunk('model_no_tools'))
      break
    }
    default: {
      chunks.push(
        ...textChunks(
          "Here's what I found in your mailbox:\n\n- **3 unread messages** from Finance and Contracts\n- The Q3 invoice reminder is the most urgent\n- One contract draft is waiting for your review\n\nThe invoice is due **Thursday**. Would you like me to draft a confirmation?",
          'text_default',
        ),
      )
      break
    }
  }

  chunks.push(...finishChunks(metadata))
  store.touchConversation(body.id ?? '')
  return { stream: sseStream(chunks, { failAfter }), failAfter }
}

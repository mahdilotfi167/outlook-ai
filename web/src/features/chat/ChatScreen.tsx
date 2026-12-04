import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useQueryClient } from '@tanstack/react-query'
import { DefaultChatTransport, lastAssistantMessageIsCompleteWithApprovalResponses, type UIMessage } from 'ai'
import { useChat } from '@ai-sdk/react'
import { ArrowDown } from 'lucide-react'
import {
  queryKeys,
  useCreateConversation,
  useMailbox,
  useProviders,
  useSettings,
  useUpdateConversation,
} from '../../api/hooks'
import type { ConversationDetail } from '../../api/types'
import { useOnlineStatus, useStickToBottom } from '../../lib/hooks'
import { runningTitle } from '../../lib/summarize-tool'
import { cn } from '../../lib/utils'
import { Banner } from '../../components/ui/banner'
import { Button } from '../../components/ui/button'
import { ChatHeader } from './ChatHeader'
import { Composer } from './Composer'
import { Message, StoppedBadge, type UIMessageLike } from './Message'
import { ErrorBlock } from './parts/ErrorBlock'
import { toast } from 'sonner'

function titleFromMessage(text: string) {
  const cleaned = text.replace(/^\/s\d{1,2}\s*/i, '').trim() || text.trim()
  return cleaned.slice(0, 60)
}

export function ChatScreen({
  conversation,
  initialPending,
}: {
  conversation?: ConversationDetail
  initialPending?: string
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  const queryClient = useQueryClient()
  const settings = useSettings()
  const providers = useProviders()
  const mailbox = useMailbox()
  const createConversation = useCreateConversation()
  const updateConversation = useUpdateConversation()
  const online = useOnlineStatus()

  const [providerId, setProviderId] = useState(conversation?.provider_id ?? '')
  const [model, setModel] = useState(conversation?.model ?? '')
  const [draft, setDraft] = useState(() => {
    try {
      return sessionStorage.getItem(`ui.draft.${conversation?.id ?? 'new'}`) ?? ''
    } catch {
      return ''
    }
  })
  const [stopped, setStopped] = useState(false)
  const [focusKey, setFocusKey] = useState(0)
  const [announcement, setAnnouncement] = useState('')
  const [visibleStart, setVisibleStart] = useState(0)
  const pendingSent = useRef(false)
  const modelPickerRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (providerId && model) return
    const fallback =
      providers.data?.find((provider) => provider.id === providerId) ??
      providers.data?.find((provider) => provider.id === settings.data?.default_provider_id) ??
      providers.data?.find((provider) => provider.status === 'ready') ??
      providers.data?.[0]
    if (!providerId && fallback) setProviderId(fallback.id)
    if (!model) setModel(fallback?.default_model ?? settings.data?.default_model ?? '')
  }, [providerId, model, providers.data, settings.data])

  const providerRef = useRef(providerId)
  providerRef.current = providerId
  const modelRef = useRef(model)
  modelRef.current = model
  const conversationRef = useRef(conversation?.id)
  conversationRef.current = conversation?.id

  const transport = useMemo(
    () =>
      new DefaultChatTransport<UIMessage>({
        api: '/api/chat',
        credentials: 'include',
        prepareSendMessagesRequest: ({ id, messages }) => ({
          body: {
            id: conversationRef.current ?? id,
            messages,
            provider_id: providerRef.current || undefined,
            providerId: providerRef.current || undefined,
            model: modelRef.current || undefined,
          },
        }),
      }),
    [],
  )

  const chat = useChat<UIMessage>({
    id: conversation?.id ?? 'new',
    messages: (conversation?.messages ?? []) as unknown as UIMessage[],
    transport,
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses,
    experimental_throttle: 40,
    onFinish: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.conversations })
    },
  })

  const messages = chat.messages as unknown as UIMessageLike[]
  const status = chat.status
  const streaming = status === 'streaming' || status === 'submitted'
  const lastAssistantId = [...messages].reverse().find((message) => message.role === 'assistant')?.id

  useEffect(() => {
    try {
      const key = `ui.draft.${conversation?.id ?? 'new'}`
      if (draft) sessionStorage.setItem(key, draft)
      else sessionStorage.removeItem(key)
    } catch {
      /* ignore */
    }
  }, [draft, conversation?.id])

  // A message handed over from the empty state after creating the conversation.
  useEffect(() => {
    if (!conversation || !initialPending || pendingSent.current) return
    pendingSent.current = true
    setStopped(false)
    chat.sendMessage({ text: initialPending })
    if (!conversation.title) {
      updateConversation.mutate({ id: conversation.id, body: { title: titleFromMessage(initialPending) } })
    }
    navigate(location.pathname, { replace: true, state: null })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversation?.id])

  const previousStatus = useRef(status)
  useEffect(() => {
    if (previousStatus.current !== status) {
      if (status === 'streaming') setAnnouncement(t('chat.responding'))
      if (previousStatus.current === 'streaming' && status === 'ready') setAnnouncement(t('chat.responseComplete'))
      if (status === 'error') setAnnouncement(t('errors.generic'))
      previousStatus.current = status
    }
  }, [status, t])

  const pendingApprovals = useMemo(() => {
    const last = [...messages].reverse().find((message) => message.role === 'assistant')
    return (last?.parts ?? []).filter(
      (part) => part.type.startsWith('tool-') && (part as { state?: string }).state === 'approval-requested',
    )
  }, [messages])

  useEffect(() => {
    if (pendingApprovals.length) setAnnouncement(t('chat.approvalAnnouncement'))
  }, [pendingApprovals.length, t])

  const previousPending = useRef(pendingApprovals.length)
  useEffect(() => {
    if (previousPending.current > 0 && pendingApprovals.length === 0) {
      setFocusKey((value) => value + 1)
    }
    previousPending.current = pendingApprovals.length
  }, [pendingApprovals.length])

  // Keep very long conversations responsive: render the newest 200 items and
  // let the user page older ones in, instead of mounting thousands of blocks.
  const windowed = messages.length > 200
  const start = windowed ? Math.max(visibleStart, messages.length - 200) : 0
  const visibleMessages = start > 0 ? messages.slice(start) : messages

  const stick = useStickToBottom([messages, status])

  const readyProvider = providers.data?.find((provider) => provider.status === 'ready')
  const hasProvider = Boolean(readyProvider)
  const mailboxOk = mailbox.data?.configured ?? false
  const mailboxError = mailbox.data?.status === 'error'
  const approvalPending = pendingApprovals.length > 0

  const disabledReason = !online
    ? t('chat.offlinePlaceholder')
    : approvalPending
      ? t('chat.waitingApprovalPlaceholder')
      : !hasProvider
        ? t('chat.noProviderPlaceholder')
        : !mailboxOk
          ? t('chat.noMailboxPlaceholder')
          : mailboxError
            ? t('chat.mailboxErrorPlaceholder')
            : undefined

  const composerDisabled = Boolean(disabledReason)

  const send = async () => {
    const text = draft.trim()
    if (!text || streaming || composerDisabled) return
    if (!conversation) {
      try {
        const created = await createConversation.mutateAsync({
          provider_id: providerId || null,
          model: model || null,
        })
        setDraft('')
        navigate(`/c/${created.id}`, { replace: true, state: { pendingMessage: text } })
      } catch (error) {
        toast.error(error instanceof Error ? error.message : t('common.errorGeneric'))
      }
      return
    }
    setStopped(false)
    setDraft('')
    setFocusKey((value) => value + 1)
    chat.sendMessage({ text })
    if (!conversation.title) {
      updateConversation.mutate({ id: conversation.id, body: { title: titleFromMessage(text) } })
    }
  }

  const stop = () => {
    setStopped(true)
    void chat.stop()
  }

  const respond = (id: string, approved: boolean) => {
    chat.addToolApprovalResponse({ id, approved })
    setFocusKey((value) => value + 1)
  }

  useEffect(() => {
    if (!streaming) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      const target = event.target as HTMLElement | null
      if (target?.closest('[role="dialog"], [role="menu"], [role="listbox"]')) return
      event.preventDefault()
      stop()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [streaming])

  const reviewApproval = () => {
    const card = document.querySelector<HTMLElement>('[data-approval-id]')
    card?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    const title = card?.querySelector<HTMLElement>('[data-approval-title]')
    title?.focus()
  }

  const chooseModel = () => {
    modelPickerRef.current?.focus()
    modelPickerRef.current?.click()
  }

  const lastPart = messages[messages.length - 1]?.parts?.at(-1) as
    | { type?: string; state?: string }
    | undefined
  const runningToolName =
    lastPart?.type?.startsWith('tool-') &&
    (lastPart.state === 'input-streaming' || lastPart.state === 'input-available' || lastPart.state === 'approval-responded')
      ? lastPart.type.replace(/^tool-/, '')
      : null
  const activity = runningToolName ? runningTitle(runningToolName, t) : t('chat.thinking')

  const chips = t('chat.chips', { returnObjects: true }) as unknown as string[]
  const modelProvider = providers.data?.find((provider) => provider.id === providerId)

  return (
    <div className="flex h-full min-h-0 flex-col">
      <ChatHeader
        conversation={conversation}
        providerId={providerId}
        model={model}
        modelPickerRef={modelPickerRef}
        onModelChange={(nextProvider, nextModel) => {
          setProviderId(nextProvider)
          setModel(nextModel)
          if (conversation) {
            updateConversation.mutate({
              id: conversation.id,
              body: { provider_id: nextProvider, model: nextModel },
            })
          }
        }}
      />

      <div className="relative flex min-h-0 flex-1 flex-col">
        <div
          ref={stick.containerRef}
          role="log"
          aria-live={streaming ? 'off' : 'polite'}
          aria-label={t('page.chatTitle')}
          className="min-h-0 flex-1 overflow-y-auto"
        >
          {messages.length === 0 ? (
            <div className="mx-auto flex min-h-full w-full max-w-[46rem] flex-col justify-center px-4 py-8">
              <h2 className="t-h1 text-ink">{t('chat.emptyTitle')}</h2>
              <p className="mt-2 max-w-[42rem] text-[0.9375rem] leading-6 text-ink-2">{t('chat.emptySubtitle')}</p>
              {!composerDisabled ? (
                <div className="mt-6 grid max-w-[36rem] grid-cols-1 gap-2 sm:grid-cols-2">
                  {chips.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => {
                        setDraft(chip)
                        setFocusKey((value) => value + 1)
                      }}
                      className="rounded-[var(--radius-card)] border border-border bg-surface px-3 py-2.5 text-start text-[0.8125rem] leading-5 text-ink-2 transition-colors hover:border-border-strong hover:text-ink"
                      dir="auto"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ) : (
            <div className="mx-auto w-full max-w-[46rem] space-y-5 px-4 py-4">
              {start > 0 ? (
                <div className="flex justify-center">
                  <Button variant="ghost" size="sm" onClick={() => setVisibleStart(Math.max(0, start - 80))}>
                    {t('chat.loadEarlier')}
                  </Button>
                </div>
              ) : null}
              {visibleMessages.map((message) => (
                <Message
                  key={message.id}
                  message={message}
                  messages={messages}
                  streaming={streaming && message.id === lastAssistantId}
                  isLastAssistant={message.id === lastAssistantId}
                  onRegenerate={() => chat.regenerate()}
                  onRespond={respond}
                />
              ))}

              {stopped ? <StoppedBadge /> : null}

              {chat.error && status === 'error' ? (
                <ErrorBlock
                  error={chat.error}
                  providerName={modelProvider?.name}
                  modelName={model}
                  onRetry={() => {
                    setStopped(false)
                    chat.regenerate()
                  }}
                  onChooseModel={chooseModel}
                />
              ) : null}

              {streaming ? (
                <div className="flex items-center gap-2 ps-8 text-[0.8125rem] text-ink-2" aria-hidden>
                  <span className={cn('h-1.5 w-1.5 rounded-full bg-accent', !streaming && 'opacity-50')} />
                  {activity}
                </div>
              ) : null}
            </div>
          )}
        </div>

        {!stick.following && messages.length > 0 ? (
          <div className="pointer-events-none absolute inset-x-0 bottom-2 flex justify-center">
            <button
              type="button"
              onClick={stick.scrollToBottom}
              className="pointer-events-auto inline-flex h-8 items-center gap-1.5 rounded-full border border-border bg-surface px-3 text-[0.75rem] text-ink-2 shadow-[var(--shadow-popover)] hover:text-ink"
            >
              {stick.hasNew ? <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-accent" /> : null}
              <ArrowDown aria-hidden className="h-3.5 w-3.5" />
              {t('chat.jumpLatest')}
            </button>
          </div>
        ) : null}
      </div>

      <div className="shrink-0 bg-ground px-3 pb-2 pt-1.5 sm:px-4">
        <div className="mx-auto w-full max-w-[46rem] space-y-2">
          {approvalPending ? (
            <Banner
              tone="warn"
              compact
              action={
                <Button size="sm" variant="secondary" onClick={reviewApproval}>
                  {t('approval.review')}
                </Button>
              }
            >
              {pendingApprovals.length === 1
                ? t('approval.pendingOne')
                : t('approval.pendingMany', { count: pendingApprovals.length })}
            </Banner>
          ) : null}

          {!online ? <Banner tone="error" compact>{t('chat.offlinePlaceholder')}</Banner> : null}

          {!hasProvider ? (
            <Banner
              tone="warn"
              compact
              action={
                <Button asChild size="sm" variant="secondary">
                  <a href="/settings/providers/new">{t('chat.addProvider')}</a>
                </Button>
              }
            >
              {t('chat.setupBannerNoProvider')}
            </Banner>
          ) : null}

          {!mailboxOk ? (
            <Banner
              tone="warn"
              compact
              action={
                <Button asChild size="sm" variant="secondary">
                  <a href="/settings/mailbox">{t('chat.connectMailbox')}</a>
                </Button>
              }
            >
              {t('chat.setupBannerNoMailbox')}
            </Banner>
          ) : mailboxError ? (
            <Banner
              tone="warn"
              compact
              action={
                <Button asChild size="sm" variant="secondary">
                  <a href="/settings/mailbox">{t('chat.fix')}</a>
                </Button>
              }
            >
              {t('chat.setupBannerMailboxError')}
            </Banner>
          ) : null}

          <Composer
            value={draft}
            onChange={setDraft}
            onSubmit={send}
            onStop={stop}
            streaming={streaming}
            disabled={composerDisabled}
            placeholder={disabledReason}
            focusKey={focusKey}
          />
        </div>
      </div>

      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>

    </div>
  )
}

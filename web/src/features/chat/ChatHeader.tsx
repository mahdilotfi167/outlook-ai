import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { MoreHorizontal, Pencil } from 'lucide-react'
import { useMailbox, useUpdateConversation } from '../../api/hooks'
import type { ConversationDetail } from '../../api/types'
import { useDocumentTitle, useMediaQuery } from '../../lib/hooks'
import { StatusDot } from '../../components/ui/feedback'
import { Button } from '../../components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '../../components/ui/popover'
import { ModelPicker, mailboxTone } from './ModelPicker'

export function ChatHeader({
  conversation,
  providerId,
  model,
  onModelChange,
  modelPickerRef,
}: {
  conversation?: ConversationDetail
  providerId: string
  model: string
  onModelChange: (providerId: string, model: string) => void
  modelPickerRef?: React.Ref<HTMLButtonElement>
}) {
  const { t } = useTranslation()
  const update = useUpdateConversation()
  const mailbox = useMailbox()
  const [renaming, setRenaming] = useState(false)
  const [title, setTitle] = useState(conversation?.title ?? '')
  const inputRef = useRef<HTMLInputElement>(null)
  const wideEnoughForPicker = useMediaQuery('(min-width: 768px)')
  const [overflowOpen, setOverflowOpen] = useState(false)

  const displayTitle = conversation?.title || t('chat.untitled')
  useDocumentTitle(conversation ? displayTitle : t('nav.newChat'))

  useEffect(() => {
    if (renaming) requestAnimationFrame(() => inputRef.current?.select())
  }, [renaming])

  const save = async () => {
    setRenaming(false)
    const next = title.trim()
    if (conversation && next && next !== conversation.title) {
      await update.mutateAsync({ id: conversation.id, body: { title: next } })
    } else {
      setTitle(conversation?.title ?? '')
    }
  }

  const status = mailbox.data?.status ?? 'unknown'
  const statusLabel =
    status === 'connected'
      ? t('status.connected')
      : status === 'error'
        ? t('status.problem')
        : t('status.notTested')

  return (
    <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-3 border-b border-border bg-surface/95 px-3 backdrop-blur-sm sm:px-4">
      <div className="min-w-0 flex-1">
        {renaming ? (
          <input
            ref={inputRef}
            value={title}
            dir="auto"
            aria-label={t('nav.renameLabel')}
            onChange={(event) => setTitle(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                void save()
              }
              if (event.key === 'Escape') {
                setRenaming(false)
                setTitle(conversation?.title ?? '')
              }
            }}
            onBlur={() => void save()}
            className="h-8 w-full max-w-[420px] rounded-[var(--radius-control)] border border-accent-text bg-surface px-2 text-[0.9375rem] font-semibold text-ink outline-none"
          />
        ) : (
          <h1 className="truncate text-[0.9375rem] font-semibold text-ink">
            {conversation ? (
              <button
                type="button"
                onClick={() => {
                  setTitle(conversation.title ?? '')
                  setRenaming(true)
                }}
                className="group inline-flex max-w-full items-center gap-1.5 rounded px-1 -ms-1 hover:bg-surface-2"
                title={t('chat.renameTitle')}
                dir="auto"
              >
                <span className="truncate">{displayTitle}</span>
                <Pencil aria-hidden className="h-3 w-3 shrink-0 text-ink-3 opacity-0 group-hover:opacity-100" />
              </button>
            ) : (
              t('nav.newChat')
            )}
          </h1>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {wideEnoughForPicker ? (
          <ModelPicker
            providerId={providerId}
            model={model}
            onChange={onModelChange}
            triggerRef={modelPickerRef}
          />
        ) : (
          <Popover open={overflowOpen} onOpenChange={setOverflowOpen}>
            <PopoverTrigger asChild>
              <Button variant="secondary" size="icon" aria-label={t('nav.chatActions')}>
                <MoreHorizontal aria-hidden className="h-4 w-4" />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-[280px] space-y-1.5">
              <p className="px-1 text-[0.75rem] font-medium text-ink-3">{t('chat.model')}</p>
              <ModelPicker
                providerId={providerId}
                model={model}
                onChange={(nextProvider, nextModel) => {
                  onModelChange(nextProvider, nextModel)
                  setOverflowOpen(false)
                }}
                triggerRef={modelPickerRef}
                triggerClassName="w-full max-w-none justify-between"
              />
            </PopoverContent>
          </Popover>
        )}
        <Link
          to="/settings/mailbox"
          className="inline-flex h-8 items-center gap-1.5 rounded-[var(--radius-control)] border border-border bg-surface px-2 text-[0.75rem] text-ink-2 hover:border-border-strong hover:text-ink"
          title={mailbox.data?.status_detail ?? statusLabel}
        >
          <StatusDot tone={mailboxTone(status)} />
          <span className="hidden sm:inline">{statusLabel}</span>
          <span className="sr-only sm:hidden">
            {t('status.mailbox')}: {statusLabel}
          </span>
        </Link>
      </div>
    </header>
  )
}

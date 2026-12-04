import { useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  ChevronLeft,
  ChevronRight,
  Ellipsis,
  LogOut,
  MessageSquarePlus,
  Monitor,
  Moon,
  Search,
  Settings,
  Sun,
  Trash2,
  CheckCircle2,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useConversations, useDeleteConversation, useLogout, useUpdateConversation, useMailbox, useProviders } from '../../api/hooks'
import type { Conversation } from '../../api/types'
import { usePreferences } from '../../lib/preferences'
import { useFormat } from '../../lib/format'
import { cn } from '../../lib/utils'
import { Button } from '../ui/button'
import { Tooltip } from '../ui/tooltip'
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover'
import { BrandSlot } from '../ui/brand'

type GroupKey = 'today' | 'yesterday' | 'previous7' | 'older'

function startOfDay(date: Date) {
  const copy = new Date(date)
  copy.setHours(0, 0, 0, 0)
  return copy
}

function groupConversations(list: Conversation[] | undefined, now = new Date()) {
  const groups: Record<GroupKey, Conversation[]> = { today: [], yesterday: [], previous7: [], older: [] }
  const today = startOfDay(now).getTime()
  for (const conversation of list ?? []) {
    const updated = new Date(conversation.updated_at).getTime()
    const diff = Math.floor((today - startOfDay(new Date(updated)).getTime()) / 86_400_000)
    if (diff <= 0) groups.today.push(conversation)
    else if (diff === 1) groups.yesterday.push(conversation)
    else if (diff < 7) groups.previous7.push(conversation)
    else groups.older.push(conversation)
  }
  return groups
}

export function ConversationItem({
  conversation,
  collapsed,
  onNavigate,
}: {
  conversation: Conversation
  collapsed?: boolean
  onNavigate?: () => void
}) {
  const { t } = useTranslation()
  const format = useFormat()
  const location = useLocation()
  const navigate = useNavigate()
  const update = useUpdateConversation()
  const remove = useDeleteConversation()
  const [renaming, setRenaming] = useState(false)
  const [title, setTitle] = useState(conversation.title ?? '')
  const [menuOpen, setMenuOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const active = location.pathname === `/c/${conversation.id}`
  const label = conversation.title || t('chat.untitled')

  const saveTitle = async () => {
    const next = title.trim()
    setRenaming(false)
    if (next && next !== conversation.title) {
      await update.mutateAsync({ id: conversation.id, body: { title: next } })
    } else {
      setTitle(conversation.title ?? '')
    }
  }

  if (collapsed) return null

  return (
    <div className="group/item relative">
      {active ? (
        <span aria-hidden className="absolute inset-y-1 start-0 w-[3px] rounded-full bg-rail-edge" />
      ) : null}
      {renaming ? (
        <input
          ref={inputRef}
          autoFocus
          value={title}
          onChange={(event) => setTitle(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              void saveTitle()
            }
            if (event.key === 'Escape') {
              setRenaming(false)
              setTitle(conversation.title ?? '')
            }
          }}
          onBlur={() => void saveTitle()}
          aria-label={t('nav.renameLabel')}
          dir="auto"
          className="h-9 w-full rounded-[var(--radius-control)] border border-rail-edge bg-rail-active px-2.5 text-[0.8125rem] text-rail-ink outline-none"
        />
      ) : (
        <div
          className={cn(
            'flex h-9 items-center gap-1 rounded-[var(--radius-control)] pe-1 ps-2.5 transition-colors',
            active ? 'bg-rail-active text-rail-ink' : 'text-rail-muted hover:bg-rail-active/60 hover:text-rail-ink',
          )}
        >
          <Link
            to={`/c/${conversation.id}`}
            onClick={onNavigate}
            dir="auto"
            className="min-w-0 flex-1 truncate py-2 text-[0.8125rem] leading-5 text-inherit focus-visible:text-rail-ink"
            title={label}
          >
            {label}
          </Link>
          <Popover
            open={menuOpen}
            onOpenChange={(open) => {
              setMenuOpen(open)
              if (!open) setConfirmDelete(false)
            }}
          >
            <PopoverTrigger asChild>
              <button
                type="button"
                className={cn(
                  'grid h-6 w-6 shrink-0 place-items-center rounded text-rail-muted opacity-0 hover:bg-white/10 hover:text-rail-ink focus-visible:opacity-100 group-hover/item:opacity-100',
                  menuOpen && 'opacity-100',
                )}
                aria-label={t('nav.chatActions')}
              >
                <Ellipsis aria-hidden className="h-4 w-4" />
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-52 border-rail-edge bg-rail p-1 text-rail-ink shadow-[var(--shadow-popover)]">
              {confirmDelete ? (
                <div className="p-1.5">
                  <p className="text-[0.8125rem] font-semibold text-rail-ink">{t('nav.deleteChatTitle')}</p>
                  <p className="mt-0.5 text-[0.75rem] leading-4 text-rail-muted">{t('nav.deleteChatBody')}</p>
                  <div className="mt-2 flex justify-end gap-1.5">
                    <Button variant="rail-ghost" size="sm" onClick={() => setConfirmDelete(false)}>
                      {t('common.cancel')}
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      loading={remove.isPending}
                      onClick={async () => {
                        await remove.mutateAsync(conversation.id)
                        setMenuOpen(false)
                        if (active) navigate('/')
                      }}
                    >
                      {t('nav.deleteChat')}
                    </Button>
                  </div>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-start text-[0.8125rem] hover:bg-rail-active"
                    onClick={() => {
                      setMenuOpen(false)
                      setRenaming(true)
                      setTitle(conversation.title ?? '')
                      requestAnimationFrame(() => inputRef.current?.select())
                    }}
                  >
                    <PencilIcon />
                    {t('nav.rename')}
                  </button>
                  <button
                    type="button"
                    className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-start text-[0.8125rem] text-[color:var(--danger)] hover:bg-rail-active"
                    onClick={() => setConfirmDelete(true)}
                  >
                    <Trash2 aria-hidden className="h-3.5 w-3.5" />
                    {t('nav.delete')}
                  </button>
                </>
              )}
            </PopoverContent>
          </Popover>
        </div>
      )}
      {active ? (
        <span className="sr-only">{format.relative(conversation.updated_at)}</span>
      ) : null}
    </div>
  )
}

function PencilIcon() {
  return (
    <svg aria-hidden width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M12 20h9" strokeLinecap="round" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" strokeLinejoin="round" />
    </svg>
  )
}

function SetupChecklist({ collapsed }: { collapsed: boolean }) {
  const { t } = useTranslation()
  const mailbox = useMailbox()
  const providers = useProviders()
  const ready = providers.data?.some((provider) => provider.status === 'ready') ?? false
  const mailboxOk = mailbox.data?.configured ?? false
  const done = 1 + (mailboxOk ? 1 : 0) + (ready ? 1 : 0)
  if (done >= 3) return null

  if (collapsed) {
    return (
      <Tooltip content={t('nav.setupProgress', { done, total: 3 })} side="right">
        <Link
          to={mailboxOk ? '/settings/providers/new' : '/settings/mailbox'}
          aria-label={t('nav.setupProgress', { done, total: 3 })}
          className="mx-auto grid h-9 w-9 place-items-center rounded-[var(--radius-control)] text-rail-muted hover:bg-rail-active hover:text-rail-ink"
        >
          <CheckCircle2 aria-hidden className="h-4 w-4" />
        </Link>
      </Tooltip>
    )
  }

  return (
    <div className="mx-2 rounded-[var(--radius-card)] border border-rail-edge/35 bg-rail-active/50 p-2.5">
      <p className="text-[0.75rem] font-semibold text-rail-ink">{t('nav.setupProgress', { done, total: 3 })}</p>
      <Link
        to={mailboxOk ? '/settings/providers/new' : '/settings/mailbox'}
        className="mt-1 inline-flex items-center gap-1 text-[0.75rem] text-rail-ink underline decoration-rail-edge underline-offset-2 hover:text-white"
      >
        {mailboxOk ? t('nav.setupNextProvider') : t('nav.setupNextMailbox')}
        <ChevronRight aria-hidden className="h-3 w-3 rtl:-scale-x-100" />
      </Link>
    </div>
  )
}

export function Rail({
  collapsed,
  onToggleCollapsed,
  onNavigate,
  onOpenSearch,
}: {
  collapsed: boolean
  onToggleCollapsed?: () => void
  onNavigate?: () => void
  onOpenSearch: () => void
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  const conversations = useConversations()
  const logout = useLogout()
  const { prefs, setPref } = usePreferences()
  const groups = useMemo(() => groupConversations(conversations.data), [conversations.data])

  const groupLabels: Record<GroupKey, string> = {
    today: t('nav.today'),
    yesterday: t('nav.yesterday'),
    previous7: t('nav.previous7'),
    older: t('nav.older'),
  }

  const cycleTheme = () => {
    const next = prefs.theme === 'system' ? 'light' : prefs.theme === 'light' ? 'dark' : 'system'
    setPref('theme', next)
  }
  const ThemeIcon = prefs.theme === 'light' ? Sun : prefs.theme === 'dark' ? Moon : Monitor
  const themeLabel =
    prefs.theme === 'light'
      ? t('appearance.light')
      : prefs.theme === 'dark'
        ? t('appearance.dark')
        : t('appearance.system')

  return (
    <nav
      aria-label={t('nav.mainNavigation')}
      className={cn(
        'rail flex h-dvh shrink-0 flex-col bg-rail text-rail-ink transition-[width] duration-[var(--dur)]',
        collapsed ? 'w-16' : 'w-[264px]',
      )}
    >
      <div className={cn('flex h-14 shrink-0 items-center', collapsed ? 'justify-center' : 'px-3')}>
        <Link to="/" onClick={onNavigate} aria-label={t('common.appName')}>
          <BrandSlot compact={collapsed} />
        </Link>
      </div>

      <div className={cn('shrink-0', collapsed ? 'px-3' : 'px-3')}>
        {collapsed ? (
          <Tooltip content={t('nav.newChat')} side="right">
            <Button
              variant="primary"
              size="icon"
              aria-label={t('nav.newChat')}
              onClick={() => {
                navigate('/')
                onNavigate?.()
              }}
            >
              <MessageSquarePlus aria-hidden className="h-4 w-4" />
            </Button>
          </Tooltip>
        ) : (
          <Button
            variant="primary"
            className="w-full justify-start"
            onClick={() => {
              navigate('/')
              onNavigate?.()
            }}
          >
            <MessageSquarePlus aria-hidden className="h-4 w-4" />
            {t('nav.newChat')}
          </Button>
        )}
        <div className="mt-1.5">
          {collapsed ? (
            <Tooltip content={t('nav.search')} side="right">
              <button
                type="button"
                onClick={onOpenSearch}
                aria-label={t('nav.search')}
                className="mx-auto grid h-9 w-9 place-items-center rounded-[var(--radius-control)] text-rail-muted hover:bg-rail-active hover:text-rail-ink"
              >
                <Search aria-hidden className="h-4 w-4" />
              </button>
            </Tooltip>
          ) : (
            <button
              type="button"
              onClick={onOpenSearch}
              className="flex h-9 w-full items-center gap-2 rounded-[var(--radius-control)] px-2.5 text-[0.8125rem] text-rail-muted hover:bg-rail-active/60 hover:text-rail-ink"
            >
              <Search aria-hidden className="h-4 w-4" />
              {t('nav.search')}
              <kbd className="ms-auto rounded border border-rail-muted/40 px-1 font-mono text-[0.625rem] leading-4 text-rail-muted">
                <bdi dir="ltr">⌘K</bdi>
              </kbd>
            </button>
          )}
        </div>
      </div>

      {!collapsed ? (
        <div className="mt-3 min-h-0 flex-1 overflow-y-auto px-2 pb-2">
          {(Object.keys(groups) as GroupKey[]).map((key) =>
            groups[key].length ? (
              <div key={key} className="mb-3">
                <p className="mb-1 px-2.5 text-[0.6875rem] font-medium uppercase tracking-wide text-rail-muted">
                  {groupLabels[key]}
                </p>
                <div className="space-y-0.5">
                  {groups[key].map((conversation) => (
                    <ConversationItem
                      key={conversation.id}
                      conversation={conversation}
                      onNavigate={onNavigate}
                    />
                  ))}
                </div>
              </div>
            ) : null,
          )}
          {conversations.isLoading ? (
            <div className="space-y-1 px-2">
              <div className="h-8 animate-pulse rounded bg-rail-active/60" />
              <div className="h-8 animate-pulse rounded bg-rail-active/40" />
              <div className="h-8 animate-pulse rounded bg-rail-active/30" />
            </div>
          ) : null}
        </div>
      ) : (
        <div className="min-h-0 flex-1" />
      )}

      <div className="shrink-0 space-y-1 px-2 pb-2">
        <SetupChecklist collapsed={collapsed} />
        {collapsed ? (
          <>
            <Tooltip content={t('nav.settings')} side="right">
              <Link
                to="/settings/providers"
                aria-label={t('nav.settings')}
                className={cn(
                  'mx-auto grid h-9 w-9 place-items-center rounded-[var(--radius-control)]',
                  location.pathname.startsWith('/settings')
                    ? 'bg-rail-active text-rail-ink'
                    : 'text-rail-muted hover:bg-rail-active hover:text-rail-ink',
                )}
              >
                <Settings aria-hidden className="h-4 w-4" />
              </Link>
            </Tooltip>
            <Tooltip content={themeLabel} side="right">
              <button
                type="button"
                onClick={cycleTheme}
                aria-label={themeLabel}
                className="mx-auto grid h-9 w-9 place-items-center rounded-[var(--radius-control)] text-rail-muted hover:bg-rail-active hover:text-rail-ink"
              >
                <ThemeIcon aria-hidden className="h-4 w-4" />
              </button>
            </Tooltip>
            <Tooltip content={prefs.lang === 'en' ? t('appearance.persian') : t('appearance.english')} side="right">
              <button
                type="button"
                onClick={() => setPref('lang', prefs.lang === 'en' ? 'fa' : 'en')}
                aria-label={t('nav.language')}
                className="mx-auto grid h-9 w-9 place-items-center rounded-[var(--radius-control)] text-[0.75rem] font-semibold text-rail-muted hover:bg-rail-active hover:text-rail-ink"
              >
                {prefs.lang === 'en' ? 'فا' : 'EN'}
              </button>
            </Tooltip>
            <Tooltip content={t('nav.logout')} side="right">
              <button
                type="button"
                onClick={async () => {
                  await logout.mutateAsync()
                  navigate('/login')
                }}
                aria-label={t('nav.logout')}
                className="mx-auto grid h-9 w-9 place-items-center rounded-[var(--radius-control)] text-rail-muted hover:bg-rail-active hover:text-rail-ink"
              >
                <LogOut aria-hidden className="h-4 w-4 rtl:-scale-x-100" />
              </button>
            </Tooltip>
            {onToggleCollapsed ? (
              <Tooltip content={t('nav.expandRail')} side="right">
                <button
                  type="button"
                  onClick={onToggleCollapsed}
                  aria-label={t('nav.expandRail')}
                  className="mx-auto grid h-9 w-9 place-items-center rounded-[var(--radius-control)] text-rail-muted hover:bg-rail-active hover:text-rail-ink"
                >
                  <ChevronRight aria-hidden className="h-4 w-4 rtl:-scale-x-100" />
                </button>
              </Tooltip>
            ) : null}
          </>
        ) : (
          <>
            <Link
              to="/settings/providers"
              onClick={onNavigate}
              className={cn(
                'flex h-9 items-center gap-2 rounded-[var(--radius-control)] px-2.5 text-[0.8125rem]',
                location.pathname.startsWith('/settings')
                  ? 'bg-rail-active text-rail-ink'
                  : 'text-rail-muted hover:bg-rail-active/60 hover:text-rail-ink',
              )}
            >
              <Settings aria-hidden className="h-4 w-4" />
              {t('nav.settings')}
            </Link>
            <div className="flex items-center gap-1 border-t border-rail-active pt-1.5">
              <div className="flex items-center rounded-[var(--radius-control)] border border-rail-muted/30 p-0.5" role="group" aria-label={t('nav.language')}>
                <button
                  type="button"
                  onClick={() => setPref('lang', 'en')}
                  aria-pressed={prefs.lang === 'en'}
                  className={cn(
                    'h-6 rounded px-1.5 text-[0.6875rem] font-semibold',
                    prefs.lang === 'en' ? 'bg-rail-active text-rail-ink' : 'text-rail-muted hover:text-rail-ink',
                  )}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => setPref('lang', 'fa')}
                  aria-pressed={prefs.lang === 'fa'}
                  className={cn(
                    'h-6 rounded px-1.5 text-[0.6875rem] font-semibold',
                    prefs.lang === 'fa' ? 'bg-rail-active text-rail-ink' : 'text-rail-muted hover:text-rail-ink',
                  )}
                >
                  فا
                </button>
              </div>
              <Tooltip content={themeLabel}>
                <button
                  type="button"
                  onClick={cycleTheme}
                  aria-label={themeLabel}
                  className="grid h-8 w-8 place-items-center rounded-[var(--radius-control)] text-rail-muted hover:bg-rail-active hover:text-rail-ink"
                >
                  <ThemeIcon aria-hidden className="h-4 w-4" />
                </button>
              </Tooltip>
              <div className="ms-auto flex items-center gap-0.5">
                {onToggleCollapsed ? (
                  <Tooltip content={t('nav.collapseRail')}>
                    <button
                      type="button"
                      onClick={onToggleCollapsed}
                      aria-label={t('nav.collapseRail')}
                      className="grid h-8 w-8 place-items-center rounded-[var(--radius-control)] text-rail-muted hover:bg-rail-active hover:text-rail-ink"
                    >
                      <ChevronLeft aria-hidden className="h-4 w-4 rtl:-scale-x-100" />
                    </button>
                  </Tooltip>
                ) : null}
                <Tooltip content={t('nav.logout')}>
                  <button
                    type="button"
                    onClick={async () => {
                      await logout.mutateAsync()
                      navigate('/login')
                    }}
                    aria-label={t('nav.logout')}
                    className="grid h-8 w-8 place-items-center rounded-[var(--radius-control)] text-rail-muted hover:bg-rail-active hover:text-rail-ink"
                  >
                    <LogOut aria-hidden className="h-4 w-4 rtl:-scale-x-100" />
                  </button>
                </Tooltip>
              </div>
            </div>
          </>
        )}
      </div>
    </nav>
  )
}

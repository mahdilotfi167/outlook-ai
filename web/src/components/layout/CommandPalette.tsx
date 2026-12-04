import { Command } from 'cmdk'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  Bot,
  CalendarClock,
  Languages,
  Mail,
  MessageSquarePlus,
  Monitor,
  Moon,
  Palette,
  Settings,
  Sun,
  Wrench,
} from 'lucide-react'
import { useConversations } from '../../api/hooks'
import { usePreferences } from '../../lib/preferences'
import { Dialog, DialogContent } from '../ui/dialog'

const settingsPages = [
  { path: '/settings/providers', key: 'providers.title', icon: Bot },
  { path: '/settings/mailbox', key: 'mailbox.title', icon: Mail },
  { path: '/settings/agent', key: 'agent.title', icon: Settings },
  { path: '/settings/tools', key: 'toolsPage.title', icon: Wrench },
  { path: '/settings/appearance', key: 'appearance.title', icon: Palette },
] as const

export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const conversations = useConversations()
  const { prefs, setPref } = usePreferences()

  const run = (action: () => void) => {
    onOpenChange(false)
    action()
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={t('command.title')}
        hideClose
        className="top-[12%] translate-y-0 overflow-hidden p-0"
      >
        <Command className="text-ink">
          <Command.Input
            autoFocus
            placeholder={t('command.placeholder')}
            className="h-11 w-full border-b border-border bg-transparent px-3 text-[0.875rem] outline-none placeholder:text-ink-3"
          />
          <Command.List className="max-h-[min(60vh,420px)] overflow-y-auto p-1.5">
            <Command.Empty className="px-3 py-6 text-center text-[0.8125rem] text-ink-3">
              {t('command.noResults')}
            </Command.Empty>

            <Command.Group heading={t('command.groupActions')} className={groupClass}>
              <Item
                icon={<MessageSquarePlus />}
                label={t('command.newChat')}
                onSelect={() => run(() => navigate('/'))}
              />
              <Item
                icon={<Sun />}
                label={t('command.themeLight')}
                selected={prefs.theme === 'light'}
                onSelect={() => run(() => setPref('theme', 'light'))}
              />
              <Item
                icon={<Moon />}
                label={t('command.themeDark')}
                selected={prefs.theme === 'dark'}
                onSelect={() => run(() => setPref('theme', 'dark'))}
              />
              <Item
                icon={<Monitor />}
                label={t('command.themeSystem')}
                selected={prefs.theme === 'system'}
                onSelect={() => run(() => setPref('theme', 'system'))}
              />
              <Item
                icon={<Languages />}
                label={t('command.languageEn')}
                selected={prefs.lang === 'en'}
                onSelect={() => run(() => setPref('lang', 'en'))}
              />
              <Item
                icon={<Languages />}
                label={t('command.languageFa')}
                selected={prefs.lang === 'fa'}
                onSelect={() => run(() => setPref('lang', 'fa'))}
              />
            </Command.Group>

            <Command.Group heading={t('command.groupSettings')} className={groupClass}>
              {settingsPages.map((page) => (
                <Item
                  key={page.path}
                  icon={<page.icon />}
                  label={t('command.goTo', { page: t(page.key) })}
                  onSelect={() => run(() => navigate(page.path))}
                />
              ))}
            </Command.Group>

            {conversations.data?.length ? (
              <Command.Group heading={t('command.groupChats')} className={groupClass}>
                {conversations.data.slice(0, 8).map((conversation) => (
                  <Item
                    key={conversation.id}
                    icon={<CalendarClock />}
                    label={conversation.title || t('chat.untitled')}
                    onSelect={() => run(() => navigate(`/c/${conversation.id}`))}
                  />
                ))}
              </Command.Group>
            ) : null}
          </Command.List>
        </Command>
      </DialogContent>
    </Dialog>
  )
}

const groupClass =
  '[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[0.6875rem] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wide [&_[cmdk-group-heading]]:text-ink-3'

function Item({
  icon,
  label,
  onSelect,
  selected,
}: {
  icon: React.ReactNode
  label: string
  onSelect: () => void
  selected?: boolean
}) {
  return (
    <Command.Item
      onSelect={onSelect}
      className="flex cursor-default select-none items-center gap-2.5 rounded-[4px] px-2 py-1.5 text-[0.8125rem] data-[selected=true]:bg-surface-2"
    >
      <span aria-hidden className="grid h-4 w-4 place-items-center text-ink-3 [&>svg]:h-4 [&>svg]:w-4">
        {icon}
      </span>
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {selected ? (
        <span className="text-[0.6875rem] font-medium text-accent-text" aria-hidden>
          ●
        </span>
      ) : null}
    </Command.Item>
  )
}

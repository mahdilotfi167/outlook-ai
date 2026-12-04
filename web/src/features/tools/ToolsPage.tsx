import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { BookOpen, Pencil, RotateCcw, Search, Trash2 } from 'lucide-react'
import { useToggleTool, useTools } from '../../api/hooks'
import type { ToolInfo } from '../../api/types'
import { SettingsPage } from '../../components/layout/SettingsLayout'
import { useDocumentTitle } from '../../lib/hooks'
import { Banner } from '../../components/ui/banner'
import { Badge } from '../../components/ui/badge'
import { Segmented } from '../../components/ui/segmented'
import { Switch } from '../../components/ui/switch'
import { Button } from '../../components/ui/button'
import { Skeleton } from '../../components/ui/feedback'
import { toast } from 'sonner'

type Filter = 'all' | 'read' | 'write' | 'destructive'

const riskIcon = {
  read: <BookOpen />,
  write: <Pencil />,
  destructive: <Trash2 />,
}

export function ToolsPage() {
  const { t, i18n } = useTranslation()
  useDocumentTitle(t('toolsPage.title'))
  const tools = useTools()
  const toggle = useToggleTool()
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const [confirmReset, setConfirmReset] = useState(false)

  const visible = useMemo(() => {
    return (tools.data ?? []).filter((tool) => {
      if (filter !== 'all' && tool.risk !== filter) return false
      if (!query.trim()) return true
      return `${tool.name} ${tool.title}`.toLowerCase().includes(query.toLowerCase())
    })
  }, [tools.data, filter, query])

  const label = (tool: ToolInfo) => {
    const key = `tool.titles.${tool.name}`
    return i18n.exists(key) ? t(key as never) : tool.title
  }

  return (
    <SettingsPage title={t('toolsPage.title')} purpose={t('toolsPage.purpose')}>
      <Banner tone="success">{t('toolsPage.noSend')}</Banner>

      <div className="flex flex-wrap items-center gap-2">
        <Segmented<Filter>
          value={filter}
          onChange={setFilter}
          ariaLabel={t('tool.risk.read')}
          options={[
            { value: 'all', label: t('toolsPage.filterAll') },
            { value: 'read', label: t('toolsPage.filterRead') },
            { value: 'write', label: t('toolsPage.filterChange') },
            { value: 'destructive', label: t('toolsPage.filterDelete') },
          ]}
        />
        <div className="relative ms-auto w-full max-w-[240px]">
          <Search aria-hidden className="absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-3" />
          <input
            className="input h-9 ps-8"
            placeholder={t('toolsPage.search')}
            aria-label={t('toolsPage.search')}
            value={query}
            onChange={(event) => setQuery(event.currentTarget.value)}
          />
        </div>
      </div>

      <div className="overflow-x-auto rounded-[var(--radius-card)] border border-border bg-surface">
        <table className="w-full min-w-[560px] border-collapse text-[0.8125rem]">
          <thead>
            <tr className="border-b border-border text-start text-[0.75rem] text-ink-3">
              <th scope="col" className="px-3 py-2 text-start font-medium">
                {t('toolsPage.name')}
              </th>
              <th scope="col" className="w-[120px] px-3 py-2 text-start font-medium">
                {t('toolsPage.risk')}
              </th>
              <th scope="col" className="w-[110px] px-3 py-2 text-end font-medium">
                {t('toolsPage.enabled')}
              </th>
            </tr>
          </thead>
          <tbody>
            {tools.isLoading ? (
              <tr>
                <td colSpan={3} className="p-3">
                  <Skeleton className="h-8 w-full" />
                </td>
              </tr>
            ) : visible.length ? (
              visible.map((tool) => {
                const risk = tool.risk === 'destructive' ? 'delete' : tool.risk === 'write' ? 'write' : 'read'
                return (
                  <tr key={tool.name} className="border-b border-border/70 last:border-b-0">
                    <td className="px-3 py-1.5">
                      <div className="flex items-center gap-2">
                        <span
                          aria-hidden
                          className={
                            tool.risk === 'destructive'
                              ? 'grid h-7 w-7 shrink-0 place-items-center rounded-[var(--radius-control)] bg-danger-soft text-danger [&>svg]:h-3.5 [&>svg]:w-3.5'
                              : tool.risk === 'write'
                                ? 'grid h-7 w-7 shrink-0 place-items-center rounded-[var(--radius-control)] bg-accent-soft text-accent-soft-ink [&>svg]:h-3.5 [&>svg]:w-3.5'
                                : 'grid h-7 w-7 shrink-0 place-items-center rounded-[var(--radius-control)] bg-surface-2 text-ink-2 [&>svg]:h-3.5 [&>svg]:w-3.5'
                          }
                        >
                          {riskIcon[tool.risk]}
                        </span>
                        <p className="min-w-0 truncate leading-5">
                          <span className="font-mono text-[0.75rem] text-ink-3" dir="ltr">
                            {tool.name}
                          </span>
                          <span className="mx-1.5 text-ink-3">·</span>
                          <span className="text-ink">{label(tool)}</span>
                        </p>
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <Badge
                        tone={tool.risk === 'destructive' ? 'danger' : tool.risk === 'write' ? 'accent' : 'neutral'}
                        icon={riskIcon[tool.risk]}
                      >
                        {t(`tool.risk.${risk}` as never)}
                      </Badge>
                    </td>
                    <td className="px-3 py-2">
                      <label className="flex cursor-pointer items-center justify-end gap-2">
                        <span className="sr-only">{label(tool)}</span>
                        <Switch
                          checked={tool.enabled}
                          onCheckedChange={async (checked) => {
                            try {
                              await toggle.mutateAsync({ name: tool.name, enabled: checked })
                              toast.success(
                                checked
                                  ? t('toolsPage.toggledOn', { name: label(tool) })
                                  : t('toolsPage.toggledOff', { name: label(tool) }),
                              )
                            } catch {
                              toast.error(t('toolsPage.toggledFailed', { name: label(tool) }))
                            }
                          }}
                        />
                      </label>
                    </td>
                  </tr>
                )
              })
            ) : (
              <tr>
                <td colSpan={3} className="px-3 py-6 text-center text-ink-3">
                  {t('toolsPage.empty')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <p className="text-[0.75rem] text-ink-3">{t('toolsPage.enabledHint')}</p>
        <div className="ms-auto">
          {confirmReset ? (
            <span className="flex items-center gap-2">
              <span className="text-[0.75rem] text-ink-2">{t('toolsPage.resetConfirm')}</span>
              <Button size="sm" variant="secondary" onClick={() => setConfirmReset(false)}>
                {t('common.cancel')}
              </Button>
              <Button
                size="sm"
                variant="primary"
                loading={toggle.isPending}
                onClick={async () => {
                  const disabled = (tools.data ?? []).filter((tool) => !tool.enabled)
                  await Promise.all(disabled.map((tool) => toggle.mutateAsync({ name: tool.name, enabled: true })))
                  setConfirmReset(false)
                  toast.success(t('common.saved'))
                }}
              >
                {t('common.reset')}
              </Button>
            </span>
          ) : (
            <Button size="sm" variant="ghost" onClick={() => setConfirmReset(true)}>
              <RotateCcw aria-hidden className="h-3.5 w-3.5" />
              {t('toolsPage.reset')}
            </Button>
          )}
        </div>
      </div>
    </SettingsPage>
  )
}

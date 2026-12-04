import { useTranslation } from 'react-i18next'
import { Folder } from 'lucide-react'
import type { FolderListResult, FolderNode } from '../../../api/types'
import { useFormat } from '../../../lib/format'

function Row({ folder, depth }: { folder: FolderNode; depth: number }) {
  const { t } = useTranslation()
  const format = useFormat()
  return (
    <li>
      <div
        className="flex min-h-9 items-center gap-2 rounded px-1.5 text-[0.8125rem] hover:bg-surface-2"
        style={{ marginInlineStart: depth * 14 }}
      >
        <Folder aria-hidden className="h-3.5 w-3.5 shrink-0 text-ink-3" />
        <span className="min-w-0 flex-1 truncate text-ink [unicode-bidi:plaintext]" dir="auto">
          {folder.name}
        </span>
        <span className="shrink-0 text-[0.75rem] tabular-nums text-ink-3">
          {t('folders.count', { unread: format.integer(folder.unread), total: format.integer(folder.total) })}
        </span>
      </div>
      {folder.children?.length ? (
        <ul>
          {folder.children.map((child) => (
            <Row key={child.handle} folder={child} depth={depth + 1} />
          ))}
        </ul>
      ) : null}
    </li>
  )
}

export function FolderTree({ output }: { output: FolderListResult | FolderNode[] }) {
  const folders = Array.isArray(output) ? output : (output.items ?? [])
  return (
    <ul className="rounded-[var(--radius-control)] border border-border bg-surface p-1">
      {folders.map((folder) => (
        <Row key={folder.handle} folder={folder} depth={0} />
      ))}
    </ul>
  )
}

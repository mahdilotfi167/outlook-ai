import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ExternalLink, FileText, Pencil } from 'lucide-react'
import type { DraftResult } from '../../../api/types'
import { useMailbox } from '../../../api/hooks'
import { useCopy } from '../../../lib/copy'
import { Button } from '../../../components/ui/button'
import { Postmark } from '../../../components/ui/postmark'

export function DraftCard({ output, animateStamp }: { output: DraftResult; animateStamp?: boolean }) {
  const { t } = useTranslation()
  const copy = useCopy()
  const mailbox = useMailbox()
  const [expanded, setExpanded] = useState(false)

  const title =
    output.kind === 'update'
      ? t('draft.updatedTitle')
      : output.kind === 'forward'
        ? t('draft.forwardTitle')
        : output.kind === 'reply' || output.kind === 'reply_all'
          ? t('draft.replyTitle')
          : t('draft.title')

  const server = mailbox.data?.server
  const draftsUrl = server ? `https://${server}/owa/#path=/mail/drafts` : null

  return (
    <div className="rounded-[var(--radius-card)] border border-border bg-surface">
      <div className="flex flex-col-reverse gap-3 p-3 sm:flex-row sm:items-start sm:gap-4">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-[0.875rem] font-semibold text-ink">
            <Pencil aria-hidden className="h-3.5 w-3.5 text-accent-text" />
            {title}
          </p>
          <dl className="mt-2 space-y-1 text-[0.8125rem] leading-5">
            <div className="flex gap-2">
              <dt className="w-14 shrink-0 text-ink-3">{t('draft.to')}</dt>
              <dd className="min-w-0 break-words text-ink [unicode-bidi:plaintext]" dir="auto">
                {output.to?.length
                  ? output.to.map((recipient, index) => (
                      <span key={`${recipient.email}-${index}`}>
                        {index > 0 ? ', ' : ''}
                        <bdi>{recipient.name || recipient.email}</bdi>
                        {recipient.name ? (
                          <span dir="ltr" className="text-ink-3">
                            {' '}
                            &lt;{recipient.email}&gt;
                          </span>
                        ) : null}
                      </span>
                    ))
                  : t('draft.empty')}
              </dd>
            </div>
            {output.cc?.length ? (
              <div className="flex gap-2">
                <dt className="w-14 shrink-0 text-ink-3">{t('draft.cc')}</dt>
                <dd className="min-w-0 break-words text-ink [unicode-bidi:plaintext]" dir="auto">
                  {output.cc.map((recipient, index) => (
                    <span key={`${recipient.email}-${index}`}>
                      {index > 0 ? ', ' : ''}
                      <bdi>{recipient.name || recipient.email}</bdi>
                    </span>
                  ))}
                </dd>
              </div>
            ) : null}
            <div className="flex gap-2">
              <dt className="w-14 shrink-0 text-ink-3">{t('draft.subject')}</dt>
              <dd className="min-w-0 break-words font-medium text-ink [unicode-bidi:plaintext]" dir="auto">
                {output.subject || t('draft.empty')}
              </dd>
            </div>
          </dl>
          <div className="my-2 border-t border-border" />
          <p
            dir="auto"
            className="whitespace-pre-wrap text-[0.8125rem] leading-5 text-ink"
            style={
              expanded
                ? undefined
                : { display: '-webkit-box', WebkitLineClamp: 6, WebkitBoxOrient: 'vertical', overflow: 'hidden' }
            }
          >
            {output.body}
          </p>
          {output.body?.length > 140 ? (
            <Button variant="ghost" size="sm" className="mt-1" onClick={() => setExpanded((value) => !value)}>
              {expanded ? t('common.showLess') : t('draft.showFull')}
            </Button>
          ) : null}
          {output.attachments?.length ? (
            <div className="mt-1 flex flex-wrap gap-1.5">
              {output.attachments.map((attachment) => (
                <span
                  key={attachment.handle}
                  className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-2 px-2 py-0.5 text-[0.75rem] text-ink-2"
                >
                  <FileText aria-hidden className="h-3 w-3" />
                  <bdi>{attachment.name}</bdi>
                </span>
              ))}
            </div>
          ) : null}
          <div className="my-2 border-t border-border" />
          <p className="text-[0.75rem] leading-4 text-ink-2">
            {output.kind === 'update' ? t('draft.updatedSaved') : t('draft.saved')}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={() => copy(output.body)}>
              {t('draft.copyText')}
            </Button>
            {draftsUrl ? (
              <Button size="sm" variant="ghost" asChild>
                <a href={draftsUrl} target="_blank" rel="noopener noreferrer">
                  {t('draft.openDrafts')}
                  <ExternalLink aria-hidden className="h-3.5 w-3.5" />
                </a>
              </Button>
            ) : null}
          </div>
        </div>
        <Postmark kind="draft" date={output.saved_at} press={animateStamp} className="self-start" />
      </div>
    </div>
  )
}

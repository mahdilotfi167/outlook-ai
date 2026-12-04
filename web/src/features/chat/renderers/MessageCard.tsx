import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { MailAddress, MessageDetail } from '../../../api/types'
import { useFormat } from '../../../lib/format'
import { Button } from '../../../components/ui/button'

function Address({ address }: { address: MailAddress }) {
  return (
    <span>
      <bdi>{address.name || address.email}</bdi>
      {address.name ? <span className="text-ink-3" dir="ltr"> &lt;{address.email}&gt;</span> : null}
    </span>
  )
}

export function MessageCard({ output }: { output: MessageDetail }) {
  const { t } = useTranslation()
  const format = useFormat()
  const [expanded, setExpanded] = useState(false)
  const body = output.body ?? ''

  return (
    <div className="overflow-hidden rounded-[var(--radius-control)] border border-border bg-surface">
      <dl className="grid grid-cols-[64px_minmax(0,1fr)] gap-x-2 gap-y-1 border-b border-border px-3 py-2 text-[0.8125rem] leading-5">
        <dt className="text-ink-3">{t('messages.from')}</dt>
        <dd className="min-w-0 break-words text-ink [unicode-bidi:plaintext]" dir="auto">
          <Address address={output.from} />
        </dd>
        <dt className="text-ink-3">{t('messages.to')}</dt>
        <dd className="min-w-0 break-words text-ink [unicode-bidi:plaintext]" dir="auto">
          {output.to?.length ? output.to.map((address) => <Address key={address.email} address={address} />) : '—'}
        </dd>
        {output.cc?.length ? (
          <>
            <dt className="text-ink-3">{t('messages.cc')}</dt>
            <dd className="min-w-0 break-words text-ink [unicode-bidi:plaintext]" dir="auto">
              {output.cc.map((address) => <Address key={address.email} address={address} />)}
            </dd>
          </>
        ) : null}
        <dt className="text-ink-3">{t('messages.date')}</dt>
        <dd className="text-ink">
          <time dateTime={output.received} className="tnum">
            {format.dateTime(output.received)}
          </time>
        </dd>
        <dt className="text-ink-3">{t('messages.subject')}</dt>
        <dd className="font-medium text-ink [unicode-bidi:plaintext]" dir="auto">
          {output.subject}
        </dd>
      </dl>
      <div className="px-3 py-2">
        {body ? (
          <>
            <p
              dir="auto"
              className="whitespace-pre-wrap text-[0.8125rem] leading-5 text-ink"
              style={
                expanded
                  ? undefined
                  : { display: '-webkit-box', WebkitLineClamp: 12, WebkitBoxOrient: 'vertical', overflow: 'hidden' }
              }
            >
              {body}
            </p>
            {body.length > 480 ? (
              <Button variant="ghost" size="sm" className="mt-1" onClick={() => setExpanded((value) => !value)}>
                {expanded ? t('common.showLess') : t('messages.showMoreBody')}
              </Button>
            ) : null}
          </>
        ) : (
          <p className="text-[0.8125rem] text-ink-3">{t('messages.noBody')}</p>
        )}
        {output.attachments?.length ? (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {output.attachments.map((attachment) => (
              <span
                key={attachment.handle}
                className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-2 px-2 py-0.5 text-[0.75rem] text-ink-2"
                dir="auto"
              >
                <bdi>{attachment.name}</bdi>
                <span className="tnum text-ink-3">{format.bytes(attachment.size)}</span>
              </span>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  )
}

import { useTranslation } from 'react-i18next'
import { useFormat } from '../../lib/format'
import { cn } from '../../lib/utils'

export type PostmarkKind = 'draft' | 'ready' | 'approved' | 'declined'

function Waves() {
  return (
    <svg aria-hidden width={56} height={88} viewBox="0 0 56 88" className="shrink-0 overflow-visible">
      <g fill="none" stroke="var(--stamp-ink)" strokeWidth={1.5} strokeLinecap="round">
        <path d="M2 26 q7 -4 14 0 t14 0 t14 0 t10 0" />
        <path d="M2 40 q7 -4 14 0 t14 0 t14 0 t10 0" />
        <path d="M2 54 q7 -4 14 0 t14 0 t14 0 t10 0" />
        <path d="M2 68 q7 -4 14 0 t14 0 t14 0 t10 0" />
      </g>
    </svg>
  )
}

export function Postmark({
  kind,
  date,
  press,
  className,
}: {
  kind: PostmarkKind
  date?: string | Date
  press?: boolean
  className?: string
}) {
  const { t, i18n } = useTranslation()
  const format = useFormat()
  const value = date ?? new Date()
  const isFa = i18n.language === 'fa'
  const dateLabel = format.dateShort(value)
  const timeLabel = format.time(value)
  const fullDate = format.dateLong(value)

  const label = kind === 'ready' ? t('postmark.ready') : t('draft.postmarkLabel')
  const footer = kind === 'ready' ? null : t('postmark.notSent')
  const aria =
    kind === 'ready'
      ? t('postmark.readyAria', { date: fullDate })
      : t('draft.postmarkAria', { date: fullDate, time: timeLabel })

  const labelSize = isFa ? 7.2 : 8.6
  const footerSize = isFa ? 6.2 : 7.2

  return (
    <div
      role="img"
      aria-label={aria}
      className={cn('postmark inline-flex shrink-0 items-center', press && 'postmark-press', className)}
    >
      <svg width={88} height={88} viewBox="0 0 88 88" className="shrink-0">
        <g fill="none" stroke="var(--stamp-ink)">
          <circle cx={44} cy={44} r={40} strokeWidth={2.5} />
          <circle cx={44} cy={44} r={35} strokeWidth={1} />
        </g>
        <g fill="var(--stamp-ink)" textAnchor="middle" fontFamily="'Vazirmatn Variable', Vazirmatn, sans-serif">
          <text x={44} y={kind === 'ready' ? 36 : 30} fontSize={kind === 'ready' ? 9 : labelSize} fontWeight={600} letterSpacing={isFa ? 0 : 1.2}>
            {label}
          </text>
          <line x1={22} y1={36} x2={66} y2={36} stroke="var(--stamp-ink)" strokeWidth={0.8} />
          <text x={44} y={kind === 'ready' ? 50 : 45} fontSize={9.5} className="tnum">
            {dateLabel}
          </text>
          {kind !== 'ready' ? (
            <text x={44} y={55} fontSize={10} className="tnum">
              {timeLabel}
            </text>
          ) : null}
          {kind !== 'ready' ? (
            <>
              <line x1={22} y1={59} x2={66} y2={59} stroke="var(--stamp-ink)" strokeWidth={0.8} />
              <text x={44} y={68} fontSize={footerSize} fontWeight={600} letterSpacing={isFa ? 0 : 0.6}>
                {footer}
              </text>
            </>
          ) : null}
        </g>
      </svg>
      <Waves />
    </div>
  )
}

export function SmallPostmark({
  kind,
  time,
  className,
}: {
  kind: 'approved' | 'declined'
  time: string
  className?: string
}) {
  const { t } = useTranslation()
  const label = kind === 'approved' ? t('approval.approved') : t('approval.declined')
  const aria = kind === 'approved' ? t('approval.approvedAria', { time }) : t('approval.declinedAria', { time })
  return (
    <span role="img" aria-label={aria} className={cn('inline-flex items-center gap-1.5 text-[0.75rem] text-ink-2', className)}>
      <svg width={28} height={28} viewBox="0 0 28 28" aria-hidden>
        <circle cx={14} cy={14} r={12.5} fill="none" stroke="var(--stamp-ink)" strokeWidth={1.5} />
        <circle cx={14} cy={14} r={10.5} fill="none" stroke="var(--stamp-ink)" strokeWidth={0.6} />
        {kind === 'approved' ? (
          <path d="M8.5 14.2 l3.4 3.3 l7.2 -7.2" fill="none" stroke="var(--stamp-ink)" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
        ) : (
          <path d="M9.5 9.5 l9 9 M18.5 9.5 l-9 9" fill="none" stroke="var(--stamp-ink)" strokeWidth={1.8} strokeLinecap="round" />
        )}
      </svg>
      <span>{label}</span>
      <span className="tnum">{time}</span>
    </span>
  )
}

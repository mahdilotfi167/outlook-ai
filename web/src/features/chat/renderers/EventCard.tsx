import { useTranslation } from 'react-i18next'
import { Clock, MapPin } from 'lucide-react'
import type { CalendarEvent } from '../../../api/types'
import { useFormat } from '../../../lib/format'

export function EventCards({ events }: { events: CalendarEvent[] }) {
  const { t } = useTranslation()
  const format = useFormat()
  if (!events.length) return <p className="px-1 py-2 text-[0.8125rem] text-ink-3">{t('events.noEvents')}</p>
  return (
    <ul className="space-y-1.5">
      {events.map((event) => (
        <li
          key={event.handle}
          className="flex items-start gap-3 rounded-[var(--radius-control)] border border-border bg-surface px-2.5 py-2"
        >
          <div className="w-11 shrink-0 rounded-[var(--radius-control)] bg-surface-2 py-1 text-center">
            <p className="text-[1.125rem] font-semibold leading-6 text-ink tabular-nums">{format.day(event.start)}</p>
            <p className="text-[0.6875rem] leading-4 text-ink-3">{format.monthShort(event.start)}</p>
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[0.875rem] font-medium leading-5 text-ink [unicode-bidi:plaintext]" dir="auto">
              {event.subject}
            </p>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[0.75rem] text-ink-2">
              <span className="inline-flex items-center gap-1">
                <Clock aria-hidden className="h-3 w-3" />
                {event.is_all_day
                  ? t('events.allDay')
                  : `${format.time(event.start)} – ${format.time(event.end)}`}
              </span>
              {event.location ? (
                <span className="inline-flex min-w-0 items-center gap-1">
                  <MapPin aria-hidden className="h-3 w-3 shrink-0" />
                  <span className="truncate [unicode-bidi:plaintext]" dir="auto">
                    {event.location}
                  </span>
                </span>
              ) : null}
            </p>
          </div>
        </li>
      ))}
    </ul>
  )
}

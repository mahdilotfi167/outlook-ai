export function KeyValue({ value }: { value: unknown }) {
  if (!value || typeof value !== 'object') return null
  const entries = Object.entries(value as Record<string, unknown>).filter(
    ([, item]) => item !== null && item !== undefined && typeof item !== 'object',
  )
  return (
    <dl className="grid grid-cols-[minmax(90px,auto)_minmax(0,1fr)] gap-x-3 gap-y-1 rounded-[var(--radius-control)] border border-border bg-surface px-3 py-2 text-[0.8125rem] leading-5">
      {entries.map(([key, item]) => (
        <div key={key} className="contents">
          <dt className="text-ink-3 [unicode-bidi:plaintext]" dir="auto">
            {key.replaceAll('_', ' ')}
          </dt>
          <dd className="min-w-0 break-words text-ink [unicode-bidi:plaintext]" dir="auto">
            {String(item)}
          </dd>
        </div>
      ))}
    </dl>
  )
}

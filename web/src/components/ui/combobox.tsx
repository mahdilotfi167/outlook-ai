import { useMemo, useState } from 'react'
import * as PopoverPrimitive from '@radix-ui/react-popover'
import { Command } from 'cmdk'
import { Check, ChevronsUpDown, Search } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn } from '../../lib/utils'
import { Skeleton } from './feedback'

export interface ComboboxOption {
  value: string
  label: string
  description?: string
  group?: string
}

export function Combobox({
  value,
  onChange,
  options,
  placeholder,
  searchPlaceholder,
  emptyLabel,
  ariaLabel,
  allowFreeText = false,
  freeTextLabel,
  loading = false,
  error,
  disabled,
  className,
  id,
}: {
  value: string
  onChange: (value: string) => void
  options: ComboboxOption[]
  placeholder: string
  searchPlaceholder?: string
  emptyLabel?: string
  ariaLabel: string
  allowFreeText?: boolean
  freeTextLabel?: (query: string) => string
  loading?: boolean
  error?: string | null
  disabled?: boolean
  className?: string
  id?: string
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')

  const selected = options.find((option) => option.value === value)
  const groups = useMemo(() => {
    const map = new Map<string, ComboboxOption[]>()
    for (const option of options) {
      const key = option.group ?? ''
      map.set(key, [...(map.get(key) ?? []), option])
    }
    return [...map.entries()]
  }, [options])

  const hasExact = options.some((option) => option.value === query)

  return (
    <PopoverPrimitive.Root open={open} onOpenChange={setOpen}>
      <PopoverPrimitive.Trigger asChild>
        <button
          id={id}
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-label={ariaLabel}
          disabled={disabled}
          className={cn(
            'input flex h-9 items-center justify-between gap-2 text-start disabled:opacity-50',
            !selected && 'text-ink-3',
            className,
          )}
        >
          <span className="truncate">{selected?.label ?? value ?? placeholder}</span>
          <ChevronsUpDown aria-hidden className="h-4 w-4 shrink-0 text-ink-3" />
        </button>
      </PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          align="start"
          sideOffset={4}
          className="z-50 w-[var(--radix-popover-trigger-width)] min-w-[240px] overflow-hidden rounded-[var(--radius-overlay)] border border-border bg-surface shadow-[var(--shadow-popover)]"
        >
          <Command shouldFilter={!loading} className="text-ink">
            <div className="flex items-center gap-2 border-b border-border px-2.5">
              <Search aria-hidden className="h-3.5 w-3.5 text-ink-3" />
              <Command.Input
                autoFocus
                value={query}
                onValueChange={setQuery}
                placeholder={searchPlaceholder ?? t('common.search')}
                className="h-9 w-full bg-transparent text-[0.8125rem] outline-none placeholder:text-ink-3"
              />
            </div>
            <Command.List className="max-h-64 overflow-y-auto p-1">
              {loading ? (
                <div className="space-y-1.5 p-2">
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="h-4 w-1/2" />
                </div>
              ) : null}
              {error ? <div className="px-2 py-2 text-[0.75rem] text-danger">{error}</div> : null}
              {!loading ? (
                <>
                  <Command.Empty className="px-2 py-3 text-[0.8125rem] text-ink-3">
                    {emptyLabel ?? '—'}
                  </Command.Empty>
                  {groups.map(([group, items]) => (
                    <Command.Group
                      key={group || 'default'}
                      heading={group || undefined}
                      className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1 [&_[cmdk-group-heading]]:text-[0.6875rem] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wide [&_[cmdk-group-heading]]:text-ink-3"
                    >
                      {items.map((option) => (
                        <Command.Item
                          key={option.value}
                          value={`${option.label} ${option.value}`}
                          onSelect={() => {
                            onChange(option.value)
                            setOpen(false)
                            setQuery('')
                          }}
                          className="flex cursor-default select-none items-start gap-2 rounded-[4px] px-2 py-1.5 text-[0.8125rem] data-[selected=true]:bg-surface-2"
                        >
                          <span className="mt-0.5 w-3.5 shrink-0 text-accent-text">
                            {option.value === value ? <Check aria-hidden className="h-3.5 w-3.5" /> : null}
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate">{option.label}</span>
                            {option.description ? (
                              <span className="block truncate text-[0.75rem] text-ink-3">{option.description}</span>
                            ) : null}
                          </span>
                        </Command.Item>
                      ))}
                    </Command.Group>
                  ))}
                  {allowFreeText && query.trim() && !hasExact ? (
                    <Command.Item
                      value={`__free__${query}`}
                      onSelect={() => {
                        onChange(query.trim())
                        setOpen(false)
                        setQuery('')
                      }}
                      className="flex cursor-default select-none items-center gap-2 rounded-[4px] px-2 py-1.5 text-[0.8125rem] data-[selected=true]:bg-surface-2"
                    >
                      <span className="w-3.5 shrink-0" />
                      <span>{freeTextLabel ? freeTextLabel(query.trim()) : query.trim()}</span>
                    </Command.Item>
                  ) : null}
                </>
              ) : null}
            </Command.List>
          </Command>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  )
}

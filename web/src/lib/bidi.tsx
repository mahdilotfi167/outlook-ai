import type { ElementType, ReactNode } from 'react'

const RTL_CHARACTERS = /[\u0590-\u05FF\u0600-\u06FF\u0700-\u074F\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/

/** True when text contains a strong right-to-left character. */
export function isRtlText(text: string) {
  return RTL_CHARACTERS.test(text)
}

/**
 * Isolates a run of content and lets the browser resolve its direction from the
 * first strong character. Used for mixed Persian/English rows and addresses.
 */
export function Bidi({
  children,
  as: Tag = 'span',
  className,
}: {
  children: ReactNode
  as?: ElementType
  className?: string
}) {
  return (
    <Tag dir="auto" className={className}>
      {children}
    </Tag>
  )
}

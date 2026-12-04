import { useEffect, useRef, useState } from 'react'

export function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(() =>
    typeof window === 'undefined' ? false : window.matchMedia(query).matches,
  )

  useEffect(() => {
    const media = window.matchMedia(query)
    const onChange = (event: MediaQueryListEvent) => setMatches(event.matches)
    setMatches(media.matches)
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [query])

  return matches
}

export function useDocumentTitle(title: string | null | undefined) {
  useEffect(() => {
    const base = 'Mail Assistant'
    document.title = title ? `${title} · ${base}` : base
  }, [title])
}

export function useAutosizeTextarea(ref: React.RefObject<HTMLTextAreaElement | null>, value: string, maxRows = 8) {
  useEffect(() => {
    const element = ref.current
    if (!element) return
    element.style.height = 'auto'
    const lineHeight = 24
    const max = lineHeight * maxRows
    element.style.height = `${Math.min(element.scrollHeight, max)}px`
    element.style.overflowY = element.scrollHeight > max ? 'auto' : 'hidden'
  }, [ref, value, maxRows])
}

export function useOnlineStatus() {
  const [online, setOnline] = useState(() => navigator.onLine)
  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])
  return online
}

/** Tracks whether the viewport is near the bottom and follows new content. */
export function useStickToBottom(deps: unknown[], threshold = 80) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [following, setFollowing] = useState(true)
  const [hasNew, setHasNew] = useState(false)

  useEffect(() => {
    const element = containerRef.current
    if (!element) return
    const onScroll = () => {
      const distance = element.scrollHeight - element.scrollTop - element.clientHeight
      if (distance <= threshold) {
        setFollowing(true)
        setHasNew(false)
      } else {
        setFollowing(false)
      }
    }
    element.addEventListener('scroll', onScroll, { passive: true })
    return () => element.removeEventListener('scroll', onScroll)
  }, [threshold])

  useEffect(() => {
    const element = containerRef.current
    if (!element) return
    if (following) {
      element.scrollTop = element.scrollHeight
    } else {
      setHasNew(true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  const scrollToBottom = () => {
    const element = containerRef.current
    if (!element) return
    element.scrollTo({ top: element.scrollHeight, behavior: 'smooth' })
    setFollowing(true)
    setHasNew(false)
  }

  return { containerRef, following, hasNew, scrollToBottom }
}

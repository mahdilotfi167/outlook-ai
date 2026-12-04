import { QueryCache, QueryClient } from '@tanstack/react-query'
import { ApiError } from '../api/client'

function onError(error: unknown) {
  if (error instanceof ApiError && error.status === 401) {
    const path = window.location.pathname
    if (path.startsWith('/login') || path.startsWith('/setup')) return
    const next = encodeURIComponent(`${path}${window.location.search}`)
    window.location.assign(`/login?next=${next}&reason=signed_out`)
  }
}

export const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError }),
  defaultOptions: {
    queries: {
      retry: (failureCount, error) => {
        if (error instanceof ApiError && error.status < 500) return false
        return failureCount < 2
      },
      refetchOnWindowFocus: true,
    },
    mutations: { retry: false },
  },
})

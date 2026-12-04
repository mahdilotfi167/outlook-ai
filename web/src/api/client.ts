import createClient from 'openapi-fetch'
import type { paths } from './schema'
import type { ApiErrorBody } from './types'

export const api = createClient<paths>({
  credentials: 'include',
  headers: { Accept: 'application/json' },
})

export class ApiError extends Error {
  code: string
  status: number

  constructor(code: string, message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.status = status
  }
}

type Result<T> = Promise<{ data?: T; error?: unknown; response: Response }>

export async function unwrap<T>(result: Result<T>): Promise<T> {
  const { data, error, response } = await result
  if (error) {
    const body = error as ApiErrorBody | undefined
    const code = body?.error?.code ?? 'unknown'
    const message = body?.error?.message ?? response.statusText ?? 'Request failed'
    throw new ApiError(code, message, response.status)
  }
  if (!response.ok) {
    throw new ApiError('unknown', response.statusText, response.status)
  }
  return data as T
}

export async function resetMock(mode: 'fresh' | 'ready' = 'ready') {
  await fetch('/api/__mock/reset', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mode }),
  })
}

export function isAuthError(error: unknown): error is ApiError {
  return error instanceof ApiError && (error.status === 401 || error.status === 403)
}

import { http, HttpResponse } from 'msw'
import { messageDetails, messages } from './fixtures'
import { store } from './store'
import { chatStream } from './chat'
import type { MailboxTestResult, Provider, ProviderTestResult } from '../api/types'

const BASE = '/api'

function error(status: number, code: string, message: string) {
  return HttpResponse.json({ error: { code, message } }, { status })
}

function requireAuth() {
  if (store.setupRequired || !store.authenticated) {
    return error(401, 'not_authenticated', 'Sign in first.')
  }
  return null
}

async function json<T>(request: Request): Promise<T> {
  return (await request.json()) as T
}

export const handlers = [
  http.get(`${BASE}/auth/me`, () =>
    HttpResponse.json({ setup_required: store.setupRequired, authenticated: store.authenticated }),
  ),

  http.post(`${BASE}/auth/setup`, async ({ request }) => {
    if (!store.setupRequired) return error(400, 'already_setup', 'Setup has already been completed.')
    const body = await json<{ password: string }>(request)
    if (!body.password || body.password.length < 10) {
      return error(400, 'weak_password', 'Use at least 10 characters.')
    }
    store.password = body.password
    store.setupRequired = false
    store.authenticated = true
    return new HttpResponse(null, { status: 204 })
  }),

  http.post(`${BASE}/auth/login`, async ({ request }) => {
    const body = await json<{ password: string }>(request)
    if (store.failedLogins >= 3) {
      return error(429, 'rate_limited', 'Too many attempts.')
    }
    if (body.password !== store.password) {
      store.failedLogins += 1
      return error(401, 'invalid_password', 'That password does not match.')
    }
    store.failedLogins = 0
    store.authenticated = true
    return new HttpResponse(null, { status: 204 })
  }),

  http.post(`${BASE}/auth/logout`, () => {
    store.authenticated = false
    return new HttpResponse(null, { status: 204 })
  }),

  http.post(`${BASE}/__mock/reset`, async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as { mode?: 'fresh' | 'ready' }
    store.reset(body.mode ?? 'ready')
    return new HttpResponse(null, { status: 204 })
  }),

  http.get(`${BASE}/health`, () => HttpResponse.json(store.health)),

  http.get(`${BASE}/mailbox`, () => {
    const denied = requireAuth()
    return denied ?? HttpResponse.json(store.mailbox)
  }),

  http.put(`${BASE}/mailbox`, async ({ request }) => {
    const denied = requireAuth()
    if (denied) return denied
    const body = await json<Record<string, unknown>>(request)
    store.mailbox = {
      ...store.mailbox,
      server: (body.server as string) ?? store.mailbox.server,
      email: (body.email as string) ?? store.mailbox.email,
      username: (body.username as string) ?? store.mailbox.username,
      auth: (body.auth as 'ntlm' | 'basic') ?? store.mailbox.auth,
      timezone: (body.timezone as string) ?? store.mailbox.timezone,
      verify_tls: typeof body.verify_tls === 'boolean' ? body.verify_tls : store.mailbox.verify_tls,
      has_password: body.password ? true : store.mailbox.has_password,
      configured: Boolean(
        (body.server ?? store.mailbox.server) &&
          (body.email ?? store.mailbox.email) &&
          (body.username ?? store.mailbox.username),
      ),
      status: 'unknown',
      status_detail: null,
    }
    store.lastMailboxAuthFailed = false
    return HttpResponse.json(store.mailbox)
  }),

  http.post(`${BASE}/mailbox/test`, async () => {
    const denied = requireAuth()
    if (denied) return denied
    const mailbox = store.mailbox
    if (!mailbox.configured) {
      const result: MailboxTestResult = {
        ok: false,
        code: 'not_configured',
        detail: null,
        folders: null,
      }
      return HttpResponse.json(result)
    }
    if ((mailbox.server ?? '').includes('bad') || (mailbox.username ?? '').includes('fail')) {
      const result: MailboxTestResult = {
        ok: false,
        code: 'unreachable',
        detail: 'getaddrinfo ENOTFOUND',
      }
      store.mailbox = { ...mailbox, status: 'error', status_detail: 'unreachable' }
      return HttpResponse.json(result)
    }
    if ((mailbox.email ?? '').startsWith('wrong') || (mailbox.username ?? '').startsWith('wrong')) {
      store.lastMailboxAuthFailed = true
      store.mailbox = { ...mailbox, status: 'error', status_detail: 'auth_failed' }
      const result: MailboxTestResult = {
        ok: false,
        code: 'auth_failed',
        detail: '401 Unauthorized',
      }
      return HttpResponse.json(result)
    }
    if ((mailbox.server ?? '').includes('tls')) {
      const result: MailboxTestResult = {
        ok: false,
        code: 'tls',
        detail: 'certificate verify failed',
      }
      return HttpResponse.json(result)
    }
    store.lastMailboxAuthFailed = false
    store.mailbox = { ...mailbox, status: 'connected', status_detail: null }
    const result: MailboxTestResult = {
      ok: true,
      code: 'ok',
      detail: null,
      mailbox_name: 'Ali Rezaei',
      folders: 42,
    }
    return HttpResponse.json(result)
  }),

  http.get(`${BASE}/providers`, () => {
    const denied = requireAuth()
    return denied ?? HttpResponse.json(store.providers)
  }),

  http.post(`${BASE}/providers`, async ({ request }) => {
    const denied = requireAuth()
    if (denied) return denied
    const body = await json<{
      name: string
      kind: Provider['kind']
      base_url?: string
      default_model?: string
    }>(request)
    const provider = store.addProvider({
      name: body.name,
      kind: body.kind,
      base_url: body.base_url,
      default_model: body.default_model ?? store.modelsFor({ kind: body.kind } as Provider)[0]?.id,
    })
    return HttpResponse.json(provider)
  }),

  http.patch(`${BASE}/providers/:id`, async ({ request, params }) => {
    const denied = requireAuth()
    if (denied) return denied
    const provider = store.providers.find((p) => p.id === params.id)
    if (!provider) return error(404, 'not_found', 'Provider not found.')
    const body = await json<Record<string, unknown>>(request)
    Object.assign(provider, {
      name: (body.name as string) ?? provider.name,
      base_url: (body.base_url as string) ?? provider.base_url,
      default_model: (body.default_model as string) ?? provider.default_model,
      has_secret: body.api_key ? true : provider.has_secret,
    })
    return HttpResponse.json(provider)
  }),

  http.delete(`${BASE}/providers/:id`, ({ params }) => {
    const denied = requireAuth()
    if (denied) return denied
    store.providers = store.providers.filter((p) => p.id !== params.id)
    if (store.settings.default_provider_id === params.id) {
      store.settings.default_provider_id = store.providers[0]?.id ?? null
      store.settings.default_model = store.providers[0]?.default_model ?? null
    }
    return new HttpResponse(null, { status: 204 })
  }),

  http.post(`${BASE}/providers/:id/test`, ({ params }) => {
    const denied = requireAuth()
    if (denied) return denied
    const provider = store.providers.find((p) => p.id === params.id)
    if (!provider) return error(404, 'not_found', 'Provider not found.')
    let result: ProviderTestResult = { ok: true, code: 'ok', detail: null, latency_ms: 312 }
    if (provider.kind === 'codex_subscription' && provider.status === 'needs_auth') {
      result = { ok: false, code: 'auth_failed', detail: 'Sign in again.', latency_ms: null }
    } else if (provider.name.toLowerCase().includes('fail')) {
      result = { ok: false, code: 'auth_failed', detail: '401 from provider.', latency_ms: null }
    } else if ((provider.default_model ?? '').includes('no-tools')) {
      result = { ok: false, code: 'model_no_tools', detail: 'No tool support.', latency_ms: null }
    }
    if (result.ok) provider.status = 'ready'
    return HttpResponse.json(result)
  }),

  http.get(`${BASE}/providers/:id/models`, ({ params }) => {
    const denied = requireAuth()
    if (denied) return denied
    const provider = store.providers.find((p) => p.id === params.id)
    if (!provider) return error(404, 'not_found', 'Provider not found.')
    return HttpResponse.json(store.modelsFor(provider))
  }),

  http.post(`${BASE}/providers/codex/oauth/start`, () => {
    const denied = requireAuth()
    if (denied) return denied
    const state = `state_${Math.random().toString(36).slice(2, 12)}`
    const authUrl = `https://auth.openai.com/oauth/authorize?client_id=codex-cli&state=${state}&redirect_uri=${encodeURIComponent('http://localhost:1455/auth/callback')}`
    store.codexSessions.set(state, { createdAt: Date.now(), authUrl })
    return HttpResponse.json({ auth_url: authUrl, state, redirect_uri: 'http://localhost:1455/auth/callback' })
  }),

  http.post(`${BASE}/providers/codex/oauth/complete`, async ({ request }) => {
    const denied = requireAuth()
    if (denied) return denied
    const body = await json<{ state: string; callback_url: string }>(request)
    let url: URL
    try {
      url = new URL(body.callback_url)
    } catch {
      return error(400, 'invalid_url', 'That is not a URL.')
    }
    const callbackState = url.searchParams.get('state')
    const code = url.searchParams.get('code')
    if (!code || !callbackState) return error(400, 'invalid_url', 'Missing code or state.')
    if (callbackState !== body.state) return error(400, 'state_mismatch', 'State does not match.')
    const session = store.codexSessions.get(body.state)
    if (!session) return error(400, 'state_mismatch', 'Unknown sign-in attempt.')
    if (Date.now() - session.createdAt > 10 * 60_000) {
      return error(400, 'expired', 'This sign-in expired.')
    }
    const provider = store.addProvider({
      name: 'Codex subscription',
      kind: 'codex_subscription',
      default_model: 'codex-mini',
      account_label: 'ali@bluteam.ir',
    })
    store.codexSessions.delete(body.state)
    return HttpResponse.json(provider)
  }),

  http.get(`${BASE}/settings`, () => {
    const denied = requireAuth()
    return denied ?? HttpResponse.json(store.settings)
  }),

  http.put(`${BASE}/settings`, async ({ request }) => {
    const denied = requireAuth()
    if (denied) return denied
    store.settings = await json(request)
    return HttpResponse.json(store.settings)
  }),

  http.get(`${BASE}/tools`, () => {
    const denied = requireAuth()
    return denied ?? HttpResponse.json(store.tools)
  }),

  http.put(`${BASE}/tools/:name`, async ({ request, params }) => {
    const denied = requireAuth()
    if (denied) return denied
    const body = await json<{ enabled: boolean }>(request)
    const tool = store.tools.find((item) => item.name === params.name)
    if (!tool) return error(404, 'not_found', 'Tool not found.')
    tool.enabled = body.enabled
    return HttpResponse.json(tool)
  }),

  http.get(`${BASE}/conversations`, () => {
    const denied = requireAuth()
    return denied ?? HttpResponse.json(store.listConversations())
  }),

  http.post(`${BASE}/conversations`, async ({ request }) => {
    const denied = requireAuth()
    if (denied) return denied
    const body = await request.json().catch(() => ({}))
    return HttpResponse.json(store.createConversation(body as never))
  }),

  http.get(`${BASE}/conversations/:id`, ({ params }) => {
    const denied = requireAuth()
    if (denied) return denied
    const conversation = store.conversations.get(params.id as string)
    if (!conversation) return error(404, 'not_found', 'Conversation not found.')
    return HttpResponse.json(conversation)
  }),

  http.patch(`${BASE}/conversations/:id`, async ({ request, params }) => {
    const denied = requireAuth()
    if (denied) return denied
    const conversation = store.conversations.get(params.id as string)
    if (!conversation) return error(404, 'not_found', 'Conversation not found.')
    const body = await json<Record<string, unknown>>(request)
    if (typeof body.title === 'string') conversation.title = body.title
    if ('provider_id' in body) conversation.provider_id = body.provider_id as string | null
    if ('model' in body) conversation.model = body.model as string | null
    conversation.updated_at = new Date().toISOString()
    return HttpResponse.json({ ...conversation, messages: undefined })
  }),

  http.delete(`${BASE}/conversations/:id`, ({ params }) => {
    const denied = requireAuth()
    if (denied) return denied
    store.conversations.delete(params.id as string)
    return new HttpResponse(null, { status: 204 })
  }),

  http.post(`${BASE}/chat`, async ({ request }) => {
    const denied = requireAuth()
    if (denied) return denied
    const body = await request.json()
    const { stream } = chatStream(body as never)
    return new HttpResponse(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'X-Accel-Buffering': 'no',
      },
    })
  }),

  /* Convenience read endpoints used only by the mock dev panel. */
  http.get(`${BASE}/__mock/messages`, () => HttpResponse.json(messages)),
  http.get(`${BASE}/__mock/message/:handle`, ({ params }) => {
    const message = messageDetails.find((item) => item.handle === params.handle)
    return message ? HttpResponse.json(message) : error(404, 'not_found', 'No message.')
  }),
]

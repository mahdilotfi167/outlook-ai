# 02 — Backend and agent core

Read `00-shared-contracts.md` first. This plan owns `packages/backend/` (import name `app`) and `docs/contracts/openapi.json`. It serves the web UI, stores state, manages LLM providers and runs the Pydantic AI agent on top of the tools package.

## Goal and non-goals

Deliver the REST API and the streaming chat endpoint from Contract B, a working agent using the MCP tools from Contract A, and the three provider types. It must be developable and testable with **no real Exchange and no real LLM** (fake tool backend, Pydantic AI `TestModel` / `FunctionModel`).

Non-goals: multi-user, background jobs, memory beyond the conversation, other agent frameworks.

## Dependencies

`fastapi`, `uvicorn[standard]`, `pydantic-ai-slim[openai,mcp]` (plus `fastmcp` if the extra doesn't pull it in), `sqlalchemy[asyncio]`, `aiosqlite`, `alembic`, `cryptography`, `argon2-cffi`, `httpx`, `python-multipart` only if needed, and the workspace package `outlook-tools`. Dev: `pytest`, `pytest-asyncio`, `ruff`, `pyright`. Resolve and pin versions with `uv`. Check the exact APIs with Context7 (`/pydantic/pydantic-ai`) before writing code, because the docs show V2 names.

## Structure

```
packages/backend/
  pyproject.toml
  alembic.ini, migrations/
  src/app/
    main.py              create_app(): routers, lifespan, static SPA mount, /mcp mount
    config.py            Settings from env (Contract C)
    db/                  engine.py (WAL pragma), models.py, session.py, repos/
    security/            crypto.py (Fernet), passwords.py (argon2), sessions.py, deps.py (require_auth)
    api/                 auth.py, mailbox.py, providers.py, settings.py, tools.py, conversations.py, chat.py, health.py, errors.py
    providers/
      base.py            ProviderAdapter protocol: build_model(provider, model) -> pydantic_ai Model, list_models(), test()
      openai_compatible.py
      openrouter.py
      codex.py           OAuth (PKCE) + token refresh + Responses-API model
      registry.py
      http.py            httpx client factory honoring HTTPS_PROXY / NO_PROXY
    agent/
      factory.py         build_agent(ctx) -> Agent
      prompts.py         system instructions
      toolset.py         MCPToolset(outlook_tools server) + enable/disable filter + approval policy
      history.py         load/save, tool-result trimming
    chat/                streaming.py (VercelAIAdapter wiring), titles.py
    mcp_mount.py         optional bearer-protected /mcp
  tests/
```

## Data model (SQLite)

| Table | Columns (all with `id`, `created_at`, `updated_at`) |
|---|---|
| `admin` | single row: `password_hash` |
| `session` | `token_hash`, `expires_at` |
| `mailbox` | single row: `server`, `email`, `username`, `auth`, `timezone`, `verify_tls`, `password_enc`, `status`, `status_detail` |
| `provider` | `name`, `kind`, `base_url`, `default_model`, `secret_enc` (API key, or the Codex token bundle as JSON), `status`, `status_detail`, `account_label` |
| `oauth_pending` | `state`, `pkce_verifier_enc`, `created_at` (expires after 10 min) |
| `setting` | key/value JSON (`Settings` from Contract B, plus `disabled_tools`) |
| `conversation` | `title`, `provider_id`, `model`, `messages_json` (Pydantic AI `ModelMessage` list, serialized with `ModelMessagesTypeAdapter`) |

Store the model history, not the UI messages, as the source of truth. `GET /conversations/{id}` converts it to `UIMessage[]` with the adapter's message-dumping helper (verify its name in the installed version). Alembic owns the schema. The app runs `upgrade head` on startup.

## Provider design

All three produce a Pydantic AI model object through `build_model()`.

| Kind | Model | Auth |
|---|---|---|
| `openai_compatible` | `OpenAIChatModel` with `OpenAIProvider(base_url, api_key or placeholder, http_client)` | API key, optional |
| `openrouter` | `OpenRouterProvider` (or `OpenAIProvider` with the OpenRouter base URL and app-identification headers) | API key |
| `codex_subscription` | `OpenAIResponsesModel` over a custom `AsyncOpenAI` client | ChatGPT OAuth tokens |

- `list_models`: OpenAI-compatible and OpenRouter call `GET {base}/models`. If that fails, the UI falls back to free text. Codex uses a short, editable built-in list because there is no reliable listing endpoint.
- `test`: a one-token completion. It stores `status` and `status_detail` on the provider.
- Models differ in tool-calling support. If the first request fails because tools aren't supported, return a clear `model_no_tools` error and don't silently degrade.

### Codex subscription (spike S1 first, 1 day timebox)

Facts from the public Codex CLI source: OAuth authorization-code + PKCE against `https://auth.openai.com/oauth/authorize` and `/oauth/token`, a public client id (take it from the Codex CLI repo and put it in config, don't invent one), scope `openid profile email offline_access`, redirect `http://localhost:1455/auth/callback`, extra authorize parameters `id_token_add_organizations=true`, `codex_cli_simplified_flow=true` and `originator`. Tokens are `id_token`, `access_token`, `refresh_token`. The account id comes from a claim in the id token (`chatgpt_account_id`).

**Not verified, to be settled in the spike:** the inference URL and headers. The expectation, from other open-source clients, is the Responses API at `https://chatgpt.com/backend-api/codex/responses` with `Authorization: Bearer <access_token>`, a `chatgpt-account-id` header, `store=false`, `stream=true` and a required `instructions` field. Confirm against a real account or a recent open-source implementation before relying on it. Spike deliverables: a short script that logs in, calls the endpoint with a trivial prompt that includes one tool, and prints the stream; plus a note of the exact headers, accepted model names and failure modes.

Flow in the app (works inside Docker, where the browser can't reach the container's port 1455):

1. `POST /providers/codex/oauth/start`: generate `state` and the PKCE pair, save them in `oauth_pending`, return `auth_url`.
2. The user signs in. The browser is redirected to `http://localhost:1455/auth/callback?code=…&state=…`, which usually fails to load. The user pastes that URL into the UI.
3. `POST /providers/codex/oauth/complete {state, callback_url}`: validate `state`, exchange the code, parse the id token for the account id and email, save the encrypted token bundle, set status `ready`.
4. Refresh: before each run, if the access token expires within 5 minutes, refresh it under a per-provider lock and persist the new bundle. If refresh fails, set `needs_auth`.
5. Optional later: publish port 1455 so the redirect lands on the container, and add a device-code flow if the spike shows one is available.

If S1 fails, ship the provider disabled behind a flag and tell plan 04. The other providers must not depend on it.

## Agent design

- One `Agent` per request, built by `factory.build_agent`: model from the provider adapter, `instructions` (dynamic: today's date and time in the mailbox time zone, the user's `user_instructions`), toolset, `output_type=[str, DeferredToolRequests]`, usage limit (about 25 requests per run), and model settings with a sane timeout.
- Toolset: `MCPToolset(outlook_tools.build_server(settings_provider, state_dir=...))` in-process, filtered by the `disabled_tools` setting, with approval required according to `approval_mode` and `outlook_tools.RISK`: `destructive_only` → destructive tools, `all_writes` → write and destructive, `off` → none.
- System instructions (keep to roughly 400 tokens): you are the user's mailbox assistant; you can read and organize mail and calendar; **you cannot send email, you create drafts and tell the user to review and send from Outlook**; never claim a message was sent; prefer search with filters before reading; read only what you need; refer to messages by subject, sender and date instead of handles; answer in the user's language (often Persian) and keep it concise; ask a clarifying question before a destructive or ambiguous action; never invent message content, and say so when a lookup returns nothing.
- Long tool results are already capped by the tools. Add a history processor that replaces tool results older than the last six turns with a short stub (`[earlier result omitted: list_messages, 20 items]`), to keep context small.
- Streaming and persistence: `POST /chat` is `VercelAIAdapter.dispatch_request(request, agent=…, sdk_version=6, …)` wrapped in the auth dependency. Resolve provider and model from the request, falling back to the conversation and then to the defaults. Persist the full history in the adapter's completion callback. On cancel, persist what exists. Approvals resume by re-posting the message history with the deferred results, which the adapter handles when `sdk_version=6` is set. **Spike S2** confirms this round trip works with persistence (approve → run resumes → history saved once).
- Titles: after the first assistant turn, make one cheap call to the same model to produce a 3–6 word title in the conversation's language. Failure leaves "New chat".
- Error mapping: provider auth failure → `needs_auth` status plus a stream error part with a clear message; rate limits → retry with backoff once; tool errors from the MCP server are returned to the model (they are actionable), not raised.

## API behavior notes

- Auth: first run `setup_required=true` until `POST /auth/setup`. Sessions are random tokens (stored hashed), cookie `HttpOnly; SameSite=Lax; Path=/`, 30-day sliding expiry. Rate-limit login (5 per minute per IP).
- `PUT /mailbox` encrypts the password. `POST /mailbox/test` calls `outlook_tools.check_connection`, updates `status` and returns the result. On `auth_failed` it never retries (lockout guard).
- `GET /tools` comes from the catalog plus `disabled_tools`. Disabled tools are not given to the model.
- `/mcp` is mounted only if `MCP_BEARER_TOKEN` is set. It serves the same server over streamable HTTP and compares the token in constant time.
- SPA: serve `web/dist` (copied to `/app/static`) at `/`, with a fallback to `index.html` for non-`/api` paths. Cache hashed assets for a long time and `index.html` not at all.
- Streaming behind proxies: send `Cache-Control: no-cache` and `X-Accel-Buffering: no`, and a keep-alive comment every 15 s if the adapter doesn't already.
- Logging: stdlib JSON logs, redact `Authorization`, `api_key`, `password`, `access_token`, `refresh_token`. Don't log mail content or prompts at `info`.
- Single worker: refuse to start with `WEB_CONCURRENCY > 1`.

## Independence strategy

- Until `outlook_tools` exists, use `tests/fake_tools.py`: a small FastMCP server exposing 4–5 tools with the same names and output shapes as Contract A (`list_messages`, `get_message`, `create_draft`, `delete_messages`, `list_folders`) and a `RISK` dict. When plan 03 reaches milestone T1 (fake backend), switch the tests to `build_server(backend="fake")`.
- Use `TestModel` and `FunctionModel` for agent tests: scripted tool calls, an approval pause and resume, a long stream, a provider error.
- Provider adapters are tested against a local `httpx.MockTransport` server (OpenAI-compatible chat completions with tool calls, OpenRouter models list, a stub OAuth server for Codex).
- `make openapi` (or `uv run python -m app.export_openapi`) writes `docs/contracts/openapi.json`.

## Milestones and acceptance

| # | Deliverable | Done when |
|---|---|---|
| B0 | App skeleton, config, DB and migrations, crypto, auth endpoints, `/health`, `openapi.json` published (stub handlers for the rest) | Plan 01 can generate its client. Tests for auth and crypto pass. |
| B1 | Mailbox, Settings, Tools and Providers CRUD, model listing, provider test | All Contract B endpoints exist with real behavior, secrets never leak (test) |
| B2 | Agent and `/chat` streaming with fake tools and `TestModel`, conversation persistence, titles | Scripted run streams text and tool parts, history reloads as `UIMessage[]` |
| B3 | Approval flow and approval modes | `destructive_only` pauses `delete_messages`, approve resumes, deny reports to the model |
| B4 | OpenAI-compatible and OpenRouter end to end against mock servers (and a real key if available) | Provider tests and a real streamed run pass |
| B5 | Codex spike result, then Codex provider | Real login and a streamed tool-calling run, or the documented fallback |
| B6 | `/mcp`, SPA serving, proxy handling, hardening and docs | Plan 04 integration passes |

## Testing

pytest with an in-memory or temp-file SQLite. Required tests: encryption round trip, API never returns secrets, auth gate on every route, OAuth state validation and expiry, token refresh under concurrency, approval modes (parametrized by tool risk), history trimming, SPA fallback, redaction filter, proxy bypass for the EWS host.

## Risks

- **Pydantic AI and adapter API drift.** Wrap the adapter in `chat/streaming.py` so version changes are local.
- **Resuming approvals with persisted history** is the least-proven path (spike S2). If it's unstable, fall back to `approval_mode=off` plus a confirm-in-prompt convention, and tell plan 01.
- **SQLite and the event loop.** Use async sessions, short transactions and WAL. One writer is fine for one user.
- **Providers vary in tool-call quality.** Show the model name in errors so the user can switch.

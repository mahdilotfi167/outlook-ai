# Backend

Run the backend with synthetic mail using Python 3.13:

```sh
uv sync --project packages/backend --python 3.13
APP_DATA_DIR=./data OUTLOOK_TOOLS_BACKEND=fake uv run --project packages/backend uvicorn app.main:app
uv run --project packages/backend pytest packages/backend/tests
uv run --project packages/backend python -m app.export_openapi
```

Tests inject a model or HTTP transport, so they do not need an LLM account or Exchange.
Install with `--extra exchange` when the sibling `outlook-tools` package is complete.
The standalone backend lockfile is pinned with uv; the root workspace is owned by integration.

S2: persisted destructive approvals are exercised with SDK v6 and a fake MCP server, including approval and denial.

S1 fallback: Codex subscription access is disabled. The OAuth endpoints return `codex_disabled`
and `/api/health` reports `features.codex = false`. No real account or successful inference run
was available to validate the experimental OAuth and Responses API integration. The OpenRouter
and OpenAI-compatible providers are independent of Codex.

The [public CLI login implementation](https://github.com/openai/codex/blob/main/codex-rs/login/src/server.rs)
now builds its callback from `127.0.0.1`, with `1455` preferred and `1457` as a fallback. It also
distinguishes workspace entitlement errors from token-exchange failures. The CLI source alone does
not establish which model names a third-party client can use with a given account.

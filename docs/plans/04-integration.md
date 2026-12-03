# 04 — Integration, packaging and release

Read `00-shared-contracts.md` first. This plan owns the repo root, the Dockerfile, CI, the e2e tests and the merge order. It starts before the parallel work (Phase 0) and finishes after it.

## Phase 0 — scaffold and contract freeze (do first, about half a day, one agent)

Nothing else starts until this is merged.

1. Make the first git commit (the repo has none). Keep `.env`, `dump/`, `data/`, `reports/` out of git (check `.gitignore`).
2. Convert the root `pyproject.toml` into a uv workspace: members `packages/tools`, `packages/backend`. Move today's `exchangelib` dependency into `packages/tools`. Keep the existing scripts runnable through a `scripts` dependency group so `uv run python scripts/ews_connectivity_test.py` still works.
3. Create the empty skeletons: `packages/tools/pyproject.toml` + `src/outlook_tools/__init__.py`, `packages/backend/pyproject.toml` + `src/app/__init__.py`, and `web/` from the Vite React-TS template with pnpm. Each should install and run its empty test command.
4. Create `Makefile` targets that every plan uses (names fixed):
   `make setup`, `make dev-tools` (fake MCP server), `make dev-backend` (uvicorn with reload, fake tools, data in `./data`), `make dev-web` (Vite proxying `/api` to 8000), `make dev-web-mock`, `make openapi`, `make test`, `make lint`, `make build`, `make docker`.
5. Add a placeholder `Dockerfile` that builds and starts the empty backend, plus CI (`lint` + `test` per package, on every branch).
6. Freeze `docs/plans/00-shared-contracts.md`. Open the three branches and worktrees: `feat/tools`, `feat/backend`, `feat/web`. Tag `phase0`.

Exit check: a fresh clone runs `make setup && make test` green.

## Phase 1 — parallel work

Plans 01, 02, 03 run in parallel. Early milestones are on the critical path for the others:

```
T0 tools catalog   ─┐
B0 openapi.json    ─┼─▶ web can generate its client and align fixtures
T1 fake backend    ─┘─▶ backend switches from its stub tools to the real package
```

| Day-ish | Tools | Backend | Web |
|---|---|---|---|
| 1 | T0 | B0 (publish openapi) | W0 |
| 2–3 | T1 | B1 | W1 |
| 4–6 | T2 | B2, S2 spike | W2 |
| 7–9 | T3, T4 | B3, B4, S1 spike → B5 | W3 |
| 10–12 | T5 | B6 | W4 |

(Rough ordering, not an estimate of effort.)

Coordination rules:

- **Contract changes** go through one PR editing only `00-shared-contracts.md`, with the other plan owners as reviewers. Merge it to all three branches the same day.
- **Rebase on the integration branch** (`main`) at each milestone. Merge order is tools, then backend, then web, because later ones consume earlier ones.
- A plan never edits another plan's directories. A needed change is filed as a request in the PR description of the owning plan.
- Each milestone PR includes a short note: what changed, what the other plans must adapt to.

## Phase 2 — integration milestones

| # | Milestone | Done when |
|---|---|---|
| I1 | **Fake stack in the browser.** Backend runs with `OUTLOOK_TOOLS_BACKEND=fake` and the real `outlook_tools`. Web talks to it, not to MSW. A test provider (a local OpenAI-compatible stub or `FunctionModel`) answers. | Onboarding → chat → tool cards → approval → draft card works with scripted LLM output |
| I2 | **Real LLM.** Add a real OpenRouter or OpenAI-compatible provider through the UI against the fake mailbox. | A real model finds, reads and summarizes fake mail, creates a draft, and asks approval for a delete |
| I3 | **Real Exchange.** `EWS_*` or the UI Mailbox form pointed at the real server (via the dev machine on the internal network or VPN). | The live suite passes. Same chat scenarios work on real mail. **Sent Items unchanged** after the whole run. |
| I4 | **Docker.** The single image runs I1–I3 scenarios. | See "Container" below |
| I5 | **Codex provider** (if spike S1 succeeded) | Sign in with the paste-URL flow in the container, run a chat that calls tools |
| I6 | **Release candidate.** | Acceptance matrix below is fully ticked, docs written, tag `v0.1.0` |

## Container

One image, one process:

```dockerfile
# stage 1: web
FROM node:22-slim AS web
RUN corepack enable
WORKDIR /w
COPY web/ ./
RUN pnpm install --frozen-lockfile && pnpm build

# stage 2: python deps
FROM python:3.13-slim AS py
COPY --from=ghcr.io/astral-sh/uv:latest /uv /usr/local/bin/uv
WORKDIR /app
COPY pyproject.toml uv.lock ./
COPY packages ./packages
RUN uv sync --frozen --no-dev --no-editable

# stage 3: runtime
FROM python:3.13-slim
RUN useradd -u 10001 -m app && mkdir /data && chown app /data
COPY --from=py /app/.venv /app/.venv
COPY --from=web /w/dist /app/static
ENV PATH=/app/.venv/bin:$PATH APP_DATA_DIR=/data APP_STATIC_DIR=/app/static PYTHONUNBUFFERED=1
USER app
VOLUME /data
EXPOSE 8000
HEALTHCHECK CMD python -c "import urllib.request;urllib.request.urlopen('http://127.0.0.1:8000/api/health')"
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1"]
```

(Sketch. Adjust paths to the final layout and verify it builds.) Notes:

- `compose.yaml`: one service, `./data:/data`, `ports: 8000:8000`, optional `1455:1455` commented out, `env_file: .env`, `restart: unless-stopped`.
- The container must reach `email.bluteam.ir` (a private address) and the LLM endpoints. In Docker bridge mode that works when the host has the route or VPN. If the VPN is only on the host, use `network_mode: host` or route the VPN subnet into Docker. Document both.
- If LLM access needs a proxy, set `HTTPS_PROXY` and `NO_PROXY=email.bluteam.ir,172.16.0.0/12,localhost`.
- The image contains no secrets. The first-run flow sets the admin password and the UI collects mailbox and provider credentials, stored encrypted in `/data`. Back up `/data` including `secret.key`, or the stored credentials can't be decrypted.
- Image checks in CI: builds from a clean clone, starts, `/api/health` is OK, the SPA loads at `/`, runs as non-root, and contains no `.env`, `dump/` or `scripts/` content.

## End-to-end tests (`tests/e2e/`, Playwright)

Run against the built container with `OUTLOOK_TOOLS_BACKEND=fake` and a stub OpenAI-compatible LLM that returns scripted tool calls (a tiny server in `tests/e2e/stub_llm.py`):

1. First run: set the password, skip or complete the mailbox step, add the stub provider, land on Chat.
2. Ask "summarize my unread mail": streamed text, `list_messages` and `get_message` cards.
3. Ask for a reply draft: a draft card appears with "Saved to Drafts, not sent", and the fake mailbox's Drafts folder holds it (checked through the API).
4. Ask to delete messages: approval card appears, Deny leaves the mail in place, Approve moves it to Deleted Items.
5. Persian conversation renders right-to-left and survives reload.
6. Restart the container with the same volume: conversations, provider and mailbox settings persist, secrets still work.
7. Provider failure (stub returns 401): a clear error and the provider shows `needs_auth`.
8. Accessibility smoke with axe on the main routes.

A manual script `tests/e2e/LIVE.md` covers the real Exchange pass (I3) and the real Codex pass (I5), because they need real accounts.

## Acceptance matrix (MVP definition of done)

| Requirement | Evidence |
|---|---|
| Good-looking, user-friendly UI base | Design docs exist, screenshots of every screen in light/dark/RTL reviewed, axe clean, onboarding completed by someone who hasn't seen the app in under 5 minutes |
| Own LLM providers with authorization (Codex subscription, OpenRouter, custom OpenAI-compatible) | I2 passes for OpenRouter and custom endpoints. Codex either passes I5 or is shipped as disabled with a documented reason. |
| Chat with streamed messages and tool calls | e2e 2–4, with real LLM in I2 |
| Agent with all tools except send, drafts instead | Catalog has no send tool. The static send-proofing test is green. Sent Items unchanged after I3. e2e 3. |
| One container, serverless DB | `docker run` with one volume starts the full app. SQLite only. e2e 6. |
| Secrets safe | API tests show no secret in any response. `/data` DB has no plaintext secrets (test greps the SQLite file for a known test key). |

## Risk register

| Risk | Owner | Mitigation |
|---|---|---|
| Codex subscription endpoint unsupported, changed or against terms | backend | Spike S1 first, flag "Experimental", ship disabled if it fails. Decision on whether to ship it is the user's. |
| Approval resume with persisted history is flaky | backend | Spike S2. Fallback to `off` mode plus prompt-level confirmation. |
| Version drift between `pydantic-ai` and the `ai` SDK stream protocol | integration | Pin both, keep a recorded-stream contract test in web, upgrade them together |
| Live Exchange behaves differently than the fake | tools | Shared contract suite on both backends, live run at T2–T4 |
| An agent accidentally sends mail | tools | Send-proofing by construction, static test, Sent Items assertion in every live test, final manual check in I3 |
| Container can't reach Exchange or the LLM | integration | Networking notes above, a `/mailbox/test` and provider test that say which one failed |
| Merge conflicts between parallel branches | integration | Directory ownership, contract-only shared file, frequent rebases |
| Lockout of the AD account from retries | tools | Sticky `auth_failed`, no retry loops, documented in the UI error message |

## After the MVP (not in scope, listed so nobody builds it early)

Triage and digest workflows, search index, scheduled jobs, multi-user, send with approval, Outlook add-in, chat in Telegram or Slack.

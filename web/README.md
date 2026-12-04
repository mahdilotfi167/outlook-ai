# Web UI

The bilingual (English / Persian) single-page app for the Exchange mail
assistant. It runs end to end against mocks with no backend, and against the
FastAPI service from plan 02 in production.

## Run

```bash
cd web
pnpm install
pnpm dev:mock        # Vite + MSW; no backend needed
pnpm dev             # Vite with /api proxied to http://localhost:8000
```

`pnpm dev:mock` starts at <http://localhost:5173>. The mock seeds a connected
mailbox, a ready provider and five conversations. Sign-in uses any password in
the seeded state; the mock admin password is `password123`. To replay first-run
setup, run this in the browser console and reload:

```js
sessionStorage.setItem('__mock_mode', 'fresh')
```

The same call with `'ready'` restores the seeded state (it is also the default
for a new tab). The mock store is in memory and resets on a full reload, except
for the seed mode above.

## Scripts

| Command | Meaning |
|---|---|
| `pnpm dev:mock` | Vite dev server with MSW |
| `pnpm build` | Type-check and build `dist/` |
| `pnpm preview` | Serve the production build |
| `pnpm check` | typecheck, eslint, contrast, i18n and logical-CSS checks |
| `pnpm test` | Vitest unit tests |
| `pnpm test:e2e` | Playwright, axe, screenshots and no-external-request tests |
| `pnpm gen:api` | Replace `src/api/schema.d.ts` from `docs/contracts/openapi.json` |
| `pnpm check:contrast` | Token contrast for light, dark and a brand override |
| `pnpm check:i18n` | `en`/`fa` key parity and unused/missing keys |
| `pnpm check:logical-css` | Rejects physical margin/padding/border/inset utilities |

Playwright needs a Chromium build: `pnpm exec playwright install chromium`.
`pnpm test:e2e` builds with `VITE_MSW=true` and serves on port 4317.

## Stack and pins

- React 19, TypeScript strict, Vite 8, Tailwind v4 (CSS-variable tokens), Radix
  primitives restyled into `src/components/ui`, `lucide-react` only.
- `ai@6.0.342` and `@ai-sdk/react@3.0.345` (the `ai-v6` dist-tags). These must
  move together with the backend's Pydantic AI `sdk_version=6`; do not take
  `ai@latest`. W0 verified the pair against Pydantic AI's Vercel adapter docs,
  and `tests/e2e/chat.spec.ts` runs against a real recorded-shape stream.
- TanStack Query v5, `openapi-fetch`, React Router 7 (library mode), `i18next`,
  `react-hook-form` + `zod`, MSW 2, Vitest, Playwright + axe.
- Vazirmatn variable subsets are self-hosted in `src/assets/fonts` and declared
  in `src/styles/fonts.css`. The package CSS is not imported because current
  Chromium rejects its `format('woff2-variations')`; declaring `woff2` loads the
  same variable file reliably. No CDN or external request is made.

## Layout of the code

```
src/
  api/            generated OpenAPI schema, types, client, query hooks
  brand/          logo + the single --brand-* override layer
  components/     ui (Button, Postmark, Combobox, …) and layout (Shell, Rail, Settings)
  features/       auth, setup, chat, providers, mailbox, settings, tools
  i18n/           en.json, fa.json, typed keys, qps-rtl post-processor, fa.review.md
  lib/            Intl formatting, preferences, bidi, tool summaries, hooks
  mocks/          MSW REST store, synthetic 60-message/15-event fixtures, stream scenarios
  styles/         tokens, base, fonts
scripts/          contrast, i18n and logical-CSS gates
tests/unit        formatting, bidi, summaries and catalog parity
tests/e2e         setup, providers, chat, accessibility, network origin
```

## Chat stream scenarios

Type a prefix in the message to select a mock scenario:

| Prefix | Scenario |
|---|---|
| `/s1` | Plain streamed answer (English) |
| `/s2` | Long Persian answer with mixed English and numbers |
| `/s3` | Search, read, then a reply draft with the postmark |
| `/s4` | Delete requiring approval (approve) |
| `/s5` | The same approval (decline) |
| `/s6` | Tool error, then recovery |
| `/s7` | Mid-stream network failure |
| `/s8` | Provider `auth_failed` |
| `/s9` | Twelve tool calls in one turn (grouping) |
| `/s10` | Very long tool output (truncation) |
| `/s11` | Calendar events (Jalali when Persian is selected) |
| `/s12` | `model_no_tools` |

Without a prefix, a keyword heuristic picks a plausible scenario. The scenario
prefix is stripped from the conversation title.

## Design and accessibility

The committed direction, tokens and components are documented in
`DESIGN.md` at the repository root. The short version:

- Navy rail, cool paper canvas, one cancellation-ink blue for action/state.
- Vazirmatn throughout; tabular numerals in times, counts and tables.
- 36 px controls and rows, hairline rules, no decorative shadows.
- The postmark is the only expressive object: a draft says DRAFT · NOT SENT,
  and it is never used anywhere else except the setup completion screen.
- WCAG 2.2 AA: the Playwright axe suite runs every route in both themes and
  both languages with zero serious or critical findings.
- All layout is logical CSS; Persian mirrors the rail, composer, messages and
  postmark without duplicated components.

## Measured production budget

Production build, gzip: the entry (app + React + Router + Query + Radix) is
≈ 191 kB; the lazy chat chunk carrying the AI SDK, Markdown and chat components
is ≈ 98 kB; CSS is ≈ 10 kB. No font is larger than the three Vazirmatn subsets.
Mock mode adds a dynamic MSW chunk, which is not part of the production backend
build.

## Notes and limits

- `src/api/schema.d.ts` is generated from `docs/contracts/openapi.json` with
  `pnpm gen:api`. `src/api/types.ts` maps the generated schema names to the
  names screens use, so a contract refresh does not touch components. The chat
  request sends both `provider_id` and the backend's `providerId` spelling while
  the two documents settle.
- Codex subscription login is marked Experimental and hidden when
  `health.features.codex` is false. It uses the guided paste-URL flow.
- Message rendering never converts message content: only chrome uses the
  selected digits/calendar. Every Markdown block gets `dir="auto"`; emails,
  handles, ids and code are isolated LTR.
- Very long conversations render the newest 200 messages and page older ones in
  with “Load earlier messages”, so the DOM does not grow without bound.
- The mock's in-memory store is intentionally not persisted; seeded
  conversations and the full stream scenarios make reload demos repeatable.

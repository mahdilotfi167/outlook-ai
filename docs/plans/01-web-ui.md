# 01 — Web UI

Read `00-shared-contracts.md` and the root `PRODUCT.md` first. This plan owns `web/`. It is the main user interface: a calm, bilingual (English and Persian), mail-native app where the user connects a mailbox, connects an LLM provider and chats with an agent that can read, organize and draft but never send.

Mode: **Operate** (the user is in a task). Familiar patterns beat novelty. The visual world appears only through type, palette, density and one signature move.

## 1. Goal and non-goals

Deliver a polished SPA that works end to end against Contract B, and that is fully developable and demonstrable **with no backend** (mock mode).

Non-goals: rendering HTML mail, an inbox or folder browser, a search screen outside chat, multi-user screens, a native mobile app, a password-change screen, message editing.

## 2. Stack and pins

| Area | Choice |
|---|---|
| Build | Vite, React 19, TypeScript strict, pnpm |
| Styling | Tailwind v4 with CSS-variable tokens, shadcn/ui on Radix (copied into `components/ui`, then restyled to the tokens) |
| Icons | `lucide-react` only |
| Data | TanStack Query v5, `openapi-fetch` + `openapi-typescript` |
| Routing | React Router (library mode) |
| Chat | **`ai@6.0.x` and `@ai-sdk/react@3.0.x`** (npm dist-tag `ai-v6`) |
| i18n | `i18next` + `react-i18next`, `Intl` for dates and numbers |
| Markdown | `streamdown` if its bundle cost fits the budget in §13, else `react-markdown` + `remark-gfm` with per-block memoization |
| Forms | `react-hook-form` + `zod` |
| Toasts, palette | `sonner`, `cmdk` |
| Mocks | MSW |
| Tests | Vitest + Testing Library, Playwright + `@axe-core/playwright` |
| Font | `@fontsource-variable/vazirmatn` (Persian and Latin). System monospace for ids and code. |

**Version trap (important):** on npm today `ai@latest` is v7 and `@ai-sdk/react@latest` is v4, but Plan 02 streams with Pydantic AI's `sdk_version=6`. Install `ai@6` and `@ai-sdk/react@3`, pin them exactly, and upgrade them only together with the backend. In W0, confirm the pair against Pydantic AI's current docs (Context7 `/pydantic/pydantic-ai`, topic "Vercel AI adapter"), then confirm again against a real recorded stream in W5. All other versions were current when this was written. Re-check them in W0 and pin the resolved ones.

## 3. Process for the implementing agent (impeccable)

1. `PRODUCT.md` already exists at the repo root. Don't rewrite it. Run `.opencode/skills/impeccable/scripts/impeccable context` once.
2. Persist the **Direction contract** from §4.6 with `impeccable surface-brief write web/ <file>`, then read it back.
3. Read `reference/craft-floor.md` before the first UI edit.
4. Build to this spec. Operate surfaces are built in code, with no comp round.
5. Use `impeccable first-viewport` and `impeccable shot` for screenshots at 1440, 1024 and 390 px, in light, dark, LTR and RTL.
6. Run `impeccable detect --json` over the changed files once, at the end of each milestone from W2 on, and fix what it reports.
7. At W4, spawn `impeccable-finish-reviewer` with screenshots of every screen. At the end, spawn `impeccable-documenter` to write `DESIGN.md` and `.impeccable/design.json` from the built system. Don't write DESIGN.md earlier, by hand.

## 4. Visual system

### 4.1 World and its four contributions

The product's scene: one employee at a desk in a company office, in daylight, reading Persian and English mail for hours. Light is the default, dark follows the system. The surface's visual home is the **mailroom**: franking, cancellation ink, ruled forms. The world supplies only:

| Contribution | Rule |
|---|---|
| Type | One family, Vazirmatn, for Persian and Latin. Tabular numerals in every table, time and count. |
| Palette | A committed navy shell (the rail) holding the app, a cool paper ground, one cancellation-ink blue for action and state. Red, amber and green only for meaning. |
| Density | Compact, ruled and aligned. 36 px rows and controls, hairline borders instead of shadows, whitespace used for grouping. |
| Signature move | **The postmark** (§4.5). A drafted email carries a cancellation-style postmark reading DRAFT · NOT SENT. This is the one place the world is expressive. |

It never supplies layout, navigation or controls. Navigation is a standard left rail, forms are standard forms, and the chat is a standard chat.

Discipline borrowed from two rejected candidates, because the product needs it: **"a changed state stays lit until you've seen it"** (a pending approval stays marked, with a persistent banner, until answered) and **"show only the next decision"** (onboarding shows one step at a time).

### 4.2 Color tokens

All values are provisional until the Bluteam/Blubank palette is supplied. Components never use raw hex values. Branding is applied by overriding the `--brand-*` layer in `src/brand/brand.css` and by replacing `src/brand/logo.svg`. Contrast ratios below were computed, not estimated.

| Token | Light | Dark | Use |
|---|---|---|---|
| `--ground` | `#EDEFF3` | `#0B1220` | App background behind panels |
| `--surface` | `#FFFFFF` | `#121B2E` | Cards, chat canvas, inputs |
| `--surface-2` | `#F6F7F9` | `#0F1728` | Sub-panels, code, table stripes |
| `--border` | `#DDE1E9` | `#24304A` | Decorative hairlines |
| `--border-strong` | `#7A8498` | `#6C7894` | Input outlines, switch tracks (3.76 : 1 and 3.89 : 1 on surface) |
| `--ink` | `#121826` | `#E8ECF4` | Primary text (17.7 : 1, 14.5 : 1) |
| `--ink-2` | `#475066` | `#AAB4C8` | Secondary text (8.1 : 1, 8.2 : 1) |
| `--ink-3` | `#5C6680` | `#8693AC` | Tertiary text, placeholders. Light: 5.7 on surface, 5.0 on ground, 4.8 on accent-soft. Dark: 5.6 on surface, 6.1 on ground. Never smaller than 12 px. |
| `--accent` | `#1E4BB8` | `#3E6DE0` | Primary buttons and filled states. White text on it: 7.6 : 1 and 4.7 : 1. |
| `--accent-text` | `#1E4BB8` | `#8FB0FF` | Links, selected text, stamp ink (7.6 : 1, 8.0 : 1) |
| `--accent-soft` / `--accent-soft-ink` | `#E6ECFA` / `#173A8C` | `#1B2D57` / `#B9CCFF` | Selected rows, user message tint (8.8 : 1, 8.4 : 1) |
| `--danger` / `--danger-soft` | `#B42318` / `#FDECEA` | `#FF8A80` / `#3A1717` | Errors, destructive (5.8 : 1, 7.0 : 1 on soft) |
| `--warn` / `--warn-soft` | `#8A5300` / `#FFF3DB` | `#F2B960` / `#3A2A0B` | Approval needed, caution (5.8 : 1, 7.8 : 1) |
| `--ok` / `--ok-soft` | `#1B6B43` / `#E5F4EC` | `#6FD3A0` / `#12301F` | Connected, success (5.7 : 1, 7.8 : 1) |
| `--rail` | `#11213F` | `#070D19` | Navigation rail background |
| `--rail-active` | `#1C3157` | `#14213A` | Selected rail item |
| `--rail-ink` / `--rail-muted` | `#D5DDEE` / `#93A1BF` | `#C9D3E8` / `#8190AE` | Rail text (11.7 : 1 and 6.2 : 1 light, 12.9 : 1 and 6.1 : 1 dark) |
| `--rail-edge` | `#6C95F0` | `#8FB0FF` | Active item indicator, rail focus ring |

- Also measured: dark `--rail-active` `#14213A` carries `--rail-ink` at 10.7 : 1 and `--rail-muted` at 5.0 : 1, and `--rail-edge` on it at 7.5 : 1. Every text/ground pair in the table above was computed. Pairs not listed (for example a brand override) are covered by `check:contrast` in §13.
- Accent is used for: primary buttons, the current selection, links, focus rings, the stamp. Never for decoration or inactive states.
- Status is never color alone. Every status has an icon and a text label.
- `pnpm check:contrast` reads the token files for both themes, with and without the brand override, and fails the build when any text pair is below 4.5 : 1, any UI boundary is below 3 : 1 or any large text is below 3 : 1.

### 4.3 Typography

One family, Vazirmatn, variable weight 400–700. No display face. Fixed rem scale, no fluid sizes.

| Role | Size / line height | Weight | Use |
|---|---|---|---|
| `caption` | 12 / 18 | 500 | Timestamps, badges, hints |
| `label` | 13 / 20 | 500 | Form labels, table headers, tool-card meta |
| `ui` | 14 / 22 | 400 | Buttons, rail, forms, tool rows |
| `chat` | 16 / 28 | 400 | Message text. Persian line height stays at 28. |
| `h3` | 18 / 26 | 600 | Card and section titles |
| `h2` | 22 / 30 | 600 | Page titles |
| `h1` | 28 / 38 | 600 | Onboarding and empty-state headline |
| `mono` | 13 / 20 | 400 | Handles, ids, JSON, code (system monospace) |

- Measure: chat prose 72 characters maximum (about 46 rem). Forms 36 rem maximum. Tables and rows have no cap.
- Persian text never uses letter-spacing, italics, uppercase or small caps. Latin uppercase labels (such as the stamp) are the only tracking exception, and only in Latin.
- Numbers in chrome (counts, times, dates) go through one `format.ts` using `Intl`. Defaults: English UI uses Latin digits and the Gregorian calendar, Persian UI uses Persian digits and the Jalali calendar (`fa-IR-u-ca-persian-nu-arabext`). The user can override both in Appearance. **Message content is never converted.**
- Verify in W0 how Vazirmatn renders ASCII digits and Persian digits in the installed build. Don't assume.

### 4.4 Shape, spacing, motion

- Spacing scale 4, 8, 12, 16, 24, 32, 48. Rail and panels use 12 or 16 inner padding.
- Radius: controls 6, cards 10, sheets and popovers 12, chips and avatars full.
- Elevation: none on flat surfaces. Popovers and the command palette use one shadow, `0 8px 24px rgb(17 24 38 / 0.14)`.
- Focus: 2 px `--accent-text` outline with 2 px offset, never removed. On the rail it uses `--rail-edge` with a 1 px `--rail` inner gap.
- Motion tokens: `--dur-fast` 120 ms, `--dur` 180 ms, `--dur-slow` 240 ms, easing `cubic-bezier(0.2, 0, 0, 1)`. Allowed motion: popover and sheet in and out, tool-card expand, streaming caret, spinner, the stamp press, toast. No page-load choreography. `prefers-reduced-motion: reduce` removes everything except opacity changes under 120 ms and spinners are replaced by a static icon with a "working" label.

### 4.5 Signature move: the postmark

A draft is the one thing the agent produces that the user must finish elsewhere. It is marked like cancelled mail.

**Large postmark (draft card, 88 × 88 px, SVG, no external assets):**

- Outer ring 2.5 px, inner ring 1 px, 5 px apart, in `--stamp-ink` (`--accent-text` at 90% opacity).
- Inside, three rows: the label `DRAFT` (caption, uppercase, 0.14 em tracking, Latin) or `پیش‌نویس` (Persian, no tracking), a hairline rule, the stamp date from the tool result (`3 DEC` or `۱۲ آذر`, calendar by setting), the time (`14:32`, tabular), another rule, and `NOT SENT` or `ارسال نشده`.
- Four wavy cancellation lines, 1.5 px, 56 px long, run from the ring toward the inline end of the card (to the right in LTR, to the left in RTL).
- Rotation −6° in LTR, +6° in RTL. Straight text only, no text on a circular path, because shaping Persian along a curve is unreliable.
- `role="img"` with `aria-label="Draft, not sent, 3 December, 14:32"`, localized. The wavy lines are `aria-hidden`.
- Press animation once, when the card first appears during live streaming only: scale 1.08 to 1, opacity 0 to 1, 180 ms. No animation when loading history, and none under reduced motion.
- Forced-colors mode: use `CanvasText`.

**Small postmark (28 px)** marks the outcome of an approval: ring with a check (Approved) or a cross (Declined), the time beside it. Used on the collapsed approval row only.

**Also used on the onboarding completion screen** (ring with the localized "Ready" and today's date). Nowhere else. No stamp textures, torn edges, paper grain or envelope decoration anywhere in the app.

### 4.6 Direction contract (persist with `surface-brief write` in W0)

> **THESIS.** A bilingual, calm mail assistant whose chat shows every action the agent takes, and whose one memorable object is the postmark on a draft that says nothing was sent. It refuses the generic AI-chat arrangement: a bare centered column of bubbles with tool calls hidden.
> **OWN-WORLD.** Navy mailroom rail, cool paper canvas, cancellation-ink blue used for action and state only. Hairline rules, 36 px rows, Vazirmatn throughout with tabular numerals. Flat, no shadows except popovers. Red, amber, green only for meaning.
> **STORY.** The user understands within a minute what is connected (mailbox, model), trusts what the agent did because each tool call is a legible row, approves risky actions inline, and can see at a glance that drafts were saved but never sent.
> **FIRST VIEWPORT.** Rail on the inline start (navy, 264 px): brand slot, New chat, grouped conversations, setup checklist, settings, status. Main: 56 px header (title, model picker, mailbox status), a 72-character chat column with the headline "What can I do with your mail?" and four suggestion chips, composer docked at the bottom. In an active chat the first tool card and the postmarked draft card are visible without scrolling.
> **FORM.** Assigned direction: the postmark and cancellation-ink tradition of mailrooms (position 7 on the grounded list), seed:273a60674a1652dc. World lends type, palette, density and the postmark only.
> **FINISH.** Unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance.

## 5. Internationalization and RTL

- **Languages:** English (`en`, LTR) and Persian (`fa`, RTL), with a switch in the rail footer, the login screen and Appearance. The default comes from `navigator.language` (a `fa*` language selects Persian). The choice is stored in `localStorage` (`ui.lang`) and sets `<html lang dir>` immediately, before the first paint.
- **Catalogs:** `src/i18n/en.json`, `src/i18n/fa.json`, namespaced by feature. No string concatenation, use interpolation and plural keys. A test fails when the key sets differ. Keys are typed.
- **Backend errors** are localized by `error.code`, `mailbox.code` and `provider.code`. The English `message` is shown only as secondary, collapsible "Technical detail".
- **Copy quality:** the implementing agent writes both catalogs. Persian strings that were machine-drafted are marked in a `fa.review.md` list, and the user reviews them before release.
- **Logical CSS only.** Use `ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`, `text-start`, `border-s`, `rounded-s`, and so on. An ESLint rule (or a CI grep) forbids `ml-`, `mr-`, `pl-`, `pr-`, `left-`, `right-`, `text-left`, `text-right`, `rounded-l`, `rounded-r`, `border-l`, `border-r` outside a short allowlist of files with a comment explaining why.
- **Mirroring:** the whole layout mirrors. In Persian the rail is on the right, the composer's submit button sits at the inline end (left side), the user's messages align to the inline end (left side), and the active-item bar is on the right edge of the rail item. Radix components receive `dir` through `DirectionProvider`.
- **Icons:** direction-implying icons (chevrons, arrows, "back", the reply arrow) flip with `rtl:-scale-x-100`. Icons that don't imply direction (check, search, trash, mail) don't.
- **Content direction (bidi), the part that breaks most often:**
  - Every user message, assistant block (paragraph, list item, heading, table cell) and tool-row text uses `dir="auto"`. For Markdown, a rehype step adds `dir="auto"` to each block.
  - Email addresses, URLs, ids, file names, folder paths, numbers with units and code are wrapped in `<bdi>` (or `unicode-bidi: isolate`) and are LTR.
  - Code blocks and JSON are always `dir="ltr"` and scroll horizontally.
  - The composer is `dir="auto"`, so its alignment follows the first strong character.
  - List rows use `unicode-bidi: plaintext` on the subject and sender cells.
- **Pseudo-locale test:** a `qps-rtl` mode (wraps strings in marks and lengthens them by about 40%) is used in Playwright to check overflow. Persian strings are often longer or shorter than English, so no fixed-width labels.

## 6. Application shell and layout

### 6.1 Routes

| Path | Screen | Guard |
|---|---|---|
| `/setup` | First-run wizard | Only when `setup_required` |
| `/login` | Login | When not authenticated |
| `/` | New chat (empty state) | Authenticated |
| `/c/:id` | Conversation | Authenticated |
| `/settings/providers` | Provider list | Authenticated |
| `/settings/providers/new` | Choose provider type | |
| `/settings/providers/new/:kind` | Add form for `openai-compatible`, `openrouter`, `codex` | |
| `/settings/providers/:id` | Edit provider | |
| `/settings/mailbox` | Mailbox | |
| `/settings/agent` | Agent behavior | |
| `/settings/tools` | Tools | |
| `/settings/appearance` | Language, theme, formats | |
| `*` | Not found (with a link home) | |

Guards read `GET /auth/me`. A 401 anywhere redirects to `/login?next=…` and keeps the draft message in `sessionStorage`. No modals for forms: setup flows are pages, destructive confirmations are inline popovers.

### 6.2 Shell and breakpoints

```
LTR, ≥ 1280 px                                         RTL mirrors this left-to-right
┌──────────────┬───────────────────────────────────────────────────────────┐
│ RAIL 264     │ HEADER 56: [title ✎]            [model ▾] [● mailbox]     │
│  brand       ├───────────────────────────────────────────────────────────┤
│  + New chat  │                                                           │
│  search      │              CHAT COLUMN (max 72ch, centered)             │
│  ─────────   │                                                           │
│  Today       │                                                           │
│   chat…      │                                                           │
│  Yesterday   │  ┌ approval banner (only when waiting) ──────────────┐    │
│   chat…      │  ┌ composer ─────────────────────────────────────┐   │    │
│  ─────────   │  │ Ask about your mail…                      [↑] │   │    │
│  Setup 2/3   │  └───────────────────────────────────────────────┘   │    │
│  ⚙ Settings  │       The assistant can't send email. It saves drafts. │    │
│  EN | فا ◐   │                                                           │
└──────────────┴───────────────────────────────────────────────────────────┘
```

| Width | Behavior |
|---|---|
| ≥ 1280 | Rail expanded (264 px). Chat column centered. |
| 1024–1279 | Rail collapsed to 64 px icons with tooltips. Expand with the toggle. |
| 768–1023 | Rail is an overlay sheet opened from a header button. Chat column fills the width with 16 px gutters. |
| < 768 | Same as above. Composer docks above the safe area. The model picker moves into the header overflow. Settings forms stack. This is "usable", not designed as a phone app. |

The chat header and composer are `position: sticky` inside the main scroll container. The page itself never scrolls horizontally. Only the message list scrolls.

### 6.3 Rail (navy, `--rail`)

Order, top to bottom: brand slot (logo 28 px plus name from `brand.ts`), **New chat** (primary-on-rail button, 36 px), conversation search, conversation groups (scrollable), setup checklist (only until complete), Settings link, footer row with language switch, theme switch and logout.

- Conversation item: 36 px, one line, title truncated with `dir="auto"`, hover reveals a `⋯` menu (Rename, Delete). The current item has `--rail-active` background and a 3 px `--rail-edge` bar on the inline start side. Groups: Today, Yesterday, Previous 7 days, Older.
- Rename is inline (the title becomes an input, Enter saves, Esc cancels). Delete opens an inline popover: "Delete this chat? This can't be undone." with Delete (danger) and Cancel.
- Collapsed rail (64 px): icons only, tooltips on hover and focus, conversation list hidden behind the search icon (opens the command palette).
- Setup checklist card: "Finish setup · 2 of 3", the first undone step as a link ("Connect a mailbox").

### 6.4 Header

Title (click to rename, `dir="auto"`, truncates), model picker, mailbox status chip.

- **Model picker:** a combobox button reading `Provider · model`. Opens a popover with providers as groups and models as options (searchable). A provider with `needs_auth` or `error` shows a status dot and a "Fix" link instead of models. The selection is saved on the conversation and applies from the next message.
- **Mailbox status chip:** dot plus short label. Green "Connected", gray "Not tested", red "Problem". Click goes to Settings → Mailbox. The tooltip shows the localized code message.

## 7. Screens

### 7.1 Setup wizard (`/setup`)

A single column, 480 px, centered on `--ground`, with a 3-segment progress line and **one step visible at a time** (the next decision only). Each step has Back and Continue. Steps 2 and 3 have "Skip for now".

1. **Welcome and password.** Headline "Set up your assistant". Short line "It connects to your Exchange mailbox and to an AI model you choose. It can read and organize mail, and it saves replies as drafts. It can't send email." Fields: new password (min 10 characters, show/hide, strength hint as text, not color), confirm password. "Continue".
2. **Mailbox.** The form from §7.6, prefilled from `GET /mailbox` (so `EWS_*` defaults show). "Test connection" runs inline. A pass shows the mailbox display name and folder count. Continue is enabled after a pass or Skip.
3. **Model provider.** Three radio cards (OpenAI-compatible, OpenRouter, Codex subscription [Experimental]). Choosing one reveals its form inline (same component as §7.5). "Test" and "Save".
4. **Done.** The large postmark with "READY"/"آماده" and today's date, the headline "You're all set", a summary of what is connected (or "not connected yet" with links), and the button "Start chatting".

Edge cases: if the page is reloaded mid-way, resume at the first incomplete step (derived from server state). If the backend already has an admin password, `/setup` redirects to `/login`.

### 7.2 Login (`/login`)

Same centered layout. Brand slot, "Sign in", one password field (`autocomplete="current-password"`, show/hide), "Sign in", language switch in the corner. Wrong password: inline error, field keeps focus. 429: "Too many attempts. Try again in a minute." No "forgot password" (document the reset: delete the admin row via a CLI command, owned by plan 02).

### 7.3 Chat (`/` and `/c/:id`)

**Empty state** (`/`): vertically centered in the chat column: headline `h1` "What can I do with your mail?" (fa: "با ایمیل‌هایتان چه کاری انجام دهم؟"), one line of context, four suggestion chips in a 2 × 2 grid (a single column below 640 px), then the composer. Chips fill the composer and don't submit. If the mailbox or a provider is missing, the chips are replaced by the setup banner in §7.3.5 and the composer is disabled with the reason as its placeholder.

**Active chat:** messages in a column, newest at the bottom.

#### 7.3.1 Messages

- **User message:** aligned to the inline end, `--accent-soft` background with `--accent-soft-ink` text, radius 10 (squared at the corner nearest the avatar side), max width 85%, `dir="auto"`. No avatar. Timestamp on hover and focus.
- **Assistant message:** full column width, no bubble, `chat` size. A 24 px assistant glyph (brand mark) at the inline start of the first block only. Markdown: paragraphs, lists, bold, links (open in a new tab with `rel="noopener noreferrer"`, and an external-link icon), tables (horizontally scrollable wrapper), inline code, fenced code with a copy button and no syntax highlighting. Headings are capped at `h3` visual size inside messages. Images and raw HTML in Markdown are not rendered.
- **Parts order** follows the stream: text, tool cards, text. Consecutive tool cards in one turn sit tightly (4 px gap) as a single "action list".
- **Message actions** (appear on hover and on focus-within, always visible on touch): Copy, and Retry on the last assistant message.
- **Working indicator:** while streaming, a line under the last block shows a small accent dot and the current activity: "Thinking…" or, while a tool runs, its running title ("Searching mail…"). Reduced motion: a static dot.
- **Streaming text** is appended without re-laying out earlier blocks (block-level memoization). The streaming caret is a 2 px bar at the end of the text, hidden under reduced motion.
- **Scroll:** stick to the bottom while within 80 px of it. If the user scrolls up, stop following and show a "Jump to latest" pill (with an unread-chunk dot) centered above the composer.
- **Long conversations:** render all parts, but virtualize past about 200 message items.

#### 7.3.2 Composer

- A rounded container (radius 10, 1 px `--border-strong`, accent focus ring) holding an auto-growing textarea (1 to 8 lines, then scrolls) and a 36 px round primary button at the inline end.
- Placeholder "Ask about your mail…" (fa: "درباره‌ی ایمیل‌هایتان بپرسید…").
- **Enter** submits and **Shift+Enter** adds a newline by default. Appearance can switch this to **Ctrl/Cmd+Enter** submits. Enter never submits during IME composition (`isComposing`).
- While streaming, the submit button becomes **Stop** (square icon). Esc in the composer also stops. Stopping keeps the partial text and marks the message "Stopped".
- The button's accessible name is "Message the assistant", never "Send", to avoid confusion with sending email.
- A single quiet line below the composer, always visible: "The assistant can't send email. It saves drafts for you to review." (fa: "دستیار نمی‌تواند ایمیل ارسال کند. فقط پیش‌نویس ذخیره می‌کند.")
- Disabled states, each with its own placeholder: no provider ("Add a model provider to start"), pending approval ("Waiting for your approval above"), and while offline.
- Draft text is kept per conversation in memory and survives navigation inside the app.

#### 7.3.3 Tool cards

A tool part renders as a row card (`--surface`, 1 px `--border`, radius 10). Anatomy, inline start to end:

```
[icon tile 28] Title (ui, 600)  ·  one-line argument summary (ink-2, truncates)        [status] [chevron]
```

- The icon tile is 28 px, radius 6. Color by risk: read uses `--surface-2` with `--ink-2`, write uses `--accent-soft`, destructive uses `--danger-soft`. The risk is also written as text in the expanded view, never color alone.
- Titles come from `tools.<name>.title`, with a generic fallback "Used {{name}}". The summary is built by a per-tool function (§7.3.6) from the input, always plain language, e.g. `Inbox · unread · last 7 days`.
- **Status:**
  | Part state | Display |
  |---|---|
  | `input-streaming`, `input-available` | Spinner and running title ("Searching mail…"). The arguments show as they arrive. |
  | `approval-requested` | Becomes the approval card (§7.3.4) |
  | `approval-responded` | Spinner (approved) |
  | `output-available` | Check, the one-line result summary ("20 messages"), duration in `caption` tabular |
  | `output-error` | Danger icon and the error text. Expanded by default. |
  | `output-denied` | "You declined this" with the small postmark |
- **Expand** (click or Enter or Space on the header, `aria-expanded`): shows a rich result (if the registry has one, see below), then "Input" and "Output" JSON blocks (mono, `dir="ltr"`, max height 320 px with scroll, copy buttons, output truncated at 20 kB with "Show all").
- **Default expansion:** results render collapsed except where the rich renderer is the point of the answer: drafts (always expanded), `get_message` (collapsed), errors (expanded).
- **Grouping:** when a turn finishes with 3 or more tool cards in a row, they collapse into one summary row "Used 5 tools" with a chevron (expand to see them). While streaming they stay expanded. A group that contains an error, a denial or a draft stays expanded.

#### 7.3.4 Approval card

Shown when a tool part is in `approval-requested`.

```
┌─ warn-soft, 3 px warn bar on the inline start ─────────────────────────────────┐
│ ⏸  Needs your approval                                                         │
│    Move 3 messages to Deleted Items                      (plain-language title) │
│    ▸ "Q3 invoice reminder" — Ali Rezaei, 2 Dec                                 │
│    ▸ "Re: contract draft" — Sara Karimi, 1 Dec         (affected items, ≤ 5)   │
│    ▸ and 1 more                                                                │
│    Risk: changes your mailbox · you can restore from Deleted Items             │
│                                           [ Decline ]  [ Approve ]             │
└────────────────────────────────────────────────────────────────────────────────┘
```

- Plain-language title from the same per-tool summary function, using present-tense verbs. Affected items are resolved by matching handles against earlier tool outputs in this conversation. An unmatched handle shows as `Message m_k3f9…` in mono.
- **"Show technical detail"** reveals the raw arguments.
- **Approve** is primary. **Decline** is a secondary button, never styled as an error. Neither is focused automatically, so an accidental Enter can't approve.
- The card stays **lit** (warn tint and bar) until answered. While any approval is pending: the composer is disabled, and a sticky banner above it reads "1 action is waiting for your approval · Review" (Review scrolls to the card and moves focus to its title). The card announces itself via `role="alert"` once.
- After an answer, the card collapses to one row with the small postmark ("Approved · 14:32" or "Declined · 14:32") and the tool card continues as usual.
- The approval policy (which tools ask) comes from Settings → Agent. The UI never decides it.

#### 7.3.5 Setup banner (in chat)

When no provider is ready, or the mailbox is not configured, a `--warn-soft` banner sits above the composer: one line plus one button each ("Add a model provider", "Connect your mailbox"). When the mailbox status is `error`, the banner shows the localized problem and "Fix". When a provider turns `needs_auth` mid-conversation, the failed turn shows the inline error block (§7.3.7) with "Sign in again".

#### 7.3.6 Result renderers (registry keyed by tool name, generic JSON fallback)

Shapes follow `docs/contracts/tools.json` from plan 03. Until it exists, the mocks use the shapes below and carry `// align with tools.json`.

| Tool | Running title | Argument summary | Rich renderer |
|---|---|---|---|
| `list_messages`, `search_messages`, `get_thread` | Searching mail… / Reading thread… | folder, filters, query | **Message rows** (below) |
| `get_message` | Reading message… | subject if known, else handle | **Message card**: header block (From, To, Cc, Date, Subject), text body clamped to 12 lines with "Show more", attachment chips |
| `list_attachments`, `read_attachment` | Checking attachment… | file name | Name, type, size chips. Extracted text clamped like a message body. |
| `list_folders` | Listing folders… | none | Indented tree with unread and total counts, tabular |
| `get_mailbox_info` | Checking mailbox… | none | Key-value list |
| `list_events`, `get_event`, `create_event`, `update_event` | Checking calendar… / Creating event… | date range or title | **Event cards**: date block (day, month), title, time range, location. Persian shows the Jalali date when that is the display calendar. |
| `get_availability`, `search_contacts`, `resolve_name`, `get_inbox_rules`, `get_out_of_office` | Looking up… | query | Compact key-value or list, JSON fallback |
| `mark_read`, `set_flag`, `set_categories`, `move_messages`, `create_folder` | Updating messages… | count and target | One-line confirmation with counts, "N changed, M failed" |
| `delete_messages`, `delete_folder`, `delete_event` | Moving to Deleted Items… | count | One-line confirmation. Always approval-gated by default. |
| `create_draft`, `create_reply_draft`, `update_draft` | Writing draft… | To and subject | **Draft card** (below) |

**Message rows** (compact table-like list, 36 px rows, max 8 shown then "Show N more"): unread dot (6 px, accent) · sender (600 if unread) · subject (truncates) · attachment icon · category chips (max 2, then `+n`) · flag icon · date (relative today, absolute otherwise, full date in `title` and `aria-label`). Rows are not links in the MVP. At narrow width, the sender and subject stack in two lines and the date moves to the first line's end.

Expected `MessageSummary` fields: `handle, subject, from{name,email}, received, is_read, flag, categories[], has_attachments, importance, preview?, folder?`.

**Draft card** (always expanded, the product's most important result):

```
┌ surface, 1 px border ─────────────────────────────────────────────────────────┐
│ ✎ Draft reply                                    ╭──────╮                        │
│ To     Ali Rezaei <ali@…>                         │ DRAFT│ ≈≈≈≈                  │
│ Cc     —                                          │ 3 DEC│ ≈≈≈≈   (postmark,     │
│ Subject  Re: Q3 invoice                           │ 14:32│ ≈≈≈≈    §4.5)         │
│ ───────────────────────────────────────           │NOT SENT                     │
│ Hello Ali, thanks for the reminder. I'll         ╰──────╯                        │
│ confirm the amount by Thursday …  (clamped 6 lines, "Show full draft")           │
│ ───────────────────────────────────────                                          │
│ Saved to your Drafts folder. Open Outlook to review and send it.                 │
│ [ Copy text ]  [ Open Drafts in Outlook Web ↗ ]                                  │
└───────────────────────────────────────────────────────────────────────────────┘
```

- Fields use `dir="auto"` per line. Recipients are `<bdi>`. The "Open Drafts" link is `https://<mailbox.server>/owa/#path=/mail/drafts` and appears only when the mailbox server is known.
- `update_draft` shows the same card with the label "Draft updated". A `create_reply_draft` forward shows "Forward draft".
- The card never contains a button or wording that suggests sending. The word "send" appears only in "…review and send it", spoken to the user.

#### 7.3.7 Errors in the chat stream

An inline error block replaces the missing part of the assistant turn (kept text stays):

| Situation | Message (en) | Actions |
|---|---|---|
| Provider auth failed (`auth_failed`) | "{{provider}} rejected the credentials." | Sign in again (goes to the provider), Retry |
| Rate limited | "{{provider}} is rate limiting requests. Try again in a moment." | Retry |
| Model has no tool support (`model_no_tools`) | "{{model}} can't use tools, so it can't work with your mailbox. Choose another model." | Choose model |
| Network or server drop | "The connection was interrupted." | Retry |
| Mailbox not configured / unreachable | "Your mailbox isn't reachable." | Fix mailbox |
| Anything else | "Something went wrong." with Technical detail (collapsible) | Retry |

Retry re-sends the last user message with no duplicate user turn. Errors are never only a toast.

### 7.4 Settings layout

A two-pane layout inside the shell: a 220 px settings nav (Providers, Mailbox, Agent, Tools, Appearance) and a content area, max 720 px wide. Under 1024 px the nav becomes a horizontal scroller at the top. Each page has an `h2`, one line of purpose, then sections separated by hairlines. Saves are explicit (a sticky footer with "Save" and "Discard" appears only when the form is dirty). Unsaved changes prompt on navigation with an inline banner, not a modal.

### 7.5 Providers

**List** (`/settings/providers`): one card per provider: name (h3), kind badge, status badge, account label or base URL host, default model, and actions (Test, Edit, Delete). Statuses: Ready (green), Needs sign-in (amber), Problem (red) with the localized `detail`. The empty state says what a provider is and shows the three "Add" cards. A "Set as default" action marks the default provider.

**Add — choose type** (`/new`): three large radio-style cards: *OpenAI-compatible* ("Any server that speaks the OpenAI API, such as a local model or a company gateway"), *OpenRouter* ("One key, many models"), *OpenAI Codex subscription* with an **Experimental** badge ("Use your ChatGPT plan. Unofficial, may stop working"). The Codex card is hidden when `health.features.codex` is false.

**OpenAI-compatible form:** Name, Base URL (validated as http or https, helper "Usually ends with /v1"), API key (optional, password field with reveal, "Paste" convenience), Default model (combobox, **Load models** fetches `/models`, on failure falls back to free text with a note). Buttons: "Test connection" and "Save". The test runs against the saved provider, so Save first and then test, in one flow (the form saves, tests, then shows the result under the buttons). A plain-HTTP base URL to a non-local host shows a warning: "Your API key and mail content will travel unencrypted."

**OpenRouter form:** API key, then a searchable model list (id, context window when known). Same Save and Test.

**Codex form** (a guided, in-page vertical stepper, 3 steps, one active at a time):

1. *Sign in.* Explains in one sentence that you sign in on OpenAI's site. Button "Open sign-in" (opens `auth_url` in a new tab) and a copy-link button. Marked **Experimental** with a short, honest note: "This uses the same sign-in as the Codex CLI. It isn't an official integration."
2. *Copy the address.* "After you sign in, your browser goes to a page that won't load (it starts with `http://localhost:1455`). That's expected. Copy the full address from the address bar." With a small labeled illustration of the address bar (inline SVG, no screenshot).
3. *Paste it here.* A single input plus "Finish". On success: a success banner with the account label ("Signed in as ali@…") and the model combobox. Errors by code: wrong `state`, expired (10 minutes), invalid URL, token exchange failed, each with a specific fix. A "Start over" link restarts step 1.

Edit page: same form with the secret masked (`••••••••`, "Replace key"). Delete uses an inline confirm popover.

### 7.6 Mailbox (`/settings/mailbox`)

Fields: Server (`email.bluteam.ir`, helper "The Exchange server's hostname"), Email address, Username (helper "Your email address, or DOMAIN\username"), Password (write-only: shows `••••••••` and "Change" when `has_password`), and an **Advanced** disclosure: Sign-in method (NTLM default, Basic), Time zone (searchable `Intl.supportedValuesOf('timeZone')`, default `Asia/Tehran`), Verify the server certificate (on by default, turning it off shows a warning banner).

**Test connection** result panel, by `mailbox.code`:

| Code | Panel | Message (en) |
|---|---|---|
| `ok` | success | "Connected as {{name}}. {{n}} folders found." |
| `auth_failed` | error | "Exchange rejected the username or password. We stopped after one attempt so your account doesn't get locked. Check the details and try again." |
| `unreachable` | error | "Can't reach {{host}}. Check that you're on the company network or VPN." |
| `tls` | error | "The server's certificate isn't trusted by this app." |
| `throttled` | warn | "Exchange is limiting requests. Wait a minute and try again." |
| `not_configured` | info | "Enter the mailbox details first." |
| `unknown` | error | "Something went wrong." with Technical detail |

After `auth_failed`, the Test button is disabled until a field changes, so it can't be pressed repeatedly. A short privacy note sits beside the password: "Stored encrypted on this server. Never sent to the AI provider."

### 7.7 Agent (`/settings/agent`)

- **Default model:** provider select plus model combobox.
- **Ask before…** (three radio cards, each with a one-line consequence): *Deleting (recommended)*, *Any change to my mailbox*, *Nothing (not recommended)*. Choosing the last one shows an inline warning: "The assistant will move and delete mail without asking. It still can't send email."
- **About you and how to answer:** a textarea, 2000-character counter, placeholder with an example in the current language. Helper: "Included with every conversation. Don't put passwords here."
- **Time zone** for "today" and "tomorrow" (defaults to the mailbox time zone).

### 7.8 Tools (`/settings/tools`)

A table: icon, name (mono), title, **risk badge** (Read, Change, Delete, each with icon and text), and an enable switch. Filters: All, Read, Change, Delete. A header note: "No tool can send email." (shown as a quiet success banner with a check). Disabling a tool takes effect on the next message. A "Reset to defaults" link. Search by name. Switch rows are real `<label>` rows (the whole row toggles).

### 7.9 Appearance (`/settings/appearance`)

Segmented controls: **Language** (English, فارسی), **Theme** (System, Light, Dark), **Calendar** (Gregorian, Jalali), **Numerals** (Latin, Persian), **Send with** (Enter, Ctrl/Cmd+Enter). A live preview line shows a sample date and number in the chosen format. All stored in `localStorage`. Also an "About" block with the app version (from `/health`), and the safety statement.

### 7.10 Other states

- **Not found:** `h2` "Page not found", a link to Chat.
- **App server unreachable:** a full-width banner "Can't reach the app server. Retrying…" with a manual "Retry now"; queries retry with backoff.
- **Session expired:** redirect to Login with the message "You were signed out."
- **First paint:** the shell renders from cache. Lists show skeleton rows (not spinners). Buttons show a spinner replacing the icon and keep their width.

## 8. Component inventory

Every interactive component implements default, hover, focus-visible, active, disabled, loading (where it triggers async work) and error (where it takes input). One shared set, no per-screen variants.

| Component | Variants / notes |
|---|---|
| `Button` | primary, secondary, ghost, danger, rail (on navy). Sizes sm 32, md 36 (default), lg 44 for touch. Icon-only needs `aria-label`. |
| `Input`, `PasswordInput`, `Textarea` | Label always visible above, helper below, error replaces helper with an icon and text. `PasswordInput` has a reveal toggle with `aria-pressed`. |
| `Combobox` | Searchable, free-text fallback, async loading and error rows |
| `Select`, `Switch`, `RadioCard`, `Segmented` | Radix-based, keyboard and RTL aware |
| `Badge` | neutral, accent, ok, warn, danger, experimental. Always icon plus text. |
| `Banner` | info, warn, error, success. Icon, text, optional action. `role="status"` or `role="alert"` by severity. |
| `Toast` | `sonner`, bottom inline-end, 5 s, never the only carrier of an error |
| `Popover`, `Tooltip` | Tooltips open on hover and focus. They never hold essential information. |
| `Sheet` | Mobile rail and tablet overlays. Focus trapped, Esc closes. |
| `Skeleton`, `Spinner`, `EmptyState` | Empty states say what the thing is and what to do next |
| `Stepper` | Setup progress line and the Codex vertical stepper |
| `CodeBlock`, `JsonView` | mono, `dir="ltr"`, copy, truncation, horizontal scroll |
| `Postmark` | large (88) and small (28), props: `kind` (`draft`, `approved`, `declined`, `ready`), `date` |
| `StatusDot` | Always paired with text |
| `ConversationItem`, `ModelPicker`, `Composer`, `MessageList`, `ToolCard`, `ApprovalCard`, `DraftCard`, `MessageRows`, `EventCard`, `FolderTree` | Feature components, composed from the above |

## 9. Accessibility (WCAG 2.2 AA is the bar)

- Landmarks: skip link to `main`, `nav` for the rail, `main` for the content, `aside` for nothing. One `h1` per route (visually hidden in chat).
- **The message list is `role="log"`**, with `aria-live="off"` while a response streams (announcing every token is unusable). A separate visually hidden polite region announces "Assistant is responding…" at the start and "Response complete" at the end, and the running tool title as it changes (throttled to once per 2 s). An approval request announces through `role="alert"` once.
- Focus: after submit, focus stays in the composer. When an approval appears, focus does not jump while the user is typing, but the Review banner is the first Tab stop after the composer. After an answer, focus returns to the composer. On route change, focus moves to the page `h1` (or the chat title).
- Target size at least 24 × 24 px (WCAG 2.2 criterion 2.5.8), and 36 px for default controls.
- Forms: visible labels, `aria-describedby` for helper and error, error summary at the top of long forms with links to fields, correct `autocomplete` values (`username`, `current-password`, `new-password`, and `off` for the Exchange password).
- Keyboard map: **Ctrl/Cmd+K** command palette (new chat, conversations, settings pages, theme, language), **Esc** stops streaming or closes the top overlay, **Enter / Shift+Enter** in the composer, **Tab** order follows the visual order in both directions. No single-key shortcuts.
- Zoom to 200% and 320 px width must not lose content or functionality. Text spacing overrides must not clip.
- Forced-colors and high-contrast: borders and focus rings use system colors, the postmark uses `CanvasText`.
- Axe runs in Playwright on every route in both themes and both languages. Zero serious or critical violations.

## 10. State, data and streaming

- **Server state:** TanStack Query with keys per resource, `staleTime` 30 s for lists, mutations invalidate the related keys. `GET /providers` and `GET /mailbox` poll every 60 s while the window is focused so status dots stay honest.
- **Chat:** `useChat` with `DefaultChatTransport({ api: '/api/chat', credentials: 'include', prepareSendMessagesRequest })`. The request body is `{ id: conversationId, messages, provider_id, model }`. Creating a conversation on first message: `POST /conversations`, then navigate to `/c/:id` with `replace`, then send. History loads with `GET /conversations/{id}`.
- **Approvals:** `addToolApprovalResponse` followed by the SDK's automatic resubmission. Use `sendAutomaticallyWhen` for the approval-responded condition, following the AI SDK 6 docs. Verify the exact option name in W0 (Context7 `/vercel/ai`).
- **Message metadata:** the UI reads `message.metadata` for `createdAt`, `model` and `provider` (plan 02 must emit them, see 00 §6). If absent, the UI hides timestamps instead of inventing them.
- **UI preferences** (`ui.lang`, `ui.theme`, `ui.calendar`, `ui.digits`, `ui.sendKey`, `ui.railCollapsed`) in `localStorage`, read synchronously before first paint to avoid a flash.
- **Secrets:** the UI never stores secrets. Password fields clear after a successful save. API responses only ever carry `has_secret`.
- **Security headers and hygiene:** no inline scripts, no third-party requests (a Playwright test fails on any request to another origin), links to external sites use `noopener noreferrer`, Markdown is sanitized and renders no raw HTML or images.

## 11. Repository layout

```
web/
  package.json, pnpm-lock.yaml, vite.config.ts, tsconfig.json
  eslint.config.js, prettier config, playwright.config.ts, vitest.config.ts
  index.html                      sets lang/dir/theme before paint (tiny inline-free bootstrap module)
  public/
  src/
    main.tsx, App.tsx, routes.tsx
    brand/                        brand.ts (name, tagline), brand.css (--brand-* overrides), logo.svg
    styles/                       tokens.css (light, dark), base.css, fonts.css
    i18n/                         index.ts, en.json, fa.json, qps-rtl.ts
    api/                          client.ts, schema.d.ts (generated, committed), hooks/
    lib/                          format.ts (Intl: numerals, calendars, relative time), rtl.ts, bidi.tsx, summarize-tool.ts
    components/
      ui/                         Button, Input, Combobox, Banner, Postmark, …
      layout/                     Shell, Rail, Header, SettingsLayout
    features/
      auth/  setup/  chat/  providers/  mailbox/  settings/  tools/
      chat/
        MessageList.tsx, Message.tsx, Composer.tsx, ModelPicker.tsx
        parts/                    ToolCard.tsx, ApprovalCard.tsx, DraftCard.tsx, ToolGroup.tsx, ErrorBlock.tsx
        renderers/                index.ts (registry), MessageRows.tsx, MessageCard.tsx, EventCard.tsx, FolderTree.tsx, KeyValue.tsx
    mocks/                        handlers.ts, chat-scenarios/, fixtures/ (synthetic Persian and English mail)
  scripts/                        check-contrast.ts, check-i18n.ts, check-logical-css.ts
  tests/                          unit/, e2e/
```

## 12. Independence strategy

- `pnpm dev:mock` runs Vite with MSW. REST handlers follow Contract B. A scripted `/api/chat` handler emits the AI SDK v6 UI message stream (text deltas, tool input and output chunks, approval requests, finish, error). Scenarios, each selectable by a prefix in the user's message (`/s1`…) or a dev panel:
  1. Plain streamed answer (English), 2. Plain streamed answer (long Persian with mixed English and numbers), 3. Search, then read, then reply draft with the postmark, 4. Delete needing approval (approve path), 5. The same with decline, 6. Tool error and recovery, 7. Mid-stream network failure, 8. Provider `auth_failed`, 9. 12 tool calls in one turn (grouping), 10. Very long tool output (truncation), 11. Calendar events in Jalali, 12. `model_no_tools`.
- Fixtures: about 60 synthetic messages and 15 events, half Persian, half English, with bidi edge cases (an English subject with a Persian name, a Persian sentence with an email address and a number, a Persian invoice number). No real mail, ever.
- Until plan 02 publishes `docs/contracts/openapi.json`, `src/api/schema.d.ts` is hand-written from Contract B. `pnpm gen:api` then replaces it.
- `pnpm build` writes `web/dist/`. All URLs are relative. The app works under any host and with the backend serving `index.html` as an SPA fallback.

## 13. Quality gates

| Gate | Requirement |
|---|---|
| Contrast | `pnpm check:contrast` passes for light, dark and with a brand override (§4.2 thresholds) |
| i18n | Key parity between `en` and `fa`, no unused or missing keys, no hardcoded user-facing strings (lint rule) |
| Logical CSS | `pnpm check:logical-css` passes (§5) |
| Bundle (targets, adjust after measuring in W2) | Initial JS ≤ 250 kB gzip, chat route chunk ≤ 150 kB gzip, no font requests beyond the Vazirmatn variable subsets in use |
| No external requests | Playwright fails on any request to another origin |
| Accessibility | Axe: zero serious or critical issues per route, theme and language |
| Visual review | Screenshots at 1440, 1024, 390 px, light and dark, LTR and RTL, for every screen and every chat scenario, reviewed by the finish reviewer |
| Detector | `impeccable detect` has no unresolved findings on changed files |
| Type and lint | `tsc --noEmit`, eslint, prettier clean |

## 14. Milestones and acceptance

| # | Deliverable | Done when |
|---|---|---|
| W0 | Project scaffold on the pinned stack. Tokens, fonts, i18n, RTL plumbing, `format.ts`, brand layer, contrast and logical-CSS checks. The Direction contract is persisted. MSW skeleton. Versions of the AI SDK pair confirmed. | `pnpm dev:mock` shows an empty shell in en and fa, light and dark. The checks pass. |
| W1 | Shell and rail, auth gate, **Setup wizard**, Login, Mailbox, Providers (all three kinds including the Codex stepper) against mocks. All form states. | Every form shows loading, success, each error code and the lockout guard. A new user completes setup in the mock in under 3 minutes. |
| W2 | **Chat core:** conversations, composer, streaming Markdown, scroll behavior, model picker, empty state, stop and retry. | Scenarios 1, 2, 7, 8, 12 render correctly in both languages, including bidi edge cases. Bundle target measured. |
| W3 | **Tool cards, renderers, approval flow, draft card and postmark**, grouping, setup banner. | Scenarios 3 to 6, 9 to 11 render and behave. Approval blocks the composer, resumes the stream, and the outcome postmark appears. |
| W4 | Agent, Tools and Appearance settings, command palette, empty, error and offline states, accessibility pass, finish review and fixes. | Axe clean everywhere. A keyboard-only run-through of setup, chat, approval and settings passes. Finish reviewer returns ship. |
| W5 | Switch from mocks to the real API, replace hand-written types with generated ones, record a real stream and add it as a contract test, Playwright suite, `DESIGN.md` generated by the documenter. | The plan 04 end-to-end suite passes against the container. |

## 15. Testing

- **Vitest:** `format.ts` (numerals, Jalali, relative time), `bidi.tsx`, `summarize-tool.ts` per tool, stream-part to card mapping, form validators, i18n parity, token contrast.
- **Playwright (mock mode):** setup wizard, add each provider type, the Codex paste-URL flow with each error, chat with each scenario, approval approve and decline, error recovery, language and theme switching (including `dir` flipping), Persian conversation reload, keyboard-only flow, axe per route, no external requests, screenshot capture set.
- **Contract test:** a recorded real `/api/chat` stream (from W5) replays into the UI and must render without console errors.

## 16. Risks

- **AI SDK version drift.** Pin `ai@6` and `@ai-sdk/react@3`, keep the recorded-stream contract test, and upgrade them together with Pydantic AI.
- **Partial Markdown and bidi while streaming** flicker or flip direction as the first strong character changes. Test the Persian-then-English and English-then-Persian paragraph cases in W2, and fix direction per block, not per message.
- **Persian copy quality.** Machine-drafted Persian needs human review before release (`fa.review.md`).
- **Branding.** The palette and logo are provisional. Replacing them must not touch components. Re-run the contrast check with the real brand colors, because a brand blue may need a darker text variant.
- **Large tool outputs** can freeze the DOM. Clamp displayed JSON, cap rows, virtualize long lists.
- **Codex login in a container** depends on the paste-URL flow, which is the most awkward step in the product. If plan 02 later adds a device-code or published-port flow, replace the stepper's steps 2 and 3.
- **Approvals depend on the backend's resume path** (plan 02 spike S2). If it falls back to prompt-level confirmation, the approval card becomes a plain message and the Agent setting hides the "Ask before…" options.

## 17. Open decisions

- **Real name, logo and colors** for Bluteam/Blubank. Needed in `src/brand/`. The provisional name in the rail is "Mail Assistant" / "دستیار ایمیل".
- **Whether to keep the postmark** once the real brand arrives. It is restrained and doesn't depend on brand colors, but the user may prefer no signature move.
- **Whether chat history should offer export or search by content.** Not in the MVP.

---
name: Mail Assistant
description: A calm, bilingual mail assistant whose one expressive object is the postmark on an unsent draft.
colors:
  accent: "#1e4bb8"
  accent-ink: "#1e4bb8"
  accent-soft: "#e6ecfa"
  accent-soft-ink: "#173a8c"
  ground: "#edeff3"
  surface: "#ffffff"
  surface-2: "#f6f7f9"
  border: "#dde1e9"
  border-strong: "#7a8498"
  ink: "#121826"
  ink-2: "#475066"
  ink-3: "#5c6680"
  danger: "#b42318"
  danger-soft: "#fdecea"
  warn: "#8a5300"
  warn-soft: "#fff3db"
  ok: "#1b6b43"
  ok-soft: "#e5f4ec"
  rail: "#11213f"
  rail-active: "#1c3157"
  rail-ink: "#d5ddee"
  rail-muted: "#93a1bf"
  rail-edge: "#6c95f0"
typography:
  display:
    fontFamily: "Vazirmatn Variable, Vazirmatn, system-ui, sans-serif"
    fontSize: "1.75rem"
    fontWeight: 600
    lineHeight: "2.375rem"
    letterSpacing: "0em"
  headline:
    fontFamily: "Vazirmatn Variable, Vazirmatn, system-ui, sans-serif"
    fontSize: "1.375rem"
    fontWeight: 600
    lineHeight: "1.875rem"
    letterSpacing: "0em"
  title:
    fontFamily: "Vazirmatn Variable, Vazirmatn, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: "1.625rem"
    letterSpacing: "0em"
  body:
    fontFamily: "Vazirmatn Variable, Vazirmatn, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: "1.75rem"
    letterSpacing: "0em"
  ui:
    fontFamily: "Vazirmatn Variable, Vazirmatn, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: "1.375rem"
    letterSpacing: "0em"
  label:
    fontFamily: "Vazirmatn Variable, Vazirmatn, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 500
    lineHeight: "1.25rem"
    letterSpacing: "0em"
  caption:
    fontFamily: "Vazirmatn Variable, Vazirmatn, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: "1.125rem"
    letterSpacing: "0em"
  mono:
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: "1.25rem"
    letterSpacing: "0em"
rounded:
  control: "6px"
  card: "10px"
  overlay: "12px"
  full: "999px"
spacing:
  "1": "4px"
  "2": "8px"
  "3": "12px"
  "4": "16px"
  "6": "24px"
  "8": "32px"
  "12": "48px"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "#ffffff"
    typography: "{typography.ui}"
    rounded: "{rounded.control}"
    padding: "0 12px"
    height: "36px"
  button-primary-hover:
    backgroundColor: "#1a43a3"
    textColor: "#ffffff"
    rounded: "{rounded.control}"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.ui}"
    rounded: "{rounded.control}"
    padding: "0 12px"
    height: "36px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.ink-2}"
    typography: "{typography.ui}"
    rounded: "{rounded.control}"
    padding: "0 10px"
    height: "32px"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.ui}"
    rounded: "{rounded.control}"
    padding: "7px 10px"
    height: "36px"
  rail-item:
    backgroundColor: "transparent"
    textColor: "{colors.rail-muted}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "0 10px"
    height: "36px"
  rail-item-active:
    backgroundColor: "{colors.rail-active}"
    textColor: "{colors.rail-ink}"
    rounded: "{rounded.control}"
    height: "36px"
  card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.card}"
    padding: "12px"
---

# Design System: Mail Assistant

## Overview

**Creative North Star: "The Postmarked Mailroom"**

The interface is a quiet workroom for someone reading bank mail in two
languages for hours. It borrows the mailroom's ruled forms, franking marks and
cancellation ink, but only in type, palette, density and one object. Navigation,
forms and chat stay standard: the scene never becomes costume.

The committed direction is navy rail + cool paper ground + one cancellation-ink
blue. Vazirmatn carries Persian and Latin in the same family; numerals are
tabular wherever a person compares times, counts or dates. Borders are hairlines,
rows are compact, and depth is almost entirely tonal. The single expressive move
is the postmark on a draft, which says DRAFT · NOT SENT and makes the product's
safety promise visible. It appears nowhere else except the setup completion
screen.

**Key Characteristics:**
- Calm, ruled, aligned, and dense enough for a work tool.
- One accent, used only for action, selection, links, focus and the stamp.
- No decoration: flat surfaces, hairline rules, whitespace for grouping.
- Bilingual by construction: every pattern mirrors, every prose block resolves
  its own direction, and message content is never converted.
- Status is never color alone: icon plus words.

## Colors

The palette is a cool paper stack held by a committed navy shell, with one blue
for action and state; red, amber and green are semantic only.

### Primary
- **Cancellation Ink** (#1E4BB8): primary buttons, current selection, links,
  focus rings and stamp ink. Dark mode uses #3E6DE0 for fills and #8FB0FF for
  text and stamps.
- **Cancellation Wash** (#E6ECFA): selected rows, the user's message tint and
  approval-adjacent surfaces. Its ink is #173A8C (8.8:1).

### Neutral
- **Cool Paper** (#EDEFF3): the app ground behind panels.
- **Sheet** (#FFFFFF): chat canvas, cards and inputs.
- **Sub-sheet** (#F6F7F9): code, table stripes and recessive blocks.
- **Hairline** (#DDE1E9): decorative separators. Inputs use **Pencil Line**
  (#7A8498) at 3.76:1 against the sheet.
- **Ink** (#121826): primary text.
- **Ink Secondary** (#475066): helper and metadata text.
- **Ink Tertiary** (#5C6680): placeholders and timestamps, never below 12 px.
- **Navy Rail** (#11213F): navigation shell. Selected rows are #1C3157, rail
  text #D5DDEE and #93A1BF, the indicator #6C95F0.

### Semantic
- **Error / Danger**: #B42318 on #FDECEA.
- **Caution / Approval**: #8A5300 on #FFF3DB.
- **Connected / Success**: #1B6B43 on #E5F4EC.
Dark mode lightens the ink and darkens the wash; `scripts/check-contrast.ts`
verifies every text pair and every control boundary in both themes and with a
representative brand override.

**The One Ink Rule.** The cancellation blue is for primary action, current
selection, links, focus and the stamp. It is never decoration, a heading color,
or an inactive state.

## Typography

**Display / Body / Label Font:** Vazirmatn Variable (self-hosted, Latin, Latin
Extended and Arabic subsets), with system-ui fallback. **Code Font:** system
monospace.

**Character:** One humanist family keeps mixed Persian/English lines even; the
wide weight range (100–900) supplies hierarchy without a display face. Persian
never uses tracking, italics, uppercase or small caps. The only uppercase with
tracking is a Latin stamp label.

### Hierarchy
- **Display** (600, 28/38): onboarding and empty-state headline.
- **Headline** (600, 22/30): page titles.
- **Title** (600, 18/26): cards and sections.
- **Body** (400, 16/28): chat text, max 72 characters (about 46rem); Persian
  keeps the 28px line height.
- **UI** (400, 14/22): buttons, rail, forms and tool rows.
- **Label** (500, 13/20): form labels and table headers.
- **Caption** (500, 12/18): timestamps, badges and hints.
- **Mono** (400, 13/20): handles, ids, JSON and code, always LTR.

**The Tabular Rule.** Times, counts, table numbers and stamp times use tabular
figures. Chrome numbers go through `Intl` with the user's language, calendar and
numeral choice; message content is never converted.

## Layout

Desktop ≥1280 px: a 264 px navy rail on the inline start and a 56 px header over
a chat column capped at 46rem. 1024–1279: the rail collapses to 64 px icons with
tooltips. <1024: the rail becomes an overlay sheet opened from the mobile bar;
<768: the model picker moves into the header overflow, settings forms stack and
the composer docks above the safe area.

Spacing uses 4/8/12/16/24/32/48. Rail and panels use 12–16 px inner padding.
Rows and controls are 36 px. The chat header and composer are fixed within the
chat layout; only the message list scrolls. Settings use a 220 px section nav
that becomes a horizontal scroller below 1024 px. The document never scrolls
horizontally; wide tables and JSON scroll inside their own boxes.

**The Logical Mirror Rule.** Every margin, inset, border, radius and alignment
is logical (`ms`, `me`, `ps`, `pe`, `start`, `end`, `border-s`, `rounded-s`).
The rail, composer, messages, approval bar and postmark waves mirror in RTL;
icons flip only when they imply direction.

## Elevation & Depth

The system is flat by default. Cards, chat, forms and inputs are separated by
hairline rules, a tonal step (`surface` on `ground`, `surface-2` inside a card)
and whitespace. There are no resting shadows.

### Shadow Vocabulary
- **Overlay** (`0 8px 24px rgb(17 24 38 / 0.14)`): popovers, command palette,
  select menus, the "jump to latest" pill and toasts only. Dark mode deepens it.

**The Flat-By-Default Rule.** A shadow means "this floats above the page". If
the surface is in the page, it gets a border or a tone, not a shadow.

## Shapes

Controls use a 6 px radius; cards 10 px; sheets and popovers 12 px; chips,
avatars and the composer submit button are full. Borders are 1 px; the approval
card carries the one deliberate 3 px inline-start warn bar specified by the
brief. The postmark is the only rotated object (−6° LTR, +6° RTL) and the only
place with two concentric rings and wavy cancellation lines.

## Components

### Buttons
- **Shape:** 6 px radius, 32/36/44 px heights, icon-only is square and labelled.
- **Primary:** accent fill, white label; hover darkens the mix by 12%.
- **Secondary:** sheet fill, pencil-line border, ink label.
- **Ghost:** transparent until hover, then sub-sheet.
- **Danger:** danger fill for destructive confirmation; a quieter danger-ghost
  is used for a not-yet-confirmed delete.
- **Rail:** translucent white on navy; primary-on-rail uses the accent fill.
- **States:** hover, focus-visible, active, disabled and loading (spinner
  replaces the icon and the width is kept).

### Inputs / Fields
- **Style:** sheet fill, 1 px pencil-line border, 6 px radius, 36 px minimum.
- **Label:** always visible above; helper below; error replaces helper with an
  icon and text. Password fields have a reveal toggle with `aria-pressed`.
- **Focus:** 2 px accent outline with 0 offset on the field, accent border.
- **Error:** danger border plus a text message; never color alone.

### Cards / Containers
- **Corner:** 10 px.
- **Background:** sheet on ground; sub-sheet for inner recessed blocks.
- **Border:** 1 px hairline (`border`), stronger only on inputs and controls.
- **Padding:** 12–16 px. No nested cards.

### Navigation
- **Rail:** 264 px navy; 36 px items with 13 px labels; active row is
  `rail-active` plus a 3 px `rail-edge` bar on the inline start. Collapsed: 64 px
  icons with tooltips; below 1024 px a sheet.
- **Header:** 56 px, title truncates with `dir="auto"`, model picker and mailbox
  chip sit at the inline end.

### Postmark (signature)
The postmark is an 88 px ring with a 2.5 px outer and 1 px inner rule, four
localized rows (DRAFT / date / time / NOT SENT), and four 56 px wavy
cancellation lines running toward the inline end. It is a real `role="img"` with
a localized label. It presses once (1.08 → 1, 180 ms) when a live stream first
reveals a draft, never for history, never under reduced motion. Forced-colors
mode uses `CanvasText`. A 28 px ring with a check or cross marks an answered
approval.

### Approval
Warn wash, 1 px warn border and a 3 px inline-start warn bar; the title states
the plain-language action, the affected subjects resolve from earlier tool
outputs, and the risk is written as text. Approve is primary, Decline is
secondary, neither is auto-focused. The card stays lit until answered, disables
the composer and feeds a persistent review banner.

### Draft
The most important result: recipients and subject are `dir="auto"` with
addresses in `<bdi>`; the body clamps to six lines; the footer says it is saved
to Drafts, offers Copy text and an Outlook Web link only when the server is
known. It never offers to send.

## Do's and Don'ts

### Do:
- **Do** keep the accent under ~10% of a screen; its rarity carries meaning.
- **Do** use 36 px rows/controls and tabular numerals in every table, time and
  count.
- **Do** write `dir="auto"` on every prose block, list item, table cell and tool
  row; isolate emails, handles, ids and code with `<bdi>` or `dir="ltr"`.
- **Do** show a tool's risk as icon + words ("Read", "Change", "Delete").
- **Do** keep drafts visibly unsent: postmark, saved-to-Drafts note, no send
  affordance.
- **Do** pair every status dot with a label and every error with a recovery.

### Don't:
- **Don't** send email, suggest sending inside draft components, or hide the
  no-send rule.
- **Don't** add paper grain, torn edges, envelope decoration or stamp textures.
- **Don't** use accent for decoration, headings or inactive states.
- **Don't** put shadows on resting cards or use gradients/glass.
- **Don't** use physical margin/padding/border/inset utilities; the
  `check:logical-css` gate rejects them.
- **Don't** convert numerals or dates inside message bodies; only chrome follows
  the Appearance settings.

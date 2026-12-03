# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Vite + React 19 + TypeScript SPA, Tailwind v4, shadcn/ui on Radix, served as static files by a FastAPI backend inside a single Docker container. (Decided in `docs/plans/00-shared-contracts.md`.)

## Users

Primary today: one technical employee of Bluteam (a bank-related company) using it on a desktop or laptop inside the company network, to work through their own Exchange mailbox with an AI assistant. Planned next: non-technical colleagues, each running their own instance. The UI must already be understandable to someone who has never configured an LLM provider. Users read and write Persian and English, often in the same conversation.

## Product Purpose

A chat assistant for a company Exchange mailbox (`email.bluteam.ir`). The user connects the mailbox and an LLM provider they already pay for or host, then asks the agent to find, summarize, organize and draft. The agent can read mail and calendar, flag, categorize, move, and soft-delete, and it writes reply drafts into Outlook's Drafts folder. It never sends mail. Success for the MVP: a first-time user connects both, asks a real question about their mail, and trusts what the agent did because every tool call is visible and every risky action waits for approval.

## Positioning

Works on an on-premises Exchange server where cloud assistants (Copilot, Gmail-style integrations) do not reach, with the user's own model provider (OpenAI Codex subscription, OpenRouter, or any OpenAI-compatible endpoint). Tool calls are shown inline, not hidden, and sending is structurally impossible.

## Operating Context

- Runs as one Docker container with one data volume. Reached over the internal network or VPN.
- Mailbox access is EWS with NTLM. Exchange is a private address, and repeated failed logins can lock an Active Directory account, so connection errors must be explained, never retried in a loop.
- Mail content is sensitive (bank-related). The UI must not leak it to third parties: no CDN, no external fonts, no analytics.
- Content is bilingual: Persian (right-to-left) and English. Dates in tool results may be Gregorian or Jalali in the mail text.

## Capabilities and Constraints

- MVP screens: first-run onboarding, login, chat, provider management, mailbox settings, agent settings, tool list.
- Chat streams assistant text and tool calls. Tool approval is shown inline. Drafts are labelled "saved to Drafts, not sent".
- Interface is bilingual with a switch: English (LTR) and Persian (full RTL mirroring).
- Single user and single mailbox for the MVP. No inbox browser, no HTML mail rendering, no search UI outside chat.
- Codex subscription login is experimental. Its availability is undecided and the UI must handle it being disabled.
- Undecided: product name, logo, brand colors. Bluteam/Blubank branding is wanted but the assets have not been supplied yet.

## Brand Commitments

Use Bluteam / Blubank branding. The user will supply the logo and brand colors. Until then the UI uses clearly marked provisional values behind a single token layer and a single logo slot, so the real identity drops in without touching components. Do not invent a logo or claim an official palette.

## Evidence on Hand

- A running EWS connectivity test and offline mailbox dump (git-ignored, bank mail). The UI must use synthetic fixtures only and never real mail.
- No existing UI, logo, screenshots or user research. Brand sites `blubank.com` and `bluteam.ir` could not be fetched from the build machine, so no brand cues were verified.

## Product Principles

1. Transparent by default: the agent's actions are visible as they happen, in plain language, with raw detail one click away.
2. The user stays in control: risky actions need an explicit approval, and nothing is ever sent.
3. Persian is not an afterthought: every surface works in both directions and in mixed-direction text.
4. Setup is part of the product: connecting a mailbox and a provider must be clear, guided and forgiving, because that is where first-time users fail.
5. Calm and trustworthy over clever: this is a work tool for sensitive mail.

## Accessibility & Inclusion

WCAG 2.2 AA. Full keyboard operation, visible focus, screen-reader labels, live-region announcements for streamed replies and approval requests, `prefers-reduced-motion` respected, 4.5:1 text contrast. Right-to-left layout is a requirement, not an enhancement.

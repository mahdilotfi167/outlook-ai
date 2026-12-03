# 03 — Mail tools (exchangelib, exposed as MCP)

Read `00-shared-contracts.md` first. This plan owns `packages/tools/` (import name `outlook_tools`) and `docs/contracts/tools.json`. It delivers the whole tool catalog from Contract A as a FastMCP server that any agent can use, and that the backend runs in-process.

## Goal and non-goals

A reliable, well-described, token-efficient tool set over Exchange EWS, plus a synthetic `fake` backend so the other plans never need a real mailbox.

Non-goals: sending anything, indexing or caching mail, rules management, contact writes, tasks, OCR.

## Starting point (already in the repo)

`scripts/ews_connectivity_test.py` and `scripts/export_mailbox_dump.py` already prove, against `email.bluteam.ir`: NTLM auth, folder listing, FindItem search (including Persian), calendar view with recurrence expansion, free/busy, rules, out-of-office, pull subscriptions, and draft/folder/event create-update-delete. Reuse their connection code, error handling and lockout guard instead of rediscovering them. Don't edit the scripts.

## Dependencies

`exchangelib[ntlm]>=5.6,<6` (already pinned in the repo), `fastmcp`, `pydantic>=2`, `beautifulsoup4` + `lxml` (HTML to text), `markdown-it-py` (Markdown to HTML for drafts), `pypdf`, `python-docx`, `openpyxl`, `anyio`. Dev: `pytest`, `pytest-asyncio`, `ruff`, `pyright`. Check FastMCP's current API with Context7 before writing the server.

## Structure

```
packages/tools/
  pyproject.toml            script: outlook-tools = outlook_tools.cli:main
  src/outlook_tools/
    __init__.py             public API from Contract A
    settings.py             ExchangeSettings, env loading for the CLI
    errors.py               ToolError codes
    registry.py             ToolRisk, RISK, tool metadata
    server.py               build_server(): registers tools, annotations, settings provider, error mapping
    handles.py              HandleStore (SQLite): item/folder id <-> short handle
    backend/
      base.py               MailBackend protocol (async), plain Pydantic data models
      exchange.py           exchangelib implementation (threadpool, session reuse, throttling backoff)
      fake.py               in-memory implementation over synthetic data
      fixtures.py           synthetic Persian and English mailbox generator (seeded, deterministic)
    tools/
      mailbox.py            get_mailbox_info, list_folders, create_folder, delete_folder
      messages_read.py      list_messages, search_messages, get_message, get_thread
      messages_write.py     mark_read, set_flag, set_categories, move_messages, delete_messages
      drafts.py             create_draft, create_reply_draft, update_draft
      attachments.py        list_attachments, read_attachment
      calendar.py           list_events, get_event, get_availability, create_event, update_event, delete_event
      directory.py          search_contacts, resolve_name, get_inbox_rules, get_out_of_office
    text/
      html.py               HTML to clean text, quoted-reply and signature trimming
      markdown.py           Markdown to HTML with RTL paragraphs
      persian.py            query normalization and variants
      extract.py            attachment text extraction
    cli.py                  serve | check | catalog
  tests/
```

The tool modules contain only argument handling, validation, output shaping and descriptions. All Exchange access goes through `MailBackend`. This is what makes the `fake` backend possible.

## Design rules

1. **Descriptions are the product.** Each tool has a docstring written for the model: what it does, when to use it instead of its neighbors, argument semantics and examples of good arguments, and what it returns. Keep each under about 120 words. Review the whole catalog together for overlap, because the model must always be able to tell which tool applies.
2. **Handles, structured outputs, caps, errors** exactly as in Contract A §5. Define every output as a Pydantic model so `outputSchema` is generated. Don't return raw EWS objects, XML or ids.
3. **Light queries.** List and search use `only()` to fetch just the needed fields and never fetch bodies. `get_message` fetches the body of one item. Use a short preview (about 200 characters from the body) in list results only if it doesn't cost an extra round trip.
4. **Clean text.** `get_message` returns plain text derived from HTML: drop scripts, styles, tracking pixels and hidden elements, collapse whitespace, keep links as `text (url)`, strip quoted reply chains by default (`include_quoted=false`) and signatures where detection is confident. Always return `has_attachments`, `attachments` metadata, `conversation_handle`, sender, to, cc, dates, categories, flag and importance.
5. **Concurrency.** exchangelib is synchronous. Run it with `anyio.to_thread.run_sync` under a limiter (4 concurrent calls). Reuse one `Account` per settings fingerprint, and rebuild it only when the settings change. Handle EWS throttling (`ErrorServerBusy` and the back-off hint) with one retry, then return `throttled`.
6. **Optimistic concurrency.** Write tools re-fetch the item and use its `ChangeKey`. If the item changed or disappeared, return `conflict` or `not_found` and don't apply a stale change. Batch tools (`move_messages`, `mark_read`, `set_categories`, `delete_messages`) accept up to 50 handles and return per-item results, so one bad handle doesn't fail the batch.
7. **Soft delete only.** `delete_messages` and `delete_folder` use `MoveToDeletedItems`. There is no hard-delete argument. `delete_folder` refuses well-known folders.
8. **Send-proofing (must be enforced in code, not only in docs).**
   - `MailBackend` has no send method, and the Exchange implementation never calls `Message.send`, `send_and_save`, `reply`, `reply_all`, `forward` or `ReplyToItem.send`. It uses `create_reply`/`create_forward` followed by `.save(drafts)` only.
   - Every create/update call passes `SaveOnly` (messages) or `SendToNone` (calendar) explicitly.
   - `create_event` has no attendee parameter. `update_event`, `delete_event` return `refused` when the event has attendees other than the owner, because the update or cancellation would email people.
   - A static test greps the package for the forbidden calls and fails the build if they appear.
9. **Drafts.** `create_draft` accepts `to`, `cc`, `bcc`, `subject`, `body` (Markdown or plain text, `body_format`), and optional `attachments` by handle of an existing attachment. `create_reply_draft` takes `message`, `mode` (`reply` | `reply_all` | `forward`), `body` (the new text above the quoted original), and optional recipients for forwards. Drafts are saved to Drafts and the result includes the draft handle, a one-line preview and `"sent": false`. Detect Persian-dominant paragraphs and set `dir="rtl"` and right alignment on them.
10. **Persian search.** Normalize the query (Yeh/Kaf variants, Persian and Arabic-Indic digits to ASCII). For `search_messages`, use the server-side query that the connectivity script proved works (verify AQS `query_string` against subject/body/sender with Persian, and fall back to `subject__contains`/`body__contains` filters). If the normalized and original queries differ, search both and merge results. Document in the tool description that results are ordered newest first and that search is keyword-based.
11. **Time zones.** Accept naive local times (assumed to be in the mailbox time zone) or offset-aware ISO strings. Return offset-aware strings. Default zone `Asia/Tehran`, from settings.
12. **Attachments.** `read_attachment` extracts text for PDF (text layer only), DOCX, XLSX (first N rows per sheet), TXT/CSV/EML. Cap at 10 MB input and 8,000 characters output (`truncated` flag). For unsupported or scanned files, return `unsupported` with the reason, not an error.
13. **No hidden state.** The only state is the handle database, which is safe to delete. `build_server(..., state_dir=…)` owns it.

## Fake backend (milestone T1, early)

`fixtures.py` generates a deterministic synthetic mailbox from a seed: about 300 messages across Inbox, Sent, Drafts, a few custom folders, 40 threads (mixed Persian and English, some with quoted replies, HTML bodies and attachments of each supported type), calendar events (single, recurring, with and without attendees), contacts and a couple of rules. No real data. It exposes the same `MailBackend` contract and supports the write operations in memory (moves, flags, drafts), so agents and UI developers can run a convincing demo. `OUTLOOK_TOOLS_BACKEND=fake` or `--fake` selects it.

## Independence strategy

Everything above is developable offline against the fake backend. Contract tests (`tests/contract/`) run the **same suite against both backends** through a `backend` fixture: the fake always, the live one only with `-m live`.

Live tests are opt-in, read credentials from env or `.env`, and obey the lockout guard (one auth failure stops the run). They create their own folder (`__outlook_ai_test__`), clean it up, and assert that the count of items in **Sent Items did not change** and that no outgoing mail was produced by any test.

## Milestones and acceptance

| # | Deliverable | Done when |
|---|---|---|
| T0 | Package skeleton, `MailBackend` protocol and models, `HandleStore`, errors, `RISK`, the MCP server with `get_mailbox_info` on the fake backend, CLI `serve` and `catalog`, first `docs/contracts/tools.json` | Plans 01 and 02 can read the catalog and output shapes. Server starts over stdio. |
| T1 | Fake backend with synthetic fixtures and all read tools | Contract tests pass on the fake. Backend plan can switch to it. |
| T2 | Exchange backend for all read tools (mail, calendar, directory), Persian search | Live read suite passes against the real server. Persian query test finds expected items. |
| T3 | Write tools: flags, categories, read state, move, folders, soft delete | Live suite passes, `conflict` and per-item results verified |
| T4 | Drafts (new, reply, reply-all, forward, update) and calendar writes | Drafts appear in Drafts with correct RTL formatting. Sent Items unchanged. Attendee refusal tested. |
| T5 | Attachments extraction, throttling and lockout handling, `check_connection`, descriptions review, docs | Full suite green. Catalog review done. A short `packages/tools/README.md` explains using the server from any MCP client (stdio and HTTP config snippets). |

## Testing

- Unit: handle store, Persian normalizer, HTML to text (with real-world style HTML samples written by hand), Markdown to RTL HTML, attachment extractors, argument validation, error mapping.
- Contract tests on both backends as above.
- Static send-proofing test (grep for forbidden calls and parameters).
- MCP-level test: start the server in-process with a FastMCP client, list tools, check annotations match `RISK`, call each read tool on the fake backend and validate the output against its `outputSchema`.
- Token budget test: a default `list_messages` page on the fake mailbox stays under a fixed size (about 2,500 tokens), and a default `get_message` under about 2,000.

## Risks

- **Exchange behavior differs from the fake.** The shared contract suite and the live run catch this. Treat any live-only failure as a missing contract test and add it.
- **Search quality for Persian** depends on the server's content index. If AQS misses, the fallback filters are slower but correct. Document the limits in the tool description.
- **Reply/forward draft creation through exchangelib** needs a careful check that saving doesn't send. Verify it first (T4 starts with that experiment) and keep the Sent Items assertion in every live draft test.
- **exchangelib threading.** Don't share an `Account` across concurrent threads without the limiter and session pool. Test with parallel calls.

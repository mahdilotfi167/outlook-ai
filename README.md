# outlook-ai

Tooling for connecting the Bluteam Exchange Server (`email.bluteam.ir`) to an AI email assistant.

The first piece is an **EWS connectivity test**. It verifies the network path, TLS, authentication,
and the mailbox features the agent will need before any integration code is written.

> Status: connectivity, authenticated mailbox, calendar and opt-in write tests passed against
> `email.bluteam.ir`. A full offline dump has also been exported. The dump contains sensitive mail;
> keep it out of git and on encrypted storage.

## Quick start

```bash
uv sync
cp .env.example .env
# edit .env: set EWS_USERNAME and EWS_PASSWORD (and EWS_EMAIL if the username is DOMAIN\user)
# The test loads .env automatically. Exported variables take precedence.

# 1. Network/TLS only. No credentials, no login.
uv run python scripts/ews_connectivity_test.py --preflight-only

# 2. Full read-only test. Opens the mailbox and reads metadata only.
uv run python scripts/ews_connectivity_test.py

# 3. Optional write test. Creates and deletes only its own test drafts/folder.
uv run python scripts/ews_connectivity_test.py --allow-write
```

The full test can also prompt for the password if `EWS_PASSWORD` is not set and you are in a
terminal. For automation, use the environment or `--password-stdin`. A password is never accepted
on the command line, so it cannot leak through shell history or `ps`.

## Offline mailbox and calendar dump

`scripts/export_mailbox_dump.py` exports a resumable snapshot for offline development and mocks.
It is read-only against Exchange.

```bash
# See which folders and counts would be exported
uv run python scripts/export_mailbox_dump.py --dry-run

# Full export to dump/
uv run python scripts/export_mailbox_dump.py

# Include the 2178 Deleted Items messages too
uv run python scripts/export_mailbox_dump.py --include-deleted

# Small smoke test, no attachments
uv run python scripts/export_mailbox_dump.py --output /tmp/ews-sample --limit 5 --skip-attachments
```

Default scope:

- All non-deleted `IPF.Note` folders, including `Inbox/jenkins` and `Inbox/jira`.
- The main calendar and calendar subfolders.
- Message bodies, headers, recipients, categories and attachment files.
- Attachments up to 25 MiB each; larger ones are recorded with a reason.
- Embedded-message attachments are recorded as metadata only.
- `Deleted Items` is excluded unless `--include-deleted` is passed.

Layout:

```text
dump/
  manifest.json
  README.md
  mail/<folder>/messages.jsonl
  mail/<folder>/items/<item>/item.json
  mail/<folder>/items/<item>/attachments/<file>
  calendar/<folder>/events.jsonl
  calendar/<folder>/items/<item>/item.json
```

The `messages.jsonl` and `events.jsonl` files are easy to load in tests; the per-item JSON allows
resume and easy attachment lookup. Recurring events are exported as master items, not expanded
occurrences. See `dump/README.md` for the schema and a loader example.

> The dump is excluded by `.gitignore`. It contains bank-related mail; use encrypted storage and
> delete it when it is no longer needed.

## What the test checks

### Preflight — no credentials

| Check | What it proves |
|---|---|
| DNS | The host resolves. `email.bluteam.ir` is a private `172.16.81.39`, so run inside the network/VPN. |
| TCP 443 | IIS is reachable. |
| TLS | Certificate chain, hostname, expiry, TLS version. |
| OWA version | Exchange build. `15.2.2562.57` means Exchange Server SE (Nov 2026 SU). |
| EWS endpoint | EWS responds `401` and advertises NTLM/Negotiate. |
| Autodiscover | `autodiscover.<domain>` resolves and responds (optional). |
| Mail ports (optional) | IMAP/POP/SMTP submission availability, for context. |

### Authenticated — read-only

| Check | What it proves |
|---|---|
| EWS authentication | The credential works and the mailbox opens. Stops on the first 401. |
| Mailbox folders | Inbox, Drafts, Sent, Deleted Items, Junk are readable, with counts. |
| Folder tree | Top-level folder names are readable (useful for classification design). |
| Recent inbox items | Metadata of the newest messages is readable, including Persian subjects and categories. |
| Search (FindItem) | Server-side subject search works. |
| Inbox rules | Existing server-side rules can be listed. |
| Automatic replies | OOF state can be read. |
| Calendar folder | Calendar item count and calendar subfolders (for example `Birthdays`). |
| Calendar window | A 14-day `CalendarView` that expands recurring events, with attendee, reminder, category and item-type counts. |
| Free/busy | `GetUserAvailability` returns a detailed merged view for the mailbox. |
| Online archive | Whether an archive mailbox is available (skipped if not). |
| Pull subscription | A temporary subscription is created and removed, proving the notification path. |

### Optional writes — only with `--allow-write`

These actions touch only objects created by the test. They are hard-deleted afterwards, so nothing
is left in Deleted Items.

1. Create a draft in Drafts, write a category, re-read it with its change key, delete it.
2. Create a test folder, create an item in it, move the item to Drafts, re-read it with its change
   key, delete the item and folder.
3. Create a calendar event in 2035 with no attendees, set a reminder and category, re-read it with
   its change key, update its subject and location, re-read it, hard-delete it, and verify absence.

The tool **never sends, replies, forwards or deletes user mail**, and the calendar test **never adds
attendees or sends invitations**. Sending is deliberately not tested; that requires a separate
approval workflow.

Use `--calendar-only` to run just the calendar checks, optionally with `--allow-write`:

## Configuration

| Variable | Required | Meaning |
|---|---|---|
| `EWS_SERVER` | no | Exchange host. Default: `email.bluteam.ir`. |
| `EWS_URL` | no | Full EWS endpoint. Overrides `EWS_SERVER`. |
| `EWS_EMAIL` | if username is `DOMAIN\user` | Mailbox SMTP address. |
| `EWS_USERNAME` | yes | `you@bluteam.ir` (UPN) or `DOMAIN\user`. |
| `EWS_PASSWORD` | yes, except Kerberos/SSPI | Login password. |
| `EWS_DOMAIN` | no | Prefixes a bare username with `DOMAIN\`. |
| `EWS_AUTH` | no | `ntlm` (default), `kerberos`, `sspi`, `basic`, `digest`. |
| `EWS_IMPERSONATE` | no | Target mailbox when using a service account. |
| `EWS_AUTODISCOVER` | no | `1` to use Autodiscover instead of the explicit URL. |

Useful flags:

```bash
# Persian search test
uv run python scripts/ews_connectivity_test.py --search 'قرارداد'

# Calendar only: read checks
uv run python scripts/ews_connectivity_test.py --calendar-only

# Calendar only, including event create/update/delete
uv run python scripts/ews_connectivity_test.py --calendar-only --allow-write

# Show per-message details
uv run python scripts/ews_connectivity_test.py --verbose

# Keep subject previews out of the console
uv run python scripts/ews_connectivity_test.py --redact

# Machine-readable report
uv run python scripts/ews_connectivity_test.py --json reports/ews.json

# Service account opening a shared mailbox
uv run python scripts/ews_connectivity_test.py --impersonate shared@bluteam.ir

# Network diagnosis only
uv run python scripts/ews_connectivity_test.py --preflight-only --check-mail-ports
```

## Expected preflight output

```text
EWS connectivity test 0.1.0
Target: https://email.bluteam.ir/EWS/Exchange.asmx
Mode: preflight only (no credentials)

PASS DNS email.bluteam.ir — 172.16.81.39 (private) — internal network/VPN required (0 ms)
PASS TCP 443 — TCP 443 reachable (7 ms)
PASS TLS certificate — commonName=bluteam.ir; expires 2027-04-28 (145 days); TLSv1.3; 14 SAN(s) (37 ms)
PASS OWA version — 15.2.2562.57 (Exchange Server SE) (75 ms)
PASS EWS endpoint — HTTP 401 (auth required); advertised: NTLM, Negotiate; front-end C-SY-PR-EXCH1 (10 ms)
PASS Autodiscover — autodiscover.bluteam.ir -> 172.16.81.39, 172.16.81.41; endpoint HTTP 401 (109 ms)

Summary: 6 passed, 0 warnings, 0 failed, 0 skipped (0.2 s)
Result: OK.
```

## Safety rules

- Read-only by default.
- **Lockout guard:** an authentication failure stops the run immediately. Do not reconnect with a
  wrong password in a loop; repeated failures can lock an AD account.
- Write tests are opt-in (`--allow-write`) and create/delete only named test objects.
- The pull subscription is temporary and is removed in a `finally` block. If removal fails it expires
  on its own.
- The JSON report contains masked identities and no message bodies. Subject previews are included
  only with `--include-samples`, and never for a redacted run.
- No password appears in argv, logs, exception text, or reports.

## Exit codes

| Code | Meaning |
|---|---|
| `0` | All checks passed, or only warnings/skips. |
| `1` | At least one check failed. |
| `2` | Configuration error (missing credentials, invalid options, missing dependencies). |
| `130` | Interrupted. |

## Troubleshooting

| Symptom | Likely cause / action |
|---|---|
| `401 Unauthorized` | Wrong password, wrong username form, EWS disabled for the mailbox, or account locked. Verify the credential in OWA first. Do not retry in a loop. |
| `Connection failed` | Not on the internal network/VPN, firewall blocking 443, or a proxy. `email.bluteam.ir` is a private address. If `HTTPS_PROXY` is set, add the host to `NO_PROXY`. |
| `TLS verification failed` | The certificate or CA chain is not trusted by this machine. Fix trust. `--insecure` is for diagnosis only. |
| `HTTP 404` on EWS | Wrong server or path; check `EWS_URL`. |
| `Exchange throttled` | Wait for the suggested back-off, then retry once. |
| Autodiscover warning | Optional. EWS still works with the explicit URL. |
| Kerberos config error | `uv sync --extra kerberos` and obtain a ticket with `kinit`. |
| `--auth sspi` error | SSPI is Windows-only on this library; use NTLM or Kerberos. |
| Archive skipped | No online archive mailbox, or no permission. This is not an EWS failure. |
| Subscription warning | Another client may hold the subscription limit, or the policy blocks notifications. Reads still work. |

## What this does not test

- Sending, replying, forwarding, or sending calendar invitations. Those need an explicit approval
  design and a separate test.
- A service account's actual rights. Use `--impersonate` only after the admin grants
  `ApplicationImpersonation`.
- AI policy, model hosting or data-residency rules. Confirm those with IT/security before sending
  mail content to any LLM.
- Long-running event delivery. The subscription test proves create/remove, not that events arrive over
  time; that belongs to the integration phase.

## Next steps after a green run

1. Decide the LLM hosting model (cloud API vs self-hosted) and get security approval.
2. Build the `MailProvider` wrapper around EWS and the local index/pipeline.
3. Add the policy gate and audit log before enabling any write automation.
4. Re-run this test whenever the Exchange server, certificate or network path changes.
# Outlook AI application

For local development, install Python 3.13, uv, Node 22 and pnpm 9, then run
`make setup`. Run `make dev-backend` and `make dev-web` in separate terminals.
The development backend uses synthetic mail. `make dev-web-mock` runs the web
client independently using its fixtures.

For Docker, create `./data` and make it writable by container UID 10001
(`sudo install -d -m 0700 -o 10001 -g 10001 ./data` for a new directory on Linux).
Then run `docker compose up --build` and open <http://localhost:8000>. Set the
admin password and configure your mailbox and provider through the UI. Back up
the whole `/data` volume, including `secret.key`; if you supply `APP_SECRET_KEY`,
back up that key separately. Serve behind HTTPS if accessed remotely.

The container needs a route to the private Exchange host. Start with Docker's
bridge network; if your VPN does not route bridge traffic, route the VPN subnet
into Docker or use Linux host networking and remove the Compose port mapping.
For proxied LLM access, configure `HTTPS_PROXY` and set `NO_PROXY` to include
`email.bluteam.ir,172.16.0.0/12,localhost,127.0.0.1`. Codex subscription access
is currently disabled while its inference flow remains unverified.

Run `make lint test` for package checks. Install Chromium with
`pnpm --dir web exec playwright install --with-deps chromium`, then run
`make docker e2e` for the synthetic browser suite. See [live release checks](tests/e2e/LIVE.md)
for the steps requiring real accounts.

# Live release checks

Run the synthetic suite first (`make docker e2e`). Use a dedicated test mailbox
with synthetic mail and no shared users or calendar attendees. Keep credentials and
test outputs outside version control.

1. With the fake mailbox enabled, add a real OpenRouter provider, select a model
   with tool support, and test the connection. Ask for unread mail, a reply draft,
   and a delete. Verify a summary based on the returned messages, a draft in Drafts,
   and a delete approval. Repeat with a real OpenAI-compatible endpoint.
2. With the real mailbox enabled, put the test account's credentials in Settings →
   Mailbox. Test the connection once; correct rejected credentials before retrying.
   Record the Sent Items count and latest message IDs. Run `uv run pytest
   packages/tools/tests -m live` with the test mailbox's `EWS_*` variables loaded.
3. Repeat the browser scenarios against this mailbox. Decline a deletion, check that
   the message remains, then approve it and check Deleted Items. Verify Drafts and
   compare Sent Items with the baseline. Restore the synthetic fixtures afterward.
4. Codex is currently disabled. If a future build enables it, complete login using
   the pasted callback URL and verify a streaming run with a read-only tool.

Record provider/model, image revision, and pass/fail results without including mail
content, credentials, or callback URLs. Tag the release after the checks pass.

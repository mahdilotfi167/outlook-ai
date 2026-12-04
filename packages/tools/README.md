# Outlook Tools

Install from the repository root with `uv pip install -e 'packages/tools[dev]'` in an activated virtual environment. The MCP catalog is generated with `outlook-tools catalog > docs/contracts/tools.json`.

## MCP clients

Stdio, with a synthetic mailbox:

```json
{"mcpServers":{"outlook":{"command":"outlook-tools","args":["serve","--fake"]}}}
```

For Streamable HTTP, start `outlook-tools serve --transport http --port 8000 --fake` and configure the client:

```json
{"mcpServers":{"outlook":{"url":"http://127.0.0.1:8000/mcp"}}}
```

The standalone HTTP command binds to loopback and has no authentication. To use Exchange, omit `--fake` and supply `EWS_SERVER`, `EWS_EMAIL`, `EWS_USERNAME`, and `EWS_PASSWORD` in the environment or `.env`. Run `outlook-tools check` to test connectivity. `EWS_AUTH` defaults to `ntlm`, and `EWS_TIMEZONE` defaults to `Asia/Tehran`. Set `APP_DATA_DIR` to change the handle database location (default `data`). Exchange requests bypass proxies.

For in-process use, pass `build_server(settings_provider, state_dir=...)` to your MCP client. The callable is evaluated per call. `build_server(backend="fake")` uses synthetic mail without credentials. Draft and calendar writes never send email or invitations.

## Tests

`pytest packages/tools/tests` runs offline. Run `pytest packages/tools/tests/contract -m live` only against a dedicated Exchange test mailbox with the `EWS_*` settings above. The live contract checks the Sent Items count and moves its test folder and drafts to Deleted Items during cleanup.

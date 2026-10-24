# Anlyzr integration with ChatGPT

Updated 20 October 2026. Backend tool discovery is authoritative; package presence is not proof of a successful connection in the external application.

## Desktop plugin for locally executing chats

Use the portable package at `plugins/anlyzr-openai/`. It contains root `plugin.json`, root `mcp.json` and a self-contained Node 22+ bridge under `server/`. Build or refresh it with `node scripts/build-plugin.mjs` after installing repository dependencies.

Configure `ANLYZR_API_URL` and `ANLYZR_API_KEY` in the desktop application's environment before launching it, or use the personal settings generated in Anlyzr Settings. Use an Anlyzr MCP token, not a provider key. Generated personal settings contain credentials and must stay outside source control.

Install the package through a local plugin marketplace. The documented marketplace locations are repository `.agents/plugins/marketplace.json` and personal `~/.agents/plugins/marketplace.json`. A local marketplace entry identifies this package's absolute directory. The application installs a cached copy, so refresh/reinstall after rebuilding. A standalone `chatgpt-mcp.json` in an assumed application-data directory is not the installation workflow.

The package's `mcp.json` uses the built-in `${PLUGIN_ROOT}` placeholder and launches the bundled bridge with Node. The bridge obtains all tools and results from the authenticated backend SSE relay. It stores no project state. A settings download alone does not include the manifest or server bundle.

Local-MCP public directory submission is separate from private installation and currently has approved-partner eligibility requirements. No submission is performed by this project or this completion work.

Sources: [portable package structure and local marketplaces](https://developers.openai.com/plugins/build/plugins), [desktop-only MCP packages](https://developers.openai.com/plugins/deploy/desktop-only).

## Custom GPT Actions with API-key authentication

For the OpenAPI route, use `docs/integrations/chatgpt/openapi.yaml`, also downloadable in Settings. Set the server origin to your deployed Anlyzr public HTTPS origin. `localhost` cannot serve a cloud-hosted action. Configure API-key authentication using the `X-API-Key` header and an Anlyzr token. Start with a read-only token; write actions require `mcp:write` and current workspace permissions.

The contract includes project inspection, project creation, autonomous validation, pivot branches and persisted SWOT CRUD. SWOT updates/deletion require the current saved version and reject stale requests with HTTP 409. An evidence association does not change its original status. A draft SWOT or generated hypothesis is not observed customer evidence.

The embedded Settings contract is kept identical to the YAML by `python scripts/validate-openapi-contract.py`.

## Cloud custom MCP connections

The cloud custom-MCP flow uses a server URL or secure tunnel and offers OAuth/no-auth connection modes. The current Anlyzr relay requires scoped credentials and is not an anonymous service. Do not select no-auth or publish credentials in a URL to bypass that requirement. A fixed API-key header is not interchangeable with OAuth linking. The desktop plugin and Custom GPT Actions routes above are the provided integration paths; cloud OAuth linking requires a separate authorization-server integration if that distribution mode is chosen.

Sources: [cloud custom MCP setup](https://developers.openai.com/api/docs/guides/custom-mcp-server), [MCP user authentication](https://developers.openai.com/plugins/build/auth).

## Acceptance after installing a client

1. Confirm authenticated discovery against `/api/mcp/health` and the expected API origin.
2. Inspect a project and compare the saved backend/UI result.
3. With a write-scoped token and an authorized role, create/edit a SWOT entry and reload it in the application.
4. Verify a read-only token cannot mutate data and a revoked token/session loses access.
5. Exercise stream completion and reconnect through the actual deployed reverse proxy.

Local bridge and API tests verify the implementation without provider API keys. Actual client installation, workspace policy, public HTTPS and provider execution remain separately recorded acceptance results.

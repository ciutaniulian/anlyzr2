# Anlyzr desktop plugin

This portable package connects a locally executing ChatGPT Work/Codex thread to the authenticated Anlyzr backend. It contains a bundled Node 22+ bridge and needs no package installation at runtime. All tools and results come from the backend.

Before launching the desktop application, configure `ANLYZR_API_URL` and `ANLYZR_API_KEY` in its environment. Use an Anlyzr scoped token from Settings, not an OpenAI/provider key. A read-only token can inspect projects and saved SWOT; writes also require `mcp:write` and the user's current workspace permission. Never commit credentials into this package. Missing credentials cause the bridge to exit with an actionable error.

For local/private installation, expose this directory through a local plugin marketplace and install its cached copy. Use `marketplace.example.json` as a repository catalog at `.agents/plugins/marketplace.json`, merging its entry with any existing catalog. The source path is relative to the repository root. Personal catalogs can live at `~/.agents/plugins/marketplace.json`; their paths are relative to the personal marketplace root. Install the plugin before using it in a locally executing thread. Reinstall or refresh the installed copy after rebuilding the package.

Rebuild with `node scripts/build-plugin.mjs` from the repository. The bundle includes the MCP SDK used by `scripts/anlyzr-mcp.ts`; it forwards SSE messages and does not implement an alternative local data store.

This is a desktop plugin package, not a promise that a standalone `chatgpt-mcp.json` file is auto-discovered. Public directory submission is a separate process and local-MCP submissions currently require approved-partner eligibility. A cloud ChatGPT custom MCP connection has a different authentication flow; use the documented Custom GPT Actions route with its configured public HTTPS origin when working through the API-key OpenAPI integration.

Official references checked 20 October 2026: [portable packaging and local marketplaces](https://developers.openai.com/plugins/build/plugins), [local MCP desktop packages](https://developers.openai.com/plugins/deploy/desktop-only), [cloud custom MCP connections](https://developers.openai.com/api/docs/guides/custom-mcp-server).

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { McpConfiguratorSection } from "./McpConfiguratorSection";
import type { IAuthService } from "../../../services/contracts";
import type { McpRelayHealth } from "../../../services/http/httpMcpService";
import { BASE_URL } from "../../../services/http/httpClient";

describe("McpConfiguratorSection", () => {
  let mockAuthService: IAuthService;

  beforeEach(() => {
    mockAuthService = {
      login: vi.fn(),
      register: vi.fn(),
      forgotPassword: vi.fn(),
      resetPassword: vi.fn(),
      logout: vi.fn(),
      getSession: vi.fn(),
      listApiKeys: vi.fn().mockResolvedValue([{ id: "key-1", name: "Existing client", scopes: ["mcp:read"], createdAt: "2026-09-29T00:00:00Z", expiresAt: null, revokedAt: null }]),
      createApiKey: vi.fn().mockResolvedValue({ id: "key-2", name: "My MCP client", scopes: ["mcp:read"], createdAt: "2026-09-29T00:00:00Z", expiresAt: null, revokedAt: null, apiKey: "anlyzr_live_new_api_key_67890" }),
      revokeApiKey: vi.fn().mockResolvedValue(undefined),
    } as unknown as IAuthService;
  });

  it("does not claim the relay is active without a verified backend handshake", async () => {
    render(<McpConfiguratorSection authService={mockAuthService} />);

    await screen.findByText(/Existing client/);
    expect(screen.queryByText(/Cloud Relay: Active/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Cloud Relay Active/i)).not.toBeInTheDocument();
  });

  it("marks a successful backend handshake active and reports validation availability", async () => {
    const health: McpRelayHealth = {
      status: "ready", serverInfo: { name: "anlyzr-cloud-relay", version: "1.0.0" },
      protocolVersion: "2024-11-05", transport: "sse", capabilities: { tools: { listChanged: false } },
      endpoints: { sse: "/api/mcp/sse", messages: "/api/mcp/messages" }, tools: [], validationAvailable: false,
    };
    const checkRelay = vi.fn().mockResolvedValue(health);
    render(<McpConfiguratorSection authService={mockAuthService} checkRelay={checkRelay} />);
    expect(await screen.findByText("Cloud Relay: Active")).toBeInTheDocument();
    expect(screen.getByText(/Validation board execution: Disabled/)).toBeInTheDocument();
    expect(checkRelay).toHaveBeenCalledWith(expect.any(AbortSignal));
  });

  it("keeps a failed handshake unverified and shows the failure", async () => {
    render(<McpConfiguratorSection authService={mockAuthService} checkRelay={vi.fn().mockRejectedValue(new Error("MCP relay storage unavailable"))} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Relay verification failed: MCP relay storage unavailable");
    expect(screen.getByText("Cloud Relay: Not verified")).toBeInTheDocument();
  });

  it("describes queued validation and an evidence-backed brief without advertising stream analysis", async () => {
    render(<McpConfiguratorSection authService={mockAuthService} />);
    await screen.findByText(/Existing client/);

    expect(screen.getByText(/Queues a durable validation board run/i)).toBeInTheDocument();
    expect(screen.getByText(/evidence-backed project brief/i)).toBeInTheDocument();
    expect(screen.queryByText(/anlyzr_stream_analysis/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/complete production product spec|Runs 4 adversarial agents/i)).not.toBeInTheDocument();
  });

  it("surfaces live SSE and messages endpoints with copy buttons", async () => {
    const onNotice = vi.fn();
    render(<McpConfiguratorSection authService={mockAuthService} onNotice={onNotice} />);
    await screen.findByText(/Existing client/);

    expect(screen.getByText(/Live Cloud Relay Endpoints/i)).toBeInTheDocument();
    expect(screen.getByText(/Server-Sent Events \(SSE\) Streaming Endpoint/i)).toBeInTheDocument();
    expect(screen.getByText(/HTTP JSON-RPC Upstream Messages Endpoint/i)).toBeInTheDocument();

    expect(screen.getAllByText(/\/api\/mcp\/sse/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/\/api\/mcp\/messages/i).length).toBeGreaterThanOrEqual(1);

    const copyButtons = screen.getAllByRole("button", { name: /Copy/i });
    expect(copyButtons.length).toBeGreaterThanOrEqual(2);
  });

  it("shows token metadata, issues a secret once, and revokes it", async () => {
    const onNotice = vi.fn();
    render(<McpConfiguratorSection authService={mockAuthService} onNotice={onNotice} />);

    await waitFor(() => expect(screen.getByText(/Existing client/)).toBeInTheDocument());
    expect(screen.getByText(/Existing token secrets cannot be retrieved/i)).toBeInTheDocument();
    expect(screen.queryByText("anlyzr_live_new_api_key_67890")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /Create token/i }));
    expect(mockAuthService.createApiKey).toHaveBeenCalledWith({ name: "My MCP client", scopes: ["mcp:read"] });
    await userEvent.click(screen.getByRole("button", { name: /Show/i }));
    await waitFor(() => {
      expect(screen.getAllByText("anlyzr_live_new_api_key_67890").length).toBeGreaterThanOrEqual(1);
    });
    expect(onNotice).toHaveBeenCalledWith(expect.stringContaining("Copy it now"));
    await userEvent.click(screen.getByRole("button", { name: "Revoke My MCP client" }));
    expect(mockAuthService.revokeApiKey).toHaveBeenCalledWith("key-2");
    await waitFor(() => expect(screen.getByText(/Existing token secrets cannot be retrieved/i)).toBeInTheDocument());
  });

  it("requires an explicit choice before issuing a write-capable token", async () => {
    render(<McpConfiguratorSection authService={mockAuthService} />);
    await userEvent.click(screen.getByRole("checkbox", { name: /Allow write actions/i }));
    await userEvent.click(screen.getByRole("button", { name: /Create token/i }));
    expect(mockAuthService.createApiKey).toHaveBeenCalledWith({
      name: "My MCP client",
      scopes: ["mcp:read", "mcp:write"],
    });
  });

  it("renders Cursor configuration snippet with native SSE transport", async () => {
    render(<McpConfiguratorSection authService={mockAuthService} />);

    expect(screen.getByText(/"X-API-Key": "anlyzr_live_YOUR_API_KEY_HERE"/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Create token/i }));
    await waitFor(() => expect(screen.getByText(/"X-API-Key": "anlyzr_live_new_api_key_67890"/i)).toBeInTheDocument());

    const expectedEndpoint = new URL(`${BASE_URL}/api/mcp/sse`, window.location.origin).href;
    expect(screen.getByText(/"X-API-Key": "anlyzr_live_new_api_key_67890"/i))
      .toHaveTextContent(`"url": "${expectedEndpoint}"`);
  });

  it("switches to Claude Desktop tab and displays mcp-remote configuration", async () => {
    render(<McpConfiguratorSection authService={mockAuthService} />);

    await userEvent.click(screen.getByRole("button", { name: /Create token/i }));

    const claudeTab = screen.getByRole("button", { name: /Claude Desktop/i });
    await userEvent.click(claudeTab);

    expect(screen.getByText(/"mcp-remote"/i)).toBeInTheDocument();
    expect(screen.getByText(/--header/i)).toBeInTheDocument();
    expect(screen.getByText(/X-API-Key: anlyzr_live_new_api_key_67890/i)).toBeInTheDocument();
  });

  it("switches to Antigravity tab and renders mcp_config.json snippet and install commands", async () => {
    render(<McpConfiguratorSection authService={mockAuthService} />);
    await screen.findByText(/Existing client/);

    const antigravityTab = screen.getByRole("button", { name: /Antigravity/i });
    await userEvent.click(antigravityTab);

    // Verify mcp_config.json snippet
    expect(screen.getByText(/"scripts\/anlyzr-mcp\.ts"/i)).toBeInTheDocument();
    expect(screen.getByText(/"ANLYZR_API_URL"/i)).toBeInTheDocument();
    expect(screen.getByText(/"ANLYZR_API_KEY"/i)).toBeInTheDocument();
    expect(screen.getByText(/"\${ANLYZR_API_KEY}"/i)).toBeInTheDocument();

    // Verify Global and Workspace install command guidance
    expect(screen.getByText(/New-Item -ItemType SymbolicLink/i)).toBeInTheDocument();
    expect(screen.getByText(/ln -s "\$\(pwd\)\/plugins\/anlyzr"/i)).toBeInTheDocument();
    expect(screen.getAllByText(/\.agents\/plugins\/anlyzr/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/mkdir -p \.agents\/plugins\/anlyzr/i)).toBeInTheDocument();
  });

  it("interpolates active API token into Antigravity config snippet", async () => {
    render(<McpConfiguratorSection authService={mockAuthService} />);
    await screen.findByText(/Existing client/);

    await userEvent.click(screen.getByRole("button", { name: /Create token/i }));
    const antigravityTab = screen.getByRole("button", { name: /Antigravity/i });
    await userEvent.click(antigravityTab);

    await waitFor(() => {
      expect(screen.getByText(/"ANLYZR_API_KEY": "anlyzr_live_new_api_key_67890"/i)).toBeInTheDocument();
    });
  });

  it("supports 1-click copy for Antigravity snippet and installation commands", async () => {
    const onNotice = vi.fn();
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, {
      clipboard: { writeText: writeTextMock },
    });

    render(<McpConfiguratorSection authService={mockAuthService} onNotice={onNotice} />);
    await screen.findByText(/Existing client/);

    await userEvent.click(screen.getByRole("button", { name: /Antigravity/i }));

    // Copy JSON
    const copyJsonBtn = screen.getByRole("button", { name: /Copy JSON/i });
    await userEvent.click(copyJsonBtn);
    expect(writeTextMock).toHaveBeenCalledWith(expect.stringContaining("scripts/anlyzr-mcp.ts"));
    expect(onNotice).toHaveBeenCalledWith(expect.stringContaining("MCP Configuration JSON"));

    // Copy Global PowerShell
    const copyPsBtn = screen.getAllByRole("button", { name: /Copy PowerShell/i })[0];
    await userEvent.click(copyPsBtn);
    expect(writeTextMock).toHaveBeenCalledWith(expect.stringContaining("New-Item -ItemType SymbolicLink"));

    // Copy Global Bash
    const copyBashBtn = screen.getAllByRole("button", { name: /Copy Bash/i })[0];
    await userEvent.click(copyBashBtn);
    expect(writeTextMock).toHaveBeenCalledWith(expect.stringContaining("ln -s"));
  });

  it("triggers mcp_config.json download with valid JSON payload for Antigravity", async () => {
    const onNotice = vi.fn();
    window.URL.createObjectURL = vi.fn().mockReturnValue("blob:mock-antigravity-url");
    window.URL.revokeObjectURL = vi.fn();
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    render(<McpConfiguratorSection authService={mockAuthService} onNotice={onNotice} />);
    await screen.findByText(/Existing client/);

    await userEvent.click(screen.getByRole("button", { name: /Antigravity/i }));
    const downloadBtn = screen.getByRole("button", { name: /Download Config/i });
    await userEvent.click(downloadBtn);

    expect(window.URL.createObjectURL).toHaveBeenCalledWith(expect.any(Blob));
    expect(clickSpy).toHaveBeenCalled();
    expect(onNotice).toHaveBeenCalledWith("Downloaded mcp_config.json.");

    clickSpy.mockRestore();
  });

  it("switches to ChatGPT tab and renders desktop MCP snippet and OpenAPI spec", async () => {
    render(<McpConfiguratorSection authService={mockAuthService} />);
    await screen.findByText(/Existing client/);

    const chatGptTab = screen.getByRole("button", { name: /ChatGPT/i });
    await userEvent.click(chatGptTab);

    // Desktop MCP snippet
    expect(screen.getByText(/server\/anlyzr-mcp\.mjs/i)).toBeInTheDocument();
    expect(screen.getByText(/"ANLYZR_API_KEY": "anlyzr_live_YOUR_API_KEY_HERE"/i)).toBeInTheDocument();

    // Custom GPT OpenAPI spec & instructions
    expect(screen.getByText(/openapi: 3\.1\.0/i)).toBeInTheDocument();
    expect(screen.getByText(/Anlyzr Business Validation API/i)).toBeInTheDocument();
    expect(screen.getByText(/\/api\/projects/i)).toBeInTheDocument();
    expect(screen.getByText(/Create new action/i)).toBeInTheDocument();
  });

  it("interpolates active API token into ChatGPT Desktop MCP snippet", async () => {
    render(<McpConfiguratorSection authService={mockAuthService} />);
    await screen.findByText(/Existing client/);

    await userEvent.click(screen.getByRole("button", { name: /Create token/i }));
    const chatGptTab = screen.getByRole("button", { name: /ChatGPT/i });
    await userEvent.click(chatGptTab);

    await waitFor(() => {
      expect(screen.getByText(/"ANLYZR_API_KEY": "anlyzr_live_new_api_key_67890"/i)).toBeInTheDocument();
    });
  });

  it("supports 1-click copy for both ChatGPT Desktop config and OpenAPI spec", async () => {
    const onNotice = vi.fn();
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, {
      clipboard: { writeText: writeTextMock },
    });

    render(<McpConfiguratorSection authService={mockAuthService} onNotice={onNotice} />);
    await screen.findByText(/Existing client/);

    await userEvent.click(screen.getByRole("button", { name: /ChatGPT/i }));

    // Copy Desktop JSON
    const copyDesktopBtn = screen.getByRole("button", { name: /Copy plugin MCP settings/i });
    await userEvent.click(copyDesktopBtn);
    expect(writeTextMock).toHaveBeenCalledWith(expect.stringContaining("server/anlyzr-mcp.mjs"));
    expect(onNotice).toHaveBeenCalledWith(expect.stringContaining("ChatGPT plugin MCP settings"));

    // Copy OpenAPI Spec
    const copyOpenApiBtn = screen.getByRole("button", { name: /Copy OpenAPI Spec/i });
    await userEvent.click(copyOpenApiBtn);
    expect(writeTextMock).toHaveBeenCalledWith(expect.stringContaining("openapi: 3.1.0"));
    expect(onNotice).toHaveBeenCalledWith(expect.stringContaining("OpenAPI Specification"));
  });

  it("supports 1-click download for both ChatGPT Desktop config and Custom GPT OpenAPI schema", async () => {
    const onNotice = vi.fn();
    window.URL.createObjectURL = vi.fn().mockReturnValue("blob:mock-chatgpt-url");
    window.URL.revokeObjectURL = vi.fn();
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    render(<McpConfiguratorSection authService={mockAuthService} onNotice={onNotice} />);
    await screen.findByText(/Existing client/);

    await userEvent.click(screen.getByRole("button", { name: /ChatGPT/i }));

    // Download Desktop config
    const downloadDesktopBtn = screen.getByRole("button", { name: /Download plugin settings/i });
    await userEvent.click(downloadDesktopBtn);
    expect(window.URL.createObjectURL).toHaveBeenCalledWith(expect.any(Blob));
    expect(clickSpy).toHaveBeenCalled();
    expect(onNotice).toHaveBeenCalledWith("Downloaded mcp.json.");

    // Download OpenAPI spec
    const downloadOpenApiBtn = screen.getByRole("button", { name: /Download OpenAPI Spec/i });
    await userEvent.click(downloadOpenApiBtn);
    expect(window.URL.createObjectURL).toHaveBeenCalledWith(expect.any(Blob));
    expect(onNotice).toHaveBeenCalledWith("Downloaded openapi.yaml.");

    clickSpy.mockRestore();
  });

  it("switches to CLI / Stdio tab and displays execution commands", async () => {
    render(<McpConfiguratorSection authService={mockAuthService} />);

    const cliTab = screen.getByRole("button", { name: /CLI \/ Stdio/i });
    await userEvent.click(cliTab);

    expect(screen.getByText(/# Connect to Anlyzr MCP via SSE or Stdio/i)).toBeInTheDocument();
    expect(screen.getByText(/curl -N -H "Accept: text\/event-stream"/i)).toBeInTheDocument();
    expect(screen.getByText(/npm run mcp/i)).toBeInTheDocument();
  });

  it("renders all registered MCP agent tools", async () => {
    render(<McpConfiguratorSection authService={mockAuthService} />);
    await screen.findByText(/Existing client/);

    expect(screen.getByText("anlyzr_inspect_project")).toBeInTheDocument();
    expect(screen.getByText("anlyzr_validate_hypothesis")).toBeInTheDocument();
    expect(screen.queryByText("anlyzr_stream_analysis")).not.toBeInTheDocument();
    expect(screen.getByText("anlyzr_get_verdict")).toBeInTheDocument();
    expect(screen.getByText("anlyzr_create_idea")).toBeInTheDocument();
    expect(screen.getByText("anlyzr_branch_pivot")).toBeInTheDocument();
    expect(screen.getByText("anlyzr_export_build_spec")).toBeInTheDocument();
  });
});

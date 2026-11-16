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
      listApiKeys: vi.fn().mockResolvedValue([
        { id: "key-1", name: "Existing client", scopes: ["mcp:read"], createdAt: "2026-09-29T00:00:00Z", expiresAt: null, revokedAt: null },
        { id: "key-2", name: "Cursor client", scopes: ["mcp:read"], createdAt: "2026-09-30T00:00:00Z", expiresAt: null, revokedAt: null },
      ]),
      createApiKey: vi.fn().mockResolvedValue({
        id: "key-3",
        name: "My MCP client",
        scopes: ["mcp:read"],
        createdAt: "2026-10-01T00:00:00Z",
        expiresAt: null,
        revokedAt: null,
        apiKey: "anlyzr_live_new_api_key_67890",
      }),
      revokeApiKey: vi.fn().mockResolvedValue(undefined),
    } as unknown as IAuthService;
  });

  it("renders the compact MCP bar with active connection count and keeps relay unverified without handshake", async () => {
    render(<McpConfiguratorSection authService={mockAuthService} />);

    expect(await screen.findByText("2 connections")).toBeInTheDocument();
    expect(screen.getByText("MCP")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Configure Anlyzr MCP" })).toBeInTheDocument();
    expect(screen.queryByText(/Cloud Relay: Active/i)).not.toBeInTheDocument();
  });

  it("marks a successful backend handshake active and reports validation availability", async () => {
    const health: McpRelayHealth = {
      status: "ready",
      serverInfo: { name: "anlyzr-cloud-relay", version: "1.0.0" },
      protocolVersion: "2024-11-05",
      transport: "sse",
      capabilities: { tools: { listChanged: false } },
      endpoints: { sse: "/api/mcp/sse", messages: "/api/mcp/messages" },
      tools: [],
      validationAvailable: false,
    };
    const checkRelay = vi.fn().mockResolvedValue(health);
    render(<McpConfiguratorSection authService={mockAuthService} checkRelay={checkRelay} />);
    expect(await screen.findByText("Cloud Relay: Active")).toBeInTheDocument();
    expect(screen.getByText(/Validation board execution: Disabled/)).toBeInTheDocument();
    expect(checkRelay).toHaveBeenCalledWith(expect.any(AbortSignal));
  });

  it("keeps a failed handshake unverified and shows the failure", async () => {
    render(
      <McpConfiguratorSection
        authService={mockAuthService}
        checkRelay={vi.fn().mockRejectedValue(new Error("MCP relay storage unavailable"))}
      />
    );
    expect(await screen.findByRole("alert")).toHaveTextContent("Relay verification failed: MCP relay storage unavailable");
    expect(screen.getByText("Cloud Relay: Not verified")).toBeInTheDocument();
  });

  it("opens the Anlyzr MCP modal showing all third-party agent cards and closes on Done", async () => {
    render(<McpConfiguratorSection authService={mockAuthService} />);
    await screen.findByText("2 connections");

    await userEvent.click(screen.getByRole("button", { name: "Configure Anlyzr MCP" }));

    expect(screen.getByRole("dialog", { name: "Anlyzr MCP" })).toBeInTheDocument();
    expect(screen.getByText("Integrate Anlyzr MCP with third-party agents")).toBeInTheDocument();
    expect(screen.getByText(/There are different ways to integrate/i)).toBeInTheDocument();

    for (const label of ["Claude Code", "Codex", "Cursor", "VS Code", "Xcode", "Kiro", "Other AI tools"]) {
      expect(screen.getByRole("button", { name: new RegExp(label, "i") })).toBeInTheDocument();
    }
    expect(screen.getByRole("button", { name: /Install manually/i })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Done" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Anlyzr MCP" })).not.toBeInTheDocument());
  });

  it("allows creating, showing, and revoking API tokens inside an agent view", async () => {
    const onNotice = vi.fn();
    render(<McpConfiguratorSection authService={mockAuthService} onNotice={onNotice} defaultOpen />);
    await screen.findByText("2 connections");

    await userEvent.click(screen.getByRole("button", { name: /Cursor/i }));
    expect(screen.getByText(/Existing token secrets cannot be retrieved/i)).toBeInTheDocument();
    expect(screen.queryByText("anlyzr_live_new_api_key_67890")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /Create token/i }));
    expect(mockAuthService.createApiKey).toHaveBeenCalledWith({ name: "My MCP client", scopes: ["mcp:read"] });

    await userEvent.click(screen.getByRole("button", { name: /Show/i }));
    await waitFor(() => {
      expect(screen.getAllByText(/anlyzr_live_new_api_key_67890/).length).toBeGreaterThanOrEqual(1);
    });
    expect(onNotice).toHaveBeenCalledWith(expect.stringContaining("Copy it now"));

    await userEvent.click(screen.getByRole("button", { name: "Revoke My MCP client" }));
    expect(mockAuthService.revokeApiKey).toHaveBeenCalledWith("key-3");
    await waitFor(() => expect(screen.getByText(/Existing token secrets cannot be retrieved/i)).toBeInTheDocument());
  });

  it("requires an explicit choice before issuing a write-capable token", async () => {
    render(<McpConfiguratorSection authService={mockAuthService} defaultOpen />);
    await userEvent.click(screen.getByRole("button", { name: /Claude Code/i }));
    await userEvent.click(screen.getByRole("checkbox", { name: /Allow write actions/i }));
    await userEvent.click(screen.getByRole("button", { name: /Create token/i }));
    expect(mockAuthService.createApiKey).toHaveBeenCalledWith({
      name: "My MCP client",
      scopes: ["mcp:read", "mcp:write"],
    });
  });

  it("renders Cursor configuration snippet with SSE endpoint and interpolates generated token", async () => {
    render(<McpConfiguratorSection authService={mockAuthService} defaultOpen />);
    await userEvent.click(screen.getByRole("button", { name: /Cursor/i }));

    expect(screen.getByText(/"X-API-Key": "anlyzr_live_YOUR_API_KEY_HERE"/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Create token/i }));
    await waitFor(() =>
      expect(screen.getByText(/"X-API-Key": "anlyzr_live_new_api_key_67890"/i)).toBeInTheDocument()
    );

    const expectedEndpoint = new URL(`${BASE_URL}/api/mcp/sse`, window.location.origin).href;
    expect(screen.getByText(/"X-API-Key": "anlyzr_live_new_api_key_67890"/i)).toHaveTextContent(
      `"url": "${expectedEndpoint}"`
    );
  });

  it("switches to Install manually view and displays endpoints, CLI commands, and registered tools", async () => {
    render(<McpConfiguratorSection authService={mockAuthService} defaultOpen />);
    await userEvent.click(screen.getByRole("button", { name: /Install manually/i }));

    expect(screen.getByText(/Server-Sent Events \(SSE\) Endpoint/i)).toBeInTheDocument();
    expect(screen.getByText(/HTTP JSON-RPC Messages Endpoint/i)).toBeInTheDocument();
    expect(screen.getByText(/curl -N -H "Accept: text\/event-stream"/i)).toBeInTheDocument();
    expect(screen.getByText(/npm run mcp/i)).toBeInTheDocument();

    for (const tool of [
      "anlyzr_inspect_project",
      "anlyzr_validate_hypothesis",
      "anlyzr_get_verdict",
      "anlyzr_create_idea",
      "anlyzr_branch_pivot",
      "anlyzr_export_build_spec",
    ]) {
      expect(screen.getByText(tool)).toBeInTheDocument();
    }
    expect(screen.queryByText("anlyzr_stream_analysis")).not.toBeInTheDocument();
  });

  it("navigates Other AI tools (Antigravity, ChatGPT, Claude Desktop) and supports Back to agents", async () => {
    render(<McpConfiguratorSection authService={mockAuthService} defaultOpen />);
    await userEvent.click(screen.getByRole("button", { name: /Other AI tools/i }));

    expect(screen.getByText(/"scripts\/anlyzr-mcp\.ts"/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /ChatGPT/i }));
    expect(screen.getByText(/server\/anlyzr-mcp\.mjs/i)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /Claude Desktop/i }));
    expect(screen.getByText(/"mcp-remote"/i)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /Back to agents/i }));
    expect(screen.getByText("Integrate Anlyzr MCP with third-party agents")).toBeInTheDocument();
  });
});

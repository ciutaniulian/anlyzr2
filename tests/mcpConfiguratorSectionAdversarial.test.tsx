import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { McpConfiguratorSection } from "../src/features/settings/components/McpConfiguratorSection";
import type { IAuthService } from "../src/services/contracts";

describe("McpConfiguratorSection Adversarial Suite", () => {
  let mockAuthService: IAuthService;

  beforeEach(() => {
    mockAuthService = {
      login: vi.fn(),
      register: vi.fn(),
      loginWithOAuth: vi.fn(),
      forgotPassword: vi.fn(),
      resetPassword: vi.fn(),
      logout: vi.fn(),
      getSession: vi.fn(),
      listApiKeys: vi.fn().mockResolvedValue([
        {
          id: "key-1",
          name: "Initial Key",
          scopes: ["mcp:read"],
          createdAt: "2026-10-01T00:00:00Z",
          expiresAt: null,
          revokedAt: null,
        },
      ]),
      createApiKey: vi.fn().mockResolvedValue({
        id: "key-new",
        name: "Test Client",
        scopes: ["mcp:read", "mcp:write"],
        createdAt: "2026-10-19T00:00:00Z",
        expiresAt: null,
        revokedAt: null,
        apiKey: "anlyzr_live_secret_key_12345",
      }),
      revokeApiKey: vi.fn().mockResolvedValue(undefined),
    };
  });

  it("verifies all 5 tabs mount and unmount smoothly across cyclical navigation", async () => {
    render(<McpConfiguratorSection authService={mockAuthService} />);
    await screen.findByText(/Initial Key/);

    const tabs = [
      { name: /Cursor/i, testText: /.cursor\/mcp.json/i },
      { name: /Claude Desktop/i, testText: /mcp-remote/i },
      { name: /Antigravity/i, testText: /scripts\/anlyzr-mcp\.ts/i },
      { name: /ChatGPT/i, testText: /ChatGPT Desktop/i },
      { name: /CLI \/ Stdio/i, testText: /Connect to Anlyzr MCP via SSE or Stdio/i },
    ];

    // Cycle through all tabs forward and backward 3 times
    for (let cycle = 0; cycle < 3; cycle++) {
      for (const tab of tabs) {
        const tabBtn = screen.getByRole("button", { name: tab.name });
        await userEvent.click(tabBtn);
        expect(screen.getAllByText(tab.testText).length).toBeGreaterThanOrEqual(1);
      }
      for (let i = tabs.length - 1; i >= 0; i--) {
        const tab = tabs[i];
        const tabBtn = screen.getByRole("button", { name: tab.name });
        await userEvent.click(tabBtn);
        expect(screen.getAllByText(tab.testText).length).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it("empirically verifies downloads and validates contents for all 5 download targets", async () => {
    const downloadedFiles: { filename: string; content: string; mimeType: string }[] = [];

    // Intercept Blob and URL creation
    window.URL.createObjectURL = vi.fn().mockImplementation(() => {
      return "blob:mock-url";
    });
    window.URL.revokeObjectURL = vi.fn();

    const anchorSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      // Capture the download target and blob
      const filename = this.download;
      downloadedFiles.push({
        filename,
        content: "captured", // will test content extraction via FileReader or Blob text
        mimeType: "",
      });
    });

    // Also spy on Blob constructor
    const originalBlob = globalThis.Blob;
    const blobCaptures: { content: string; type: string }[] = [];
    class MockBlob extends originalBlob {
      constructor(blobParts?: BlobPart[], options?: BlobPropertyBag) {
        super(blobParts, options);
        const textContent = blobParts ? blobParts.map((p) => String(p)).join("") : "";
        blobCaptures.push({ content: textContent, type: options?.type || "" });
      }
    }
    globalThis.Blob = MockBlob as unknown as typeof Blob;

    try {
      render(<McpConfiguratorSection authService={mockAuthService} />);
      await screen.findByText(/Initial Key/);

      // 1. Target: Cursor -> cursor-mcp.json
      await userEvent.click(screen.getByRole("button", { name: /Cursor/i }));
      await userEvent.click(screen.getByRole("button", { name: /Download Config/i }));
      expect(downloadedFiles[downloadedFiles.length - 1].filename).toBe("cursor-mcp.json");
      const cursorBlob = blobCaptures[blobCaptures.length - 1];
      expect(cursorBlob.type).toBe("application/json");
      const cursorJson = JSON.parse(cursorBlob.content);
      expect(cursorJson.mcpServers.anlyzr.url).toContain("/api/mcp/sse");
      expect(cursorJson.mcpServers.anlyzr.headers["X-API-Key"]).toBe("anlyzr_live_YOUR_API_KEY_HERE");

      // 2. Target: Claude -> claude_desktop_config.json
      await userEvent.click(screen.getByRole("button", { name: /Claude Desktop/i }));
      await userEvent.click(screen.getByRole("button", { name: /Download Config/i }));
      expect(downloadedFiles[downloadedFiles.length - 1].filename).toBe("claude_desktop_config.json");
      const claudeBlob = blobCaptures[blobCaptures.length - 1];
      expect(claudeBlob.type).toBe("application/json");
      const claudeJson = JSON.parse(claudeBlob.content);
      expect(claudeJson.mcpServers.anlyzr.command).toBe("npx");
      expect(claudeJson.mcpServers.anlyzr.args).toContain("mcp-remote");

      // 3. Target: Antigravity -> mcp_config.json
      await userEvent.click(screen.getByRole("button", { name: /Antigravity/i }));
      await userEvent.click(screen.getByRole("button", { name: /Download Config/i }));
      expect(downloadedFiles[downloadedFiles.length - 1].filename).toBe("mcp_config.json");
      const agBlob = blobCaptures[blobCaptures.length - 1];
      expect(agBlob.type).toBe("application/json");
      const agJson = JSON.parse(agBlob.content);
      expect(agJson.mcpServers.anlyzr.args).toContain("scripts/anlyzr-mcp.ts");
      expect(agJson.mcpServers.anlyzr.env.ANLYZR_KEY || agJson.mcpServers.anlyzr.env.ANLYZR_API_KEY).toBeDefined();

      // 4. Target: ChatGPT Desktop -> mcp.json
      await userEvent.click(screen.getByRole("button", { name: /ChatGPT/i }));
      await userEvent.click(screen.getByRole("button", { name: /Download plugin settings/i }));
      expect(downloadedFiles[downloadedFiles.length - 1].filename).toBe("mcp.json");
      const chatgptBlob = blobCaptures[blobCaptures.length - 1];
      expect(chatgptBlob.type).toBe("application/json");
      const chatgptJson = JSON.parse(chatgptBlob.content);
      expect(chatgptJson.mcpServers.anlyzr.command).toBe("node");
      expect(chatgptJson.mcpServers.anlyzr.args).toContain("${PLUGIN_ROOT}/server/anlyzr-mcp.mjs");

      // 5. Target: ChatGPT OpenAPI -> openapi.yaml
      await userEvent.click(screen.getByRole("button", { name: /Download OpenAPI Spec/i }));
      expect(downloadedFiles[downloadedFiles.length - 1].filename).toBe("openapi.yaml");
      const openapiBlob = blobCaptures[blobCaptures.length - 1];
      expect(openapiBlob.type).toBe("text/yaml;charset=utf-8");
      expect(openapiBlob.content).toContain("openapi: 3.1.0");
      expect(openapiBlob.content).toContain("/api/projects");
      expect(openapiBlob.content).toContain("apiKeyAuth");

      // Total files downloaded: 5
      expect(downloadedFiles.length).toBe(5);
    } finally {
      globalThis.Blob = originalBlob;
      anchorSpy.mockRestore();
    }
  });

  it("verifies API key generation propagates into all 5 tab configurations", async () => {
    render(<McpConfiguratorSection authService={mockAuthService} />);
    await screen.findByText(/Initial Key/);

    // Create token
    await userEvent.click(screen.getByRole("button", { name: /Create token/i }));
    await waitFor(() => {
      expect(mockAuthService.createApiKey).toHaveBeenCalled();
    });

    const activeKey = "anlyzr_live_secret_key_12345";

    // Tab 1: Cursor
    await userEvent.click(screen.getByRole("button", { name: /Cursor/i }));
    expect(screen.getByText(new RegExp(activeKey))).toBeInTheDocument();

    // Tab 2: Claude
    await userEvent.click(screen.getByRole("button", { name: /Claude Desktop/i }));
    expect(screen.getByText(new RegExp(`X-API-Key: ${activeKey}`))).toBeInTheDocument();

    // Tab 3: Antigravity
    await userEvent.click(screen.getByRole("button", { name: /Antigravity/i }));
    expect(screen.getByText(new RegExp(`"ANLYZR_API_KEY": "${activeKey}"`))).toBeInTheDocument();

    // Tab 4: ChatGPT
    await userEvent.click(screen.getByRole("button", { name: /ChatGPT/i }));
    expect(screen.getByText(new RegExp(`"ANLYZR_API_KEY": "${activeKey}"`))).toBeInTheDocument();

    // Tab 5: CLI
    await userEvent.click(screen.getByRole("button", { name: /CLI \/ Stdio/i }));
    expect(screen.getByText(new RegExp(`X-API-Key: ${activeKey}`))).toBeInTheDocument();
  });

  it("verifies all clipboard copy buttons invoke navigator.clipboard across tabs", async () => {
    const clipboardCalls: string[] = [];
    const writeTextMock = vi.fn().mockImplementation((text: string) => {
      clipboardCalls.push(text);
      return Promise.resolve();
    });
    Object.assign(navigator, {
      clipboard: { writeText: writeTextMock },
    });

    render(<McpConfiguratorSection authService={mockAuthService} />);
    await screen.findByText(/Initial Key/);

    // 1. Copy SSE endpoint
    await userEvent.click(screen.getByRole("button", { name: /Copy SSE URL/i }));
    expect(clipboardCalls[clipboardCalls.length - 1]).toContain("/api/mcp/sse");

    // 2. Copy Messages endpoint
    await userEvent.click(screen.getByRole("button", { name: /Copy Messages URL/i }));
    expect(clipboardCalls[clipboardCalls.length - 1]).toContain("/api/mcp/messages");

    // 3. Create token and copy token
    await userEvent.click(screen.getByRole("button", { name: /Create token/i }));
    await waitFor(() => expect(screen.getByRole("button", { name: /Copy Key/i })).toBeEnabled());
    await userEvent.click(screen.getByRole("button", { name: /Copy Key/i }));
    expect(clipboardCalls[clipboardCalls.length - 1]).toBe("anlyzr_live_secret_key_12345");

    // 4. Cursor tab copy
    await userEvent.click(screen.getByRole("button", { name: /Cursor/i }));
    const copyJsonBtn = screen.getByRole("button", { name: "Copy JSON" });
    await userEvent.click(copyJsonBtn);
    expect(clipboardCalls[clipboardCalls.length - 1]).toContain("anlyzr_live_secret_key_12345");
    expect(screen.getByRole("button", { name: "Copied!" })).toBeInTheDocument();

    // 5. Claude tab copy (after 2.3s timeout resets copy feedback)
    await act(async () => {
      await new Promise((r) => setTimeout(r, 2300));
    });
    await userEvent.click(screen.getByRole("button", { name: /Claude Desktop/i }));
    const claudeCopyBtn = screen.getByRole("button", { name: "Copy JSON" });
    await userEvent.click(claudeCopyBtn);
    expect(clipboardCalls[clipboardCalls.length - 1]).toContain("mcp-remote");

    // 6. Antigravity tab copies
    await act(async () => {
      await new Promise((r) => setTimeout(r, 2300));
    });
    await userEvent.click(screen.getByRole("button", { name: /Antigravity/i }));
    const agCopyBtn = screen.getByRole("button", { name: "Copy JSON" });
    await userEvent.click(agCopyBtn);
    expect(clipboardCalls[clipboardCalls.length - 1]).toContain("scripts/anlyzr-mcp.ts");

    const copyPsButtons = screen.getAllByRole("button", { name: /Copy PowerShell/i });
    expect(copyPsButtons.length).toBe(2);
    await userEvent.click(copyPsButtons[0]);
    expect(clipboardCalls[clipboardCalls.length - 1]).toContain("SymbolicLink");
    await userEvent.click(copyPsButtons[1]);
    expect(clipboardCalls[clipboardCalls.length - 1]).toContain(".agents\\plugins\\anlyzr");

    const copyBashButtons = screen.getAllByRole("button", { name: /Copy Bash/i });
    expect(copyBashButtons.length).toBe(2);
    await userEvent.click(copyBashButtons[0]);
    expect(clipboardCalls[clipboardCalls.length - 1]).toContain("ln -s");
    await userEvent.click(copyBashButtons[1]);
    expect(clipboardCalls[clipboardCalls.length - 1]).toContain("mkdir -p .agents/plugins/anlyzr");

    // 7. ChatGPT tab copies (Desktop JSON, OpenAPI Spec)
    await userEvent.click(screen.getByRole("button", { name: /ChatGPT/i }));
    await userEvent.click(screen.getByRole("button", { name: /Copy plugin MCP settings/i }));
    expect(clipboardCalls[clipboardCalls.length - 1]).toContain("anlyzr-mcp.mjs");

    await userEvent.click(screen.getByRole("button", { name: /Copy OpenAPI Spec/i }));
    expect(clipboardCalls[clipboardCalls.length - 1]).toContain("openapi: 3.1.0");

    expect(clipboardCalls.length).toBe(12);
  });
});

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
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

  it("navigates across all 7 agent cards and Install manually cleanly", async () => {
    render(<McpConfiguratorSection authService={mockAuthService} defaultOpen />);
    await screen.findByText("1 connection");

    const cards = [
      { name: /Claude Code/i, expected: /claude mcp add/i },
      { name: /Codex/i, expected: /codex mcp add/i },
      { name: /Cursor/i, expected: /\.cursor\/mcp\.json/i },
      { name: /VS Code/i, expected: /\.vscode\/mcp\.json/i },
      { name: /Xcode/i, expected: /Xcode MCP Client/i },
      { name: /Kiro/i, expected: /\.kiro\/settings\/mcp\.json/i },
      { name: /Other AI tools/i, expected: /scripts\/anlyzr-mcp\.ts/i },
    ];

    for (const card of cards) {
      await userEvent.click(screen.getByRole("button", { name: card.name }));
      expect(screen.getAllByText(card.expected).length).toBeGreaterThanOrEqual(1);
      await userEvent.click(screen.getByRole("button", { name: /Back to agents/i }));
      expect(screen.getByText("Integrate Anlyzr MCP with third-party agents")).toBeInTheDocument();
    }

    await userEvent.click(screen.getByRole("button", { name: /Install manually/i }));
    expect(screen.getByText(/Server-Sent Events \(SSE\) Endpoint/i)).toBeInTheDocument();
  });

  it("verifies downloads and contents for Cursor, Claude Code, VS Code, Antigravity, ChatGPT, and OpenAPI", async () => {
    const downloadedFiles: string[] = [];
    window.URL.createObjectURL = vi.fn().mockReturnValue("blob:mock-url");
    window.URL.revokeObjectURL = vi.fn();

    const anchorSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      downloadedFiles.push(this.download);
    });

    const originalBlob = globalThis.Blob;
    const blobCaptures: { content: string; type: string }[] = [];
    class MockBlob extends originalBlob {
      constructor(blobParts?: BlobPart[], options?: BlobPropertyBag) {
        super(blobParts, options);
        blobCaptures.push({
          content: blobParts ? blobParts.map((p) => String(p)).join("") : "",
          type: options?.type || "",
        });
      }
    }
    globalThis.Blob = MockBlob as unknown as typeof Blob;

    try {
      render(<McpConfiguratorSection authService={mockAuthService} defaultOpen />);

      await userEvent.click(screen.getByRole("button", { name: /Cursor/i }));
      await userEvent.click(screen.getByRole("button", { name: /Download cursor-mcp\.json/i }));
      expect(downloadedFiles.at(-1)).toBe("cursor-mcp.json");
      expect(JSON.parse(blobCaptures.at(-1)!.content).mcpServers.anlyzr.url).toContain("/api/mcp/sse");

      await userEvent.click(screen.getByRole("button", { name: /Back to agents/i }));
      await userEvent.click(screen.getByRole("button", { name: /VS Code/i }));
      await userEvent.click(screen.getByRole("button", { name: /Download vscode-mcp\.json/i }));
      expect(downloadedFiles.at(-1)).toBe("vscode-mcp.json");
      expect(JSON.parse(blobCaptures.at(-1)!.content).servers.anlyzr.type).toBe("sse");

      await userEvent.click(screen.getByRole("button", { name: /Back to agents/i }));
      await userEvent.click(screen.getByRole("button", { name: /Other AI tools/i }));
      await userEvent.click(screen.getByRole("button", { name: /Download mcp_config\.json/i }));
      expect(downloadedFiles.at(-1)).toBe("mcp_config.json");
      expect(JSON.parse(blobCaptures.at(-1)!.content).mcpServers.anlyzr.args).toContain("scripts/anlyzr-mcp.ts");

      await userEvent.click(screen.getByRole("button", { name: /ChatGPT/i }));
      await userEvent.click(screen.getByRole("button", { name: /Download mcp\.json/i }));
      expect(downloadedFiles.at(-1)).toBe("mcp.json");
      expect(JSON.parse(blobCaptures.at(-1)!.content).mcpServers.anlyzr.args).toContain(
        "${PLUGIN_ROOT}/server/anlyzr-mcp.mjs"
      );

      await userEvent.click(screen.getByRole("button", { name: /Download openapi\.yaml/i }));
      expect(downloadedFiles.at(-1)).toBe("openapi.yaml");
      expect(blobCaptures.at(-1)!.type).toBe("text/yaml;charset=utf-8");
      expect(blobCaptures.at(-1)!.content).toContain("openapi: 3.1.0");
    } finally {
      globalThis.Blob = originalBlob;
      anchorSpy.mockRestore();
    }
  });

  it("propagates newly created API tokens into agent configs and copies endpoints to clipboard", async () => {
    const clipboardCalls: string[] = [];
    Object.assign(navigator, {
      clipboard: {
        writeText: vi.fn().mockImplementation((text: string) => {
          clipboardCalls.push(text);
          return Promise.resolve();
        }),
      },
    });

    render(<McpConfiguratorSection authService={mockAuthService} defaultOpen />);

    await userEvent.click(screen.getByRole("button", { name: /Claude Code/i }));
    await userEvent.click(screen.getByRole("button", { name: /Create token/i }));
    await waitFor(() => expect(mockAuthService.createApiKey).toHaveBeenCalled());

    const activeKey = "anlyzr_live_secret_key_12345";
    expect(screen.getAllByText(new RegExp(activeKey)).length).toBeGreaterThanOrEqual(1);

    await userEvent.click(screen.getByRole("button", { name: /Copy Key/i }));
    expect(clipboardCalls.at(-1)).toBe(activeKey);

    await userEvent.click(screen.getByRole("button", { name: /Copy Command/i }));
    expect(clipboardCalls.at(-1)).toContain(`claude mcp add --transport sse anlyzr`);

    await userEvent.click(screen.getByRole("button", { name: /Install manually/i }));
    await userEvent.click(screen.getByRole("button", { name: /Copy SSE URL/i }));
    expect(clipboardCalls.at(-1)).toContain("/api/mcp/sse");

    await userEvent.click(screen.getByRole("button", { name: /Copy Messages URL/i }));
    expect(clipboardCalls.at(-1)).toContain("/api/mcp/messages");
  });
});

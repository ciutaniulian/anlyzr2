import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthSession } from "../../domain/auth";
import type { IAuthService, IProjectService } from "../../services/contracts";
import { App } from "../../app/App";

const { testState, mockMcpAuthService, mockMcpProjectService } = vi.hoisted(() => {
  const state: { session: AuthSession | null } = { session: null };
  const authSession: AuthSession = {
    user: {
      id: "user-mcp-1",
      name: "Alex Founder",
      email: "alex@anlyzr.dev",
      role: "founder",
      createdAt: new Date().toISOString(),
    },
    token: "jwt-mcp-token",
    expiresAt: new Date(Date.now() + 3600_000).toISOString(),
  };

  const authSvc = {
    getSession: vi.fn(async () => state.session),
    login: vi.fn(async (email: string, password: string) => {
      if (!email || !password) throw new Error("Invalid credentials");
      state.session = { ...authSession, user: { ...authSession.user, email } };
      return state.session;
    }),
    register: vi.fn(async (name: string, email: string) => {
      state.session = { ...authSession, user: { ...authSession.user, name, email } };
      return state.session;
    }),
    logout: vi.fn(async () => {
      state.session = null;
    }),
    forgotPassword: vi.fn(async () => ({ message: "ok", success: true })),
    resetPassword: vi.fn(async () => ({ message: "ok", success: true })),
    listApiKeys: vi.fn(async () => []),
    createApiKey: vi.fn(async () => ({
      id: "key-1",
      name: "Default",
      scopes: ["mcp:read" as const],
      createdAt: new Date().toISOString(),
      expiresAt: null,
      revokedAt: null,
      apiKey: "anlyzr_test",
    })),
    revokeApiKey: vi.fn(async () => {}),
    getMcpDeviceChallenge: vi.fn(async (userCode: string) => ({
      userCode,
      clientName: "Anlyzr MCP CLI / IDE Bridge",
      requestedScopes: ["mcp:read", "mcp:write"],
      status: "pending" as const,
      expiresAt: new Date(Date.now() + 600_000).toISOString(),
    })),
    approveMcpDeviceChallenge: vi.fn(async ({ userCode, approved }) => ({
      status: approved ? ("approved" as const) : ("denied" as const),
      userCode,
      message: approved ? "Device authorization approved." : "Device authorization denied.",
    })),
  } satisfies IAuthService;

  const projectSvc = {
    listProjects: vi.fn(async () => []),
    getProject: vi.fn(async () => null),
    reconcileCampaignDelivery: vi.fn(),
    retryCampaignDelivery: vi.fn(),
  } as unknown as IProjectService;

  return {
    testState: state,
    mockMcpAuthService: authSvc,
    mockMcpProjectService: projectSvc,
  };
});

vi.mock("../../services/serviceFactory", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../services/serviceFactory")>();
  return {
    ...actual,
    usesMockServices: false,
    isDemoMode: false,
    activeAuthService: mockMcpAuthService,
    activeProjectService: mockMcpProjectService,
  };
});

describe("McpDeviceAuthView and /mcp-auth approval route", () => {
  beforeEach(() => {
    testState.session = null;
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("redirects unauthenticated users from /mcp-auth?code=ABCD-EFGH to /login and returns to /mcp-auth?code=ABCD-EFGH after login", async () => {
    const user = userEvent.setup();
    window.history.pushState({}, "", "/mcp-auth?code=ABCD-EFGH");
    render(<App />);

    await waitFor(() => {
      expect(window.location.pathname).toBe("/login");
      expect(window.location.search).toBe(`?returnTo=${encodeURIComponent("/mcp-auth?code=ABCD-EFGH")}`);
    });

    const emailInput = await screen.findByLabelText(/Email/i);
    const passwordInput = screen.getByLabelText(/Password/i);
    await user.type(emailInput, "alex@anlyzr.dev");
    await user.type(passwordInput, "secure-password-123");
    await user.click(screen.getByRole("button", { name: /^Sign in$/i }));

    await waitFor(() => {
      expect(window.location.pathname).toBe("/mcp-auth");
      expect(window.location.search).toBe("?code=ABCD-EFGH");
    });

    expect(await screen.findByRole("heading", { name: /Authorize MCP Client/i })).toBeInTheDocument();
    const codeInput = screen.getByLabelText(/Verification code/i) as HTMLInputElement;
    expect(codeInput.value).toBe("ABCD-EFGH");
    expect(screen.getByText("mcp:read")).toBeInTheDocument();
    expect(screen.getByText("mcp:write")).toBeInTheDocument();
  });

  it("allows an authenticated user to approve a device challenge in one click and displays the Approved confirmation state", async () => {
    const user = userEvent.setup();
    testState.session = {
      user: {
        id: "user-mcp-1",
        name: "Alex Founder",
        email: "alex@anlyzr.dev",
        role: "founder",
        createdAt: new Date().toISOString(),
      },
      token: "jwt-mcp-token",
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    };
    window.history.pushState({}, "", "/mcp-auth?code=FAST-9090");
    render(<App />);

    expect(await screen.findByRole("heading", { name: /Authorize MCP Client/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/Verification code/i)).toHaveValue("FAST-9090");

    await user.click(screen.getByRole("button", { name: /Approve/i }));

    expect(mockMcpAuthService.approveMcpDeviceChallenge).toHaveBeenCalledWith({
      userCode: "FAST-9090",
      approved: true,
      decision: "approve",
    });

    expect(
      await screen.findByText(/Approved — you can return to your IDE \/ terminal/i)
    ).toBeInTheDocument();
  });

  it("allows an authenticated user to deny a device challenge and displays the Denied state", async () => {
    const user = userEvent.setup();
    testState.session = {
      user: {
        id: "user-mcp-1",
        name: "Alex Founder",
        email: "alex@anlyzr.dev",
        role: "founder",
        createdAt: new Date().toISOString(),
      },
      token: "jwt-mcp-token",
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    };
    window.history.pushState({}, "", "/mcp-auth?code=DENY-1111");
    render(<App />);

    expect(await screen.findByRole("heading", { name: /Authorize MCP Client/i })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Deny/i }));

    expect(mockMcpAuthService.approveMcpDeviceChallenge).toHaveBeenCalledWith({
      userCode: "DENY-1111",
      approved: false,
      decision: "deny",
    });

    expect(await screen.findByText(/^Denied$/i)).toBeInTheDocument();
  });
});

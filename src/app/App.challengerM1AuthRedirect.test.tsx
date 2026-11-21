import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthSession } from "../domain/auth";
import type { IAuthService, IProjectService } from "../services/contracts";
import { mockProjects } from "../mocks/mockProjects";
import { App } from "./App";

const { testState, mockNonDemoAuthService, mockNonDemoProjectService } = vi.hoisted(() => {
  const state: { session: AuthSession | null } = { session: null };
  const authSession: AuthSession = {
    user: {
      id: "user-non-demo-1",
      name: "Alex Founder",
      email: "alex@anlyzr.dev",
      role: "founder",
      createdAt: new Date().toISOString(),
    },
    token: "jwt-non-demo-token",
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
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
      revokedAt: null,
      apiKey: "anlyzr_test",
    })),
    revokeApiKey: vi.fn(async () => {}),
  } satisfies IAuthService;

  const projectSvc = {
    listProjects: vi.fn(async () => {
      if (!state.session) return [];
      return structuredClone(mockProjects);
    }),
    getProject: vi.fn(async (id: string) => {
      const found = mockProjects.find((p) => p.id === id) ?? mockProjects[0];
      return structuredClone(found);
    }),
    reconcileCampaignDelivery: vi.fn(),
    retryCampaignDelivery: vi.fn(),
  } as unknown as IProjectService;

  return {
    testState: state,
    mockNonDemoAuthService: authSvc,
    mockNonDemoProjectService: projectSvc,
  };
});

vi.mock("../services/serviceFactory", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../services/serviceFactory")>();
  return {
    ...actual,
    usesMockServices: false,
    isDemoMode: false,
    activeAuthService: mockNonDemoAuthService,
    activeProjectService: mockNonDemoProjectService,
  };
});

vi.mock("../services/http/httpValidationBoardService", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../services/http/httpValidationBoardService")>();
  return {
    ...actual,
    httpValidationBoardService: {
      startRun: vi.fn(),
      getLatestRun: vi.fn(async () => null),
      getRunSnapshot: vi.fn(),
    },
  };
});

describe("Milestone M1 Challenger: Unauthenticated /boards Auth Guard & Redirect Loop Defense", () => {
  beforeEach(async () => {
    testState.session = null;
    vi.clearAllMocks();
    window.history.pushState({}, "", "/boards");
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("Stress 1: unauthenticated visit to /boards strictly redirects to /login?returnTo=/boards without infinite loop", async () => {
    render(<App />);

    // Invariant 1: window.location must redirect to /login with returnTo=/boards
    await waitFor(() => {
      expect(window.location.pathname).toBe("/login");
      expect(window.location.search).toBe(`?returnTo=${encodeURIComponent("/boards")}`);
    }, { timeout: 5000 });

    expect(mockNonDemoAuthService.getSession).toHaveBeenCalled();

    // Invariant 2: Auth view (sign in) must be rendered stably
    expect(await screen.findByRole("heading", { name: /Sign in to Anlyzr/i }, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Sign in$/i })).toBeInTheDocument();

    // Invariant 3: Location remains stable and does not re-trigger an infinite loop
    expect(window.location.pathname).toBe("/login");
    expect(window.location.search).toBe(`?returnTo=${encodeURIComponent("/boards")}`);
  });

  it("Stress 2: unauthenticated visits to aliases /board and /projects/:id/board also guard with returnTo parameter", async () => {
    window.history.pushState({}, "", "/board");
    const { unmount } = render(<App />);

    await waitFor(() => {
      expect(window.location.pathname).toBe("/login");
      expect(window.location.search).toBe(`?returnTo=${encodeURIComponent("/board")}`);
    }, { timeout: 5000 });
    unmount();

    window.history.pushState({}, "", "/projects/proj-b2b/board");
    render(<App />);

    await waitFor(() => {
      expect(window.location.pathname).toBe("/login");
      expect(window.location.search).toBe(`?returnTo=${encodeURIComponent("/projects/proj-b2b/board")}`);
    }, { timeout: 5000 });
  });

  it("Stress 3: successful login resolves returnTo=/boards and safely navigates to active project board", async () => {
    const user = userEvent.setup();
    render(<App />);

    // Wait for redirect to login
    await waitFor(() => {
      expect(window.location.pathname).toBe("/login");
    }, { timeout: 5000 });

    const emailInput = screen.getByLabelText(/Email/i);
    const passwordInput = screen.getByLabelText(/Password/i);
    const submitButton = screen.getByRole("button", { name: /^Sign in$/i });

    await user.type(emailInput, "alex@anlyzr.dev");
    await user.type(passwordInput, "non-demo-password-123");
    await user.click(submitButton);

    expect(mockNonDemoAuthService.login).toHaveBeenCalledWith("alex@anlyzr.dev", "non-demo-password-123");

    // After login with returnTo=/boards, App redirects to /boards and then resolves to active project board
    await waitFor(() => {
      expect(window.location.pathname).toMatch(/^\/projects\/[a-zA-Z0-9_-]+\/board$/);
    }, { timeout: 5000 });

    expect(mockNonDemoProjectService.listProjects).toHaveBeenCalled();
    expect(await screen.findByText("AI Validation Board", {}, { timeout: 5000 })).toBeInTheDocument();
  });
});

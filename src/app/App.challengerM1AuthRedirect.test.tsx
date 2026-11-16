import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockAuthService } from "../services/mock/authService";
import { resetMockState } from "../services/mock/projectService";
import { App } from "./App";

vi.mock("../services/serviceFactory", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../services/serviceFactory")>();
  return {
    ...actual,
    usesMockServices: false,
    isDemoMode: false,
  };
});

describe("Milestone M1 Challenger: Unauthenticated /boards Auth Guard & Redirect Loop Defense", () => {
  beforeEach(async () => {
    resetMockState();
    await mockAuthService.logout();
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
    await user.type(passwordInput, "demo-password-123");
    await user.click(submitButton);

    // After login with returnTo=/boards, App redirects to /boards and then resolves to active project board
    await waitFor(() => {
      expect(window.location.pathname).toMatch(/^\/projects\/[a-zA-Z0-9_-]+\/board$/);
    }, { timeout: 5000 });

    expect(await screen.findByText("AI Validation Board", {}, { timeout: 5000 })).toBeInTheDocument();
  });
});

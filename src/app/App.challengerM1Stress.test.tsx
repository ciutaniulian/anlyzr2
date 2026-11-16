import { act, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockAuthService } from "../services/mock/authService";
import { resetMockState } from "../services/mock/projectService";
import { demoValidationBoardService } from "../services/mock/validationBoardService";
import { activeProjectService } from "../services/serviceFactory";
import { App } from "./App";

describe("Milestone M1 Challenger Stress Suite: App & Board Stability", () => {
  beforeEach(async () => {
    resetMockState();
    await mockAuthService.login("alex@anlyzr.dev", "demo-password-123");
    // Seed a completed validation board run for both proj-fresh and proj-b2b
    await demoValidationBoardService.startRun("proj-fresh");
    await demoValidationBoardService.startRun("proj-b2b");
    window.history.pushState({}, "", "/projects/proj-b2b/board");
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("Stress 1: App mounts on /projects/:id/board with historical completed run and survives 25 rapid background refreshes without unmounting", async () => {
    render(<App />);

    // Validation board loads with historical completed run
    expect(await screen.findByText("AI Validation Board", {}, { timeout: 5000 })).toBeInTheDocument();
    expect(await screen.findByText(/4 of 4 Tasks Complete/i, {}, { timeout: 5000 })).toBeInTheDocument();

    // Board container element
    const boardHeading = screen.getByText("AI Validation Board");
    expect(boardHeading).toBeInTheDocument();

    // Adversarial stress: Rapid background project refreshes
    // In background, activeProjectService.listProjects is invoked rapidly
    for (let i = 0; i < 25; i++) {
      await act(async () => {
        await activeProjectService.listProjects();
      });
    }

    // Invariant: Validation board remains stably mounted in DOM
    expect(screen.getByText("AI Validation Board")).toBeInTheDocument();
    expect(screen.getByText(/4 of 4 Tasks Complete/i)).toBeInTheDocument();

    // Invariant: LoadingState must NEVER replace workspace DOM when projects are loaded
    expect(screen.queryByText(/Redirecting to validation board/i)).toBeNull();
    expect(boardHeading.isConnected).toBe(true);
  });

  it("Stress 2: /boards routes authenticated user to active project board without infinite loop", async () => {
    window.history.pushState({}, "", "/boards");
    render(<App />);

    await waitFor(() => {
      expect(window.location.pathname).toBe("/projects/proj-fresh/board");
    }, { timeout: 5000 });

    expect(await screen.findByText("AI Validation Board", {}, { timeout: 5000 })).toBeInTheDocument();
    expect(await screen.findByText(/4 of 4 Tasks Complete/i, {}, { timeout: 5000 })).toBeInTheDocument();

    // Check that history is stable and not spinning in an infinite loop
    expect(window.location.pathname).toBe("/projects/proj-fresh/board");
  });

  it("Stress 3: rapid cyclical route transitions between /boards, /projects, and /projects/:id/board remain completely stable", async () => {
    window.history.pushState({}, "", "/boards");
    render(<App />);

    // Wait for initial redirect to board
    await waitFor(() => {
      expect(window.location.pathname).toBe("/projects/proj-fresh/board");
    }, { timeout: 5000 });

    // Cyclical route transitions: 8 consecutive switches
    for (let i = 0; i < 8; i++) {
      // Navigate to /projects
      await act(async () => {
        window.history.pushState({}, "", "/projects");
        window.dispatchEvent(new PopStateEvent("popstate"));
      });
      await waitFor(() => {
        expect(window.location.pathname).toBe("/projects");
      });

      // Navigate to /boards (which redirects to active project board)
      await act(async () => {
        window.history.pushState({}, "", "/boards");
        window.dispatchEvent(new PopStateEvent("popstate"));
      });
      await waitFor(() => {
        expect(window.location.pathname).toBe("/projects/proj-fresh/board");
      });
    }

    // Final state check: Board view is active and responsive
    expect(await screen.findByText("AI Validation Board", {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByText(/4 of 4 Tasks Complete/i)).toBeInTheDocument();
  });

  it("Stress 4: /boards safely handles authenticated account with ZERO projects without crashing", async () => {
    // Mock zero projects returned from project service
    vi.spyOn(activeProjectService, "listProjects").mockResolvedValue([]);

    window.history.pushState({}, "", "/boards");
    render(<App />);

    // Invariant: Must redirect to /projects instead of /projects/undefined/board
    await waitFor(() => {
      expect(window.location.pathname).toBe("/projects");
    }, { timeout: 5000 });

    expect(screen.queryByText(/TypeError/i)).toBeNull();
    expect(screen.queryByText(/Cannot read property/i)).toBeNull();
  });

  it("Stress 5: direct parameterized routes /boards/:id and /board/:id resolve directly to board tab", async () => {
    window.history.pushState({}, "", "/boards/proj-b2b");
    const { unmount } = render(<App />);

    expect(await screen.findByText("AI Validation Board", {}, { timeout: 5000 })).toBeInTheDocument();
    unmount();

    window.history.pushState({}, "", "/board/proj-b2b");
    render(<App />);
    expect(await screen.findByText("AI Validation Board", {}, { timeout: 5000 })).toBeInTheDocument();
  });

  it("Stress 6: alias /projects/:id/boards resolves to board tab with validation stage", async () => {
    window.history.pushState({}, "", "/projects/proj-b2b/boards");
    render(<App />);

    expect(await screen.findByText("AI Validation Board", {}, { timeout: 5000 })).toBeInTheDocument();
    expect(await screen.findByText(/4 of 4 Tasks Complete/i, {}, { timeout: 5000 })).toBeInTheDocument();
  });
});

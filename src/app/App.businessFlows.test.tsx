import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { mockAuthService } from "../services/mock/authService";
import { App } from "./App";

describe("App Router & Business Flow Integration", () => {
  beforeEach(async () => {
    // Restore authenticated demo session by default
    await mockAuthService.login("alex@analyzr.dev", "demo-password-123");
  });

  it("renders workspace home with sidebar at / for unauthenticated visitors without login form", async () => {
    await mockAuthService.logout();
    window.history.pushState({}, "", "/");
    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /What business idea are we validating\?/i })).toBeInTheDocument();
    });

    expect(screen.getByRole("navigation", { name: /Primary workspace pages/i })).toBeInTheDocument();
    expect(screen.queryByText(/Sign in to your account/i)).not.toBeInTheDocument();
  });

  it("allows unauthenticated users to access workspace routes directly without forced login redirect", async () => {
    await mockAuthService.logout();
    window.history.pushState({}, "", "/projects/proj-b2b");
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText(/Active Hypothesis/i)).toBeInTheDocument();
    });

    expect(window.location.pathname).toBe("/projects/proj-b2b");
  });

  it("allows users to access login view explicitly when they want to authenticate", async () => {
    await mockAuthService.logout();
    window.history.pushState({}, "", "/login");
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText(/Sign in to your account/i)).toBeInTheDocument();
    });

    await userEvent.click(screen.getByRole("button", { name: /^Sign in$/i }));

    await waitFor(() => {
      expect(window.location.pathname).toBe("/");
    });
  });

  it("renders public validation landing page standalone at /v/:slug without owner banner by default", async () => {
    window.history.pushState({}, "", "/v/contractor-invoice-ai");
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText(/Automate Construction AP Invoicing/i)).toBeInTheDocument();
    });

    expect(screen.queryByText(/Analyzr Public Validation Preview/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Request pilot/i)).toBeInTheDocument();
  });

  it("renders owner preview top banner on /v/:slug when ?preview=true is set", async () => {
    window.history.pushState({}, "", "/v/contractor-invoice-ai?preview=true");
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText(/Automate Construction AP Invoicing/i)).toBeInTheDocument();
    });

    expect(screen.getByText(/Analyzr Public Validation Preview/i)).toBeInTheDocument();
  });

  it("launches first-project onboarding after new user registration", async () => {
    await mockAuthService.logout();
    window.history.pushState({}, "", "/register");
    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /Create your founder workspace/i })).toBeInTheDocument();
    });

    await userEvent.click(screen.getByRole("button", { name: /Create account/i }));

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /What are you thinking about building\?/i })).toBeInTheDocument();
    });
  });

  it("renders project overview with hypothesis and explicit decision controls when authenticated", async () => {
    window.history.pushState({}, "", "/projects/proj-b2b");
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText(/Active Hypothesis/i)).toBeInTheDocument();
    });

    expect(screen.getByText(/Record \/ confirm decision/i)).toBeInTheDocument();
    expect(screen.getByText(/New hypothesis/i)).toBeInTheDocument();
  });
});

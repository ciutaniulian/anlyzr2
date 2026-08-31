import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { mockAuthService } from "../services/mock/authService";
import { App } from "./App";

describe("App Router & Business Flow Integration", () => {
  beforeEach(async () => {
    // Restore authenticated demo session by default
    await mockAuthService.login("alex@analyzr.dev");
  });

  it("renders public validation landing page standalone at /v/:slug", async () => {
    window.history.pushState({}, "", "/v/contractor-invoice-ai");
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText(/Automate Construction AP Invoicing/i)).toBeInTheDocument();
    });

    expect(screen.getByText(/Analyzr Public Validation Preview/i)).toBeInTheDocument();
    expect(screen.getByText(/Request pilot/i)).toBeInTheDocument();
  });

  it("renders auth shell at /login when unauthenticated", async () => {
    await mockAuthService.logout();
    window.history.pushState({}, "", "/login");
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText(/Sign in to Analyzr/i)).toBeInTheDocument();
    });

    expect(screen.getByText(/One-Click Demo Sign In/i)).toBeInTheDocument();
  });

  it("redirects unauthenticated users trying to access private routes to /login", async () => {
    await mockAuthService.logout();
    window.history.pushState({}, "", "/projects/proj-b2b");
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText(/Sign in to Analyzr/i)).toBeInTheDocument();
    });

    expect(screen.queryByText(/Active Hypothesis/i)).not.toBeInTheDocument();
    expect(window.location.pathname).toBe("/login");
  });

  it("allows unauthenticated user to log in and access private workspace", async () => {
    await mockAuthService.logout();
    window.history.pushState({}, "", "/login");
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText(/Sign in to Analyzr/i)).toBeInTheDocument();
    });

    await userEvent.click(screen.getByRole("button", { name: /One-Click Demo Sign In/i }));

    await waitFor(() => {
      expect(screen.getByText(/What business idea are we validating/i)).toBeInTheDocument();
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

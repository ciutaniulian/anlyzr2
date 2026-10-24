import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { mockAuthService } from "../services/mock/authService";
import { App } from "./App";

describe("App Router & Business Flow Integration", () => {
  beforeEach(async () => {
    // Restore authenticated demo session by default
    await mockAuthService.login("alex@anlyzr.dev", "demo-password-123");
  });

  it("renders the workspace homepage at / for unauthenticated visitors", async () => {
    await mockAuthService.logout();
    window.history.pushState({}, "", "/");
    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /What business idea are we validating\?/i })).toBeInTheDocument();
    }, { timeout: 5000 });

    expect(screen.getByRole("textbox", { name: /Ask Anlyzr prompt input/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Your Business Scenarios/i })).toBeInTheDocument();
    expect(screen.queryByText(/Sign in to your account/i)).not.toBeInTheDocument();
  });

  it("renders workspace home with sidebar at / for authenticated users", async () => {
    window.history.pushState({}, "", "/");
    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /What business idea are we validating\?/i })).toBeInTheDocument();
    }, { timeout: 5000 });

    expect(screen.getByRole("navigation", { name: /Primary workspace pages/i })).toBeInTheDocument();
  });

  it("allows unauthenticated users to access workspace routes directly without forced login redirect", async () => {
    await mockAuthService.logout();
    window.history.pushState({}, "", "/projects/proj-b2b");
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText(/Active Hypothesis/i)).toBeInTheDocument();
    }, { timeout: 5000 });

    expect(window.location.pathname).toBe("/projects/proj-b2b");
  });

  it("allows users to access login view explicitly when they want to authenticate", async () => {
    await mockAuthService.logout();
    window.history.pushState({}, "", "/login");
    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /Sign in to Anlyzr/i })).toBeInTheDocument();
    }, { timeout: 5000 });

    await userEvent.type(screen.getByLabelText("Email address"), "alex@anlyzr.dev");
    await userEvent.type(screen.getByLabelText("Password"), "demo-password-123");
    await userEvent.click(screen.getByRole("button", { name: /^Sign in$/i }));

    await waitFor(() => {
      expect(window.location.pathname).toBe("/");
    }, { timeout: 5000 });
  });

  it("renders public validation landing page standalone at /v/:slug without owner banner by default", async () => {
    window.history.pushState({}, "", "/v/contractor-invoice-ai");
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText(/Automate Construction AP Invoicing/i)).toBeInTheDocument();
    }, { timeout: 5000 });

    expect(screen.queryByText(/Anlyzr Public Validation Preview/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Request pilot/i)).toBeInTheDocument();
  });

  it("renders owner preview top banner on /v/:slug when ?preview=true is set", async () => {
    window.history.pushState({}, "", "/v/contractor-invoice-ai?preview=true");
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText(/Automate Construction AP Invoicing/i)).toBeInTheDocument();
    }, { timeout: 5000 });

    expect(screen.getByText(/Anlyzr Public Validation Preview/i)).toBeInTheDocument();
  });

  it("launches first-project onboarding after new user registration", async () => {
    await mockAuthService.logout();
    window.history.pushState({}, "", "/register");
    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /Create your founder workspace/i })).toBeInTheDocument();
    }, { timeout: 5000 });

    await userEvent.type(screen.getByLabelText("Full name"), "New Founder");
    await userEvent.type(screen.getByLabelText("Email address"), "new.founder@example.com");
    await userEvent.type(screen.getByLabelText("Password"), "strong-password-123");
    await userEvent.click(screen.getByRole("button", { name: /Create account/i }));

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /Validate your B2B SaaS idea before building/i })).toBeInTheDocument();
    }, { timeout: 5000 });
  });

  it("renders project overview with hypothesis and explicit decision controls when authenticated", async () => {
    window.history.pushState({}, "", "/projects/proj-b2b");
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText(/Active Hypothesis/i)).toBeInTheDocument();
    }, { timeout: 5000 });

    expect(screen.getByText(/Record \/ confirm decision/i)).toBeInTheDocument();
    expect(screen.getByText(/New hypothesis/i)).toBeInTheDocument();
  });
});

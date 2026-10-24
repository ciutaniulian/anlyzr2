import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { resetMockState } from "../services/mock/projectService";
import { mockAuthService } from "../services/mock/authService";
import { App } from "./App";

describe("App", () => {
  beforeEach(async () => {
    resetMockState();
    await mockAuthService.login("alex@anlyzr.dev", "demo-password-123");
    window.history.pushState({}, "", "/");
  });

  it("renders the workspace home and opens a project route", async () => {
    render(<App />);
    expect(await screen.findByText(/What business idea are we validating/i, {}, { timeout: 5000 })).toBeInTheDocument();

    const projectButtons = screen.getAllByRole("button", { name: /AI invoice reconciliation for construction contractors/i });
    await userEvent.click(projectButtons[0]);
    expect(await screen.findByRole("heading", { name: /AI invoice reconciliation/i }, { timeout: 5000 })).toBeInTheDocument();
    expect(window.location.pathname).toBe("/projects/proj-b2b");
  });

  it("creates a project from the workspace home", async () => {
    render(<App />);
    await screen.findByText(/What business idea are we validating/i, {}, { timeout: 5000 });
    const textarea = screen.getByPlaceholderText(/Describe an idea, audience, or signal/i);
    await userEvent.type(textarea, "Quantum cryptographic security for space satellites");
    await userEvent.click(screen.getByRole("button", { name: /Start validation/i }));

    await waitFor(() => {
      expect(window.location.pathname).toMatch(/^\/projects\/proj-/);
      expect(screen.getByText(/^Project created\.$/i)).toBeInTheDocument();
    }, { timeout: 5000 });
  });

  it("supports command palette keyboard navigation", async () => {
    render(<App />);
    await screen.findByText(/What business idea are we validating/i, {}, { timeout: 5000 });

    await userEvent.keyboard("{Control>}k{/Control}");
    expect(screen.getByRole("dialog", { name: /command palette/i })).toBeInTheDocument();
    await userEvent.keyboard("{ArrowDown}{Enter}");
    expect(window.location.pathname).toBe("/projects");
  });

  it("keeps the demo MCP relay unverified", async () => {
    window.history.pushState({}, "", "/settings");
    render(<App />);

    expect(await screen.findByRole("heading", { name: "AI Integrations" }, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getAllByText(/Anlyzr MCP/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Cloud Relay: Not verified/i)).toBeInTheDocument();
    expect(screen.queryByText(/Cloud Relay: Active/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Coming soon/i)).not.toBeInTheDocument();
  });
});

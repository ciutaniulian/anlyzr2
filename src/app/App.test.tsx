import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { resetMockState } from "../services/mock/projectService";
import { App } from "./App";

describe("App", () => {
  beforeEach(() => {
    resetMockState();
    window.history.pushState({}, "", "/");
  });

  it("renders the workspace home and opens a project route", async () => {
    render(<App />);
    expect(await screen.findByText(/What business idea are we validating/i)).toBeInTheDocument();

    await userEvent.click(screen.getAllByText(/AI invoice reconciliation/i)[0]);
    expect(await screen.findByRole("heading", { name: /AI invoice reconciliation/i })).toBeInTheDocument();
    expect(window.location.pathname).toBe("/projects/proj-b2b");
  });

  it("creates a mock project from the workspace home", async () => {
    render(<App />);
    expect(await screen.findByText(/What business idea are we validating/i)).toBeInTheDocument();

    const textarea = screen.getByPlaceholderText(/Describe an idea, audience, or signal/i);
    await userEvent.type(textarea, "Quantum cryptographic security for space satellites");
    await userEvent.click(screen.getByRole("button", { name: /Analyze/i }));

    await waitFor(() => {
      expect(window.location.pathname).toMatch(/^\/projects\/proj-/);
      expect(screen.getByText(/Mock project created/i)).toBeInTheDocument();
    });
  });

  it("supports command palette keyboard navigation", async () => {
    render(<App />);
    await screen.findByText(/What business idea are we validating/i);

    await userEvent.keyboard("{Control>}k{/Control}");
    expect(screen.getByRole("dialog", { name: /command palette/i })).toBeInTheDocument();
    await userEvent.keyboard("{ArrowDown}{Enter}");
    expect(window.location.pathname).toBe("/projects");
  });

  it("shows MCP preview as coming soon and not connected", async () => {
    window.history.pushState({}, "", "/settings");
    render(<App />);

    expect(await screen.findByRole("heading", { name: "AI Integrations" })).toBeInTheDocument();
    expect(screen.getAllByText("Analyzr MCP").length).toBeGreaterThan(0);
    expect(screen.getByText(/Coming soon/i)).toBeInTheDocument();
    expect(screen.getByText(/Backend required/i)).toBeInTheDocument();
    expect(screen.queryByText(/^Connected$/i)).not.toBeInTheDocument();
  });
});

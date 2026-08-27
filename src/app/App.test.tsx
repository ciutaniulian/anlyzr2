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
    expect(await screen.findByText(/Find the assumptions most likely to kill this idea/i)).toBeInTheDocument();

    await userEvent.click(screen.getAllByRole("button", { name: /AI invoice reconciliation/i })[0]);
    expect(await screen.findByRole("heading", { name: /AI invoice reconciliation/i })).toBeInTheDocument();
    expect(window.location.pathname).toBe("/projects/proj-b2b");
  });

  it("creates a mock project from the projects page", async () => {
    render(<App />);
    await userEvent.click(await screen.findByRole("button", { name: /New business idea/i }));
    expect(await screen.findByRole("heading", { name: /Create a business idea/i })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Create mock project/i }));

    await waitFor(() => expect(window.location.pathname).toMatch(/^\/projects\/proj-/));
    expect(await screen.findByText(/Mock project created/i)).toBeInTheDocument();
  });

  it("supports command palette keyboard navigation", async () => {
    render(<App />);
    await screen.findByText(/Find the assumptions/i);

    await userEvent.keyboard("{Control>}k{/Control}");
    expect(screen.getByRole("dialog", { name: /command palette/i })).toBeInTheDocument();
    await userEvent.keyboard("{ArrowDown}{Enter}");
    expect(window.location.pathname).toBe("/projects");
  });
});

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { mockAuthService } from "../services/mock/authService";
import { resetMockState } from "../services/mock/projectService";
import { parseRoute } from "./routes";
import { App } from "./App";

describe("Milestone R1: Information Architecture & Navigation Consolidation", () => {
  beforeEach(async () => {
    resetMockState();
    await mockAuthService.login("alex@anlyzr.dev", "demo-password-123");
    window.history.pushState({}, "", "/projects/proj-b2b");
  });

  it("seamlessly parses both hierarchical stage routes and legacy tab routes in parseRoute", () => {
    // 1. Stage routes with default tabs
    expect(parseRoute("/projects/proj-1/strategy")).toEqual({
      name: "project",
      projectId: "proj-1",
      tab: "overview",
      stage: "strategy",
    });
    expect(parseRoute("/projects/proj-1/discovery")).toEqual({
      name: "project",
      projectId: "proj-1",
      tab: "evidence",
      stage: "discovery",
    });
    expect(parseRoute("/projects/proj-1/validation")).toEqual({
      name: "project",
      projectId: "proj-1",
      tab: "board",
      stage: "validation",
    });
    expect(parseRoute("/projects/proj-1/verdict")).toEqual({
      name: "project",
      projectId: "proj-1",
      tab: "dossier",
      stage: "verdict",
    });

    // 2. Stage routes with nested sub-tabs
    expect(parseRoute("/projects/proj-1/discovery/research")).toEqual({
      name: "project",
      projectId: "proj-1",
      tab: "research",
      stage: "discovery",
    });
    expect(parseRoute("/projects/proj-1/validation/validate")).toEqual({
      name: "project",
      projectId: "proj-1",
      tab: "validate",
      stage: "validation",
    });
    expect(parseRoute("/projects/proj-1/validation/courtroom")).toEqual({
      name: "project",
      projectId: "proj-1",
      tab: "board",
      stage: "validation",
    });
    expect(parseRoute("/projects/proj-1/verdict/branches")).toEqual({
      name: "project",
      projectId: "proj-1",
      tab: "branches",
      stage: "verdict",
    });

    // 3. Legacy flat tab routes
    expect(parseRoute("/projects/proj-1/research")).toEqual({
      name: "project",
      projectId: "proj-1",
      tab: "research",
      stage: "discovery",
    });
    expect(parseRoute("/projects/proj-1/board")).toEqual({
      name: "project",
      projectId: "proj-1",
      tab: "board",
      stage: "validation",
    });
    expect(parseRoute("/projects/proj-1/dossier")).toEqual({
      name: "project",
      projectId: "proj-1",
      tab: "dossier",
      stage: "verdict",
    });
    expect(parseRoute("/projects/proj-1")).toEqual({
      name: "project",
      projectId: "proj-1",
      tab: "overview",
      stage: "strategy",
    });
  });

  it("renders one lifecycle navigator and the current stage context with 3-tier breadcrumbs", async () => {
    window.history.pushState({}, "", "/projects/proj-b2b");
    render(<App />);

    // Wait for project to load
    expect(await screen.findByRole("heading", { name: /AI invoice reconciliation/i }, { timeout: 10000 })).toBeInTheDocument();

    // 1. The project page owns the single lifecycle navigator.
    const topLifecycleNav = screen.getByRole("navigation", { name: /Lifecycle stages/i });
    expect(topLifecycleNav).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /1\. Strategy/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /2\. Discovery/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /3\. Validation/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /4\. Verdict/i })).toBeInTheDocument();

    // 2. Verify 3-tier breadcrumb: Workspace > Scenarios > [Project Name] > [Active Stage Label] > [Active Sub-View Tab Label]
    const breadcrumbNav = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(breadcrumbNav).toHaveTextContent("Workspace");
    expect(breadcrumbNav).toHaveTextContent("Scenarios");
    expect(breadcrumbNav).toHaveTextContent("AI invoice reconciliation");
    expect(breadcrumbNav).toHaveTextContent("Overview & Strategy");
    expect(breadcrumbNav).toHaveTextContent("Overview");

    // 3. Project sections only exposes the current focus; other tools are progressively disclosed.
    const projectSectionsNav = screen.getByRole("navigation", { name: "Project sections" });
    expect(projectSectionsNav).toBeInTheDocument();
    expect(projectSectionsNav).toHaveTextContent("Overview & Strategy");
    expect(projectSectionsNav).toHaveTextContent("Overview");
    expect(projectSectionsNav).not.toHaveTextContent("Discovery:");
  });

  it("switches stages via the lifecycle navigator and reveals the current stage's tools", async () => {
    render(<App />);
    await screen.findByRole("heading", { name: /AI invoice reconciliation/i }, { timeout: 5000 });

    // Click Stage 2: Discovery
    const discoveryPill = screen.getByRole("button", { name: /2\. Discovery/i });
    await userEvent.click(discoveryPill);

    await waitFor(() => {
      expect(window.location.pathname).toBe("/projects/proj-b2b/evidence");
    });

    const breadcrumbNav = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(breadcrumbNav).toHaveTextContent("Evidence & Market Discovery");
    expect(breadcrumbNav).toHaveTextContent("Evidence");

    // Research stays available in the stage's More tools selector.
    await userEvent.selectOptions(screen.getByLabelText(/More tools in Evidence & Market Discovery/i), "research");

    await waitFor(() => {
      expect(window.location.pathname).toBe("/projects/proj-b2b/research");
    });
    expect(breadcrumbNav).toHaveTextContent("Evidence & Market Discovery");
    expect(breadcrumbNav).toHaveTextContent("Research");
  });

  it("mounts DecisionLoopRail in Stage 3 Validation & Experiments", async () => {
    render(<App />);
    await screen.findByRole("heading", { name: /AI invoice reconciliation/i }, { timeout: 5000 });

    // Click Stage 3: Validation
    const validationPill = screen.getByRole("button", { name: /3\. Validation/i });
    await userEvent.click(validationPill);

    await waitFor(() => {
      expect(window.location.pathname).toBe("/projects/proj-b2b/board");
    });

    // Verify DecisionLoopRail is mounted in Stage 3
    const decisionLoopRail = await screen.findByRole("navigation", { name: "Validation decision loop" }, { timeout: 5000 });
    expect(decisionLoopRail).toBeInTheDocument();
    expect(decisionLoopRail).toHaveTextContent("Hypothesis");
    expect(decisionLoopRail).toHaveTextContent("Evidence");
    expect(decisionLoopRail).toHaveTextContent("Experiment");
    expect(decisionLoopRail).toHaveTextContent("Result");
    expect(decisionLoopRail).toHaveTextContent("Decision");

    // Switch to Validate through the contextual tool selector.
    await userEvent.selectOptions(screen.getByLabelText(/More tools in Validation & Experiments/i), "validate");

    await waitFor(() => {
      expect(window.location.pathname).toBe("/projects/proj-b2b/validate");
    });

    // DecisionLoopRail must remain mounted across Stage 3 sub-views
    expect(screen.getByRole("navigation", { name: "Validation decision loop" })).toBeInTheDocument();
  });

  it("navigates to Stage 4 Verdict & Dossier and switches sub-tabs", async () => {
    render(<App />);
    await screen.findByRole("heading", { name: /AI invoice reconciliation/i }, { timeout: 5000 });

    // Click Stage 4: Verdict
    const verdictPill = screen.getByRole("button", { name: /4\. Verdict/i });
    await userEvent.click(verdictPill);

    await waitFor(() => {
      expect(window.location.pathname).toBe("/projects/proj-b2b/dossier");
    });

    const breadcrumbNav = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(breadcrumbNav).toHaveTextContent("Verdict & Dossier");
    expect(breadcrumbNav).toHaveTextContent("Dossier");

    // Branches stays available through the contextual tool selector.
    await userEvent.selectOptions(screen.getByLabelText(/More tools in Verdict & Dossier/i), "branches");

    await waitFor(() => {
      expect(window.location.pathname).toBe("/projects/proj-b2b/branches");
    });
    expect(breadcrumbNav).toHaveTextContent("Verdict & Dossier");
    expect(breadcrumbNav).toHaveTextContent("Branches");
  });

  it("supports Command Palette with Lifecycle Stages and Project Views", async () => {
    render(<App />);
    await screen.findByRole("heading", { name: /AI invoice reconciliation/i }, { timeout: 5000 });

    // Open Command Palette
    await userEvent.keyboard("{Control>}k{/Control}");
    const dialog = screen.getByRole("dialog", { name: /command palette/i });
    expect(dialog).toBeInTheDocument();

    // Verify Lifecycle Stages category and items 1-4
    expect(screen.getByText(/Lifecycle Stages/i)).toBeInTheDocument();
    expect(screen.getByText(/1\. Overview & Strategy/i)).toBeInTheDocument();
    expect(screen.getByText(/2\. Evidence & Market Discovery/i)).toBeInTheDocument();
    expect(screen.getByText(/3\. Validation & Experiments/i)).toBeInTheDocument();
    expect(screen.getByText(/4\. Verdict & Dossier/i)).toBeInTheDocument();

    // Verify Project Views category
    expect(screen.getByText(/Project Views/i)).toBeInTheDocument();
  });

  it("navigates via Ctrl+1..Ctrl+4 shortcuts for stages and 5..9 for legacy tab jumps", async () => {
    render(<App />);
    await screen.findByRole("heading", { name: /AI invoice reconciliation/i }, { timeout: 5000 });

    // Press Ctrl+2 -> Stage 2 (Discovery: Evidence)
    await userEvent.keyboard("{Control>}2{/Control}");
    await waitFor(() => {
      expect(window.location.pathname).toBe("/projects/proj-b2b/evidence");
    });

    // Press Ctrl+3 -> Stage 3 (Validation: Board)
    await userEvent.keyboard("{Control>}3{/Control}");
    await waitFor(() => {
      expect(window.location.pathname).toBe("/projects/proj-b2b/board");
    });

    // Press Ctrl+4 -> Stage 4 (Verdict: Dossier)
    await userEvent.keyboard("{Control>}4{/Control}");
    await waitFor(() => {
      expect(window.location.pathname).toBe("/projects/proj-b2b/dossier");
    });

    // Press Ctrl+1 -> Stage 1 (Strategy: Overview)
    await userEvent.keyboard("{Control>}1{/Control}");
    await waitFor(() => {
      expect(window.location.pathname).toBe("/projects/proj-b2b");
    });

    // Press Ctrl+5 -> Legacy jump (Branches)
    await userEvent.keyboard("{Control>}5{/Control}");
    await waitFor(() => {
      expect(window.location.pathname).toBe("/projects/proj-b2b/branches");
    });

    // Press Ctrl+7 -> Legacy jump (History)
    await userEvent.keyboard("{Control>}7{/Control}");
    await waitFor(() => {
      expect(window.location.pathname).toBe("/projects/proj-b2b/history");
    });
  });
});

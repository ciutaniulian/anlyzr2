import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { mockAuthService } from "../services/mock/authService";
import { resetMockState } from "../services/mock/projectService";
import { parseRoute } from "./routes";
import { App } from "./App";

describe("Adversarial Empirical Challenge: Milestone R1 Navigation & IA", () => {
  beforeEach(async () => {
    resetMockState();
    await mockAuthService.login("alex@anlyzr.dev", "demo-password-123");
    window.history.pushState({}, "", "/projects/proj-b2b");
  });

  describe("1. Unknown Stage & Invalid Sub-Tab Route Fallbacks", () => {
    it("safely falls back when unknown stages are encountered", () => {
      // Completely unknown stage segment falls back to overview/strategy
      const r1 = parseRoute("/projects/proj-1/unknown-stage-id");
      expect(r1).toEqual({
        name: "project",
        projectId: "proj-1",
        tab: "overview",
        stage: "strategy",
      });

      // Unknown multi-segment path falls back to overview/strategy
      const r2 = parseRoute("/projects/proj-1/foo/bar/baz");
      expect(r2).toEqual({
        name: "project",
        projectId: "proj-1",
        tab: "overview",
        stage: "strategy",
      });

      // Case-insensitive matching for stages
      const r3 = parseRoute("/projects/proj-1/STRATEGY");
      expect(r3).toEqual({
        name: "project",
        projectId: "proj-1",
        tab: "overview",
        stage: "strategy",
      });

      const r4 = parseRoute("/projects/proj-1/VALIDATION");
      expect(r4).toEqual({
        name: "project",
        projectId: "proj-1",
        tab: "validate",
        stage: "validation",
      });
    });

    it("recovers gracefully when an invalid sub-tab is passed for a valid stage", () => {
      // Invalid sub-tab under strategy falls back to overview
      const r1 = parseRoute("/projects/proj-1/strategy/invalidTab");
      expect(r1).toEqual({
        name: "project",
        projectId: "proj-1",
        tab: "overview",
        stage: "strategy",
      });

      // Cross-stage mismatch: research is valid for discovery, but not strategy
      const r2 = parseRoute("/projects/proj-1/strategy/research");
      expect(r2).toEqual({
        name: "project",
        projectId: "proj-1",
        tab: "overview",
        stage: "strategy",
      });

      // Invalid sub-tab under validation falls back to validate (default)
      const r3 = parseRoute("/projects/proj-1/validation/randomTab");
      expect(r3).toEqual({
        name: "project",
        projectId: "proj-1",
        tab: "validate",
        stage: "validation",
      });

      // Invalid sub-tab under discovery falls back to evidence (default)
      const r4 = parseRoute("/projects/proj-1/discovery/fakeTab");
      expect(r4).toEqual({
        name: "project",
        projectId: "proj-1",
        tab: "evidence",
        stage: "discovery",
      });

      // Invalid sub-tab under verdict falls back to dossier (default)
      const r5 = parseRoute("/projects/proj-1/verdict/nonexistent");
      expect(r5).toEqual({
        name: "project",
        projectId: "proj-1",
        tab: "dossier",
        stage: "verdict",
      });
    });

    it("resolves all sub-tab aliases correctly", () => {
      expect(parseRoute("/projects/proj-1/validation/courtroom")).toEqual({
        name: "project",
        projectId: "proj-1",
        tab: "board",
        stage: "validation",
      });
      expect(parseRoute("/projects/proj-1/validation/experiments")).toEqual({
        name: "project",
        projectId: "proj-1",
        tab: "validate",
        stage: "validation",
      });
      expect(parseRoute("/projects/proj-1/validation/studio")).toEqual({
        name: "project",
        projectId: "proj-1",
        tab: "validate",
        stage: "validation",
      });
      expect(parseRoute("/projects/proj-1/discovery/market")).toEqual({
        name: "project",
        projectId: "proj-1",
        tab: "research",
        stage: "discovery",
      });
      expect(parseRoute("/projects/proj-1/discovery/ledger")).toEqual({
        name: "project",
        projectId: "proj-1",
        tab: "evidence",
        stage: "discovery",
      });
      expect(parseRoute("/projects/proj-1/verdict/memo")).toEqual({
        name: "project",
        projectId: "proj-1",
        tab: "dossier",
        stage: "verdict",
      });
      expect(parseRoute("/projects/proj-1/verdict/timeline")).toEqual({
        name: "project",
        projectId: "proj-1",
        tab: "history",
        stage: "verdict",
      });
    });
  });

  describe("2. Malformed Project IDs & Empty/Special URL Paths", () => {
    it("handles root projects path variations without error", () => {
      expect(parseRoute("/projects")).toEqual({ name: "projects" });
      expect(parseRoute("/projects/")).toEqual({ name: "projects" });
      expect(parseRoute("/projects///")).toEqual({ name: "projects" });
    });

    it("strips URL search queries and hash fragments cleanly", () => {
      const route = parseRoute("/projects/proj-1/discovery/evidence?filter=verified&sort=date#table-top");
      expect(route).toEqual({
        name: "project",
        projectId: "proj-1",
        tab: "evidence",
        stage: "discovery",
      });
    });

    it("renders empty state cleanly when project ID does not exist, without crashing TopStrip", async () => {
      window.history.pushState({}, "", "/projects/nonexistent-project-999/validation");
      render(<App />);

      expect(await screen.findByText(/Project not found/i, {}, { timeout: 5000 })).toBeInTheDocument();
      expect(screen.getByText(/This workspace could not find that project ID/i)).toBeInTheDocument();
      const backBtn = screen.getByRole("button", { name: /Back to projects/i });
      expect(backBtn).toBeInTheDocument();

      // TopStrip breadcrumbs should degrade gracefully to "Project"
      const breadcrumbNav = screen.getByRole("navigation", { name: "Breadcrumb" });
      expect(breadcrumbNav).toHaveTextContent("Workspace");
      expect(breadcrumbNav).toHaveTextContent("Projects");
      expect(breadcrumbNav).toHaveTextContent("Project");

      // Clicking "Back to projects" navigates to /projects
      await userEvent.click(backBtn);
      await waitFor(() => {
        expect(window.location.pathname).toBe("/projects");
      });
    });
  });

  describe("3. Rapid Stage Toggling Stress Test", () => {
    it("synchronously updates DOM and mounts/unmounts DecisionLoopRail during rapid stage cycling", async () => {
      window.history.pushState({}, "", "/projects/proj-b2b");
      render(<App />);
      await screen.findByRole("heading", { name: /AI invoice reconciliation/i }, { timeout: 10000 });

      const stageButton = (name: RegExp) => within(screen.getByRole("navigation", { name: /Lifecycle stages/i })).getByRole("button", { name });

      // Rapidly click through stages 1 -> 2 -> 3 -> 4 -> 1 -> 3 -> 2
      await userEvent.click(stageButton(/2\. Discovery/i));
      expect(window.location.pathname).toBe("/projects/proj-b2b/evidence");
      expect(screen.queryByRole("navigation", { name: "Validation decision loop" })).toBeNull();

      await userEvent.click(stageButton(/3\. Validation/i));
      expect(window.location.pathname).toBe("/projects/proj-b2b/validate");
      expect(await screen.findByRole("navigation", { name: "Validation decision loop" })).toBeInTheDocument();

      await userEvent.click(stageButton(/4\. Verdict/i));
      expect(window.location.pathname).toBe("/projects/proj-b2b/dossier");
      expect(screen.queryByRole("navigation", { name: "Validation decision loop" })).toBeNull();

      await userEvent.click(stageButton(/1\. Strategy/i));
      expect(window.location.pathname).toBe("/projects/proj-b2b");
      expect(screen.queryByRole("navigation", { name: "Validation decision loop" })).toBeNull();

      // Return to stage 3
      await userEvent.click(stageButton(/3\. Validation/i));
      expect(window.location.pathname).toBe("/projects/proj-b2b/validate");
      expect(await screen.findByRole("navigation", { name: "Validation decision loop" })).toBeInTheDocument();

      // Return to stage 2
      await userEvent.click(stageButton(/2\. Discovery/i));
      expect(window.location.pathname).toBe("/projects/proj-b2b/evidence");
      expect(screen.queryByRole("navigation", { name: "Validation decision loop" })).toBeNull();
    });
  });

  describe("4. Keyboard Shortcut Edge Cases & Input Field Isolation", () => {
    it("does not trigger stage or tab navigation when typing numbers inside an input field", async () => {
      render(<App />);
      await screen.findByRole("heading", { name: /AI invoice reconciliation/i }, { timeout: 5000 });

      // Create a test input in the document
      const testInput = document.createElement("input");
      testInput.setAttribute("data-testid", "dummy-input");
      document.body.appendChild(testInput);
      testInput.focus();

      // Type single keys '2', '3', '4' inside input
      fireEvent.keyDown(testInput, { key: "2", code: "Digit2" });
      fireEvent.keyDown(testInput, { key: "3", code: "Digit3" });

      // Path should NOT change
      expect(window.location.pathname).toBe("/projects/proj-b2b");

      // Type Ctrl+2, Ctrl+3 inside input
      fireEvent.keyDown(testInput, { key: "2", code: "Digit2", ctrlKey: true });
      fireEvent.keyDown(testInput, { key: "3", code: "Digit3", ctrlKey: true });

      // Path must remain unchanged
      expect(window.location.pathname).toBe("/projects/proj-b2b");

      document.body.removeChild(testInput);
    });

    it("toggles and closes Keyboard Shortcuts Cheat Sheet via '?' and 'Esc'", async () => {
      render(<App />);
      await screen.findByRole("heading", { name: /AI invoice reconciliation/i }, { timeout: 5000 });

      // Press '?'
      await userEvent.keyboard("?");
      const modalHeading = await screen.findByRole("heading", { name: /Keyboard Shortcuts/i });
      expect(modalHeading).toBeInTheDocument();
      expect(screen.getByText(/Stage 1: Overview & Strategy/i)).toBeInTheDocument();
      expect(screen.getByText(/Stage 4: Verdict & Dossier/i)).toBeInTheDocument();

      // Press 'Escape'
      await userEvent.keyboard("{Escape}");
      await waitFor(() => {
        expect(screen.queryByRole("heading", { name: /Keyboard Shortcuts/i })).toBeNull();
      });
    });

    it("does not trigger stage navigation when on non-project pages", async () => {
      window.history.pushState({}, "", "/settings");
      render(<App />);

      expect(await screen.findByRole("heading", { name: /Settings/i }, { timeout: 5000 })).toBeInTheDocument();

      // Press Ctrl+2
      await userEvent.keyboard("{Control>}2{/Control}");

      // Path must NOT change to /projects/undefined/evidence
      expect(window.location.pathname).toBe("/settings");
    });
  });

  describe("5. Breadcrumb Truncation & Segment Navigation", () => {
    it("navigates correctly from all breadcrumb segments", async () => {
      window.history.pushState({}, "", "/projects/proj-b2b/validation/diagnosis");
      render(<App />);

      await screen.findByRole("heading", { name: /AI invoice reconciliation/i }, { timeout: 5000 });

      const breadcrumbNav = screen.getByRole("navigation", { name: "Breadcrumb" });
      expect(breadcrumbNav).toHaveTextContent("Workspace");
      expect(breadcrumbNav).toHaveTextContent("Projects");
      expect(breadcrumbNav).toHaveTextContent("AI invoice reconciliation");

      // 1. Click project name segment in breadcrumb -> navigates to root project overview
      const projectBtn = within(breadcrumbNav).getByRole("button", { name: /AI invoice reconciliation/i });
      await userEvent.click(projectBtn);
      await waitFor(() => {
        expect(window.location.pathname).toBe("/projects/proj-b2b");
      });

      // 2. Click "Projects" in breadcrumb -> navigates to /projects
      const scenariosBtn = within(breadcrumbNav).getByRole("button", { name: "Projects" });
      await userEvent.click(scenariosBtn);
      await waitFor(() => {
        expect(window.location.pathname).toBe("/projects");
      });

      // 4. Click "Workspace" in breadcrumb -> navigates to /
      const workspaceBtn = screen.getByRole("button", { name: "Workspace" });
      await userEvent.click(workspaceBtn);
      await waitFor(() => {
        expect(window.location.pathname).toBe("/");
      });
    });
  });

  describe("6. Browser History & Popstate Sync", () => {
    it("synchronizes views and active stage pills when popstate fires on back/forward", async () => {
      render(<App />);
      await screen.findByRole("heading", { name: /AI invoice reconciliation/i }, { timeout: 5000 });

      // Navigate to Stage 2: Evidence
      const stageButton = (name: RegExp) => within(screen.getByRole("navigation", { name: /Lifecycle stages/i })).getByRole("button", { name });
      await userEvent.click(stageButton(/2\. Discovery/i));
      await waitFor(() => {
        expect(window.location.pathname).toBe("/projects/proj-b2b/evidence");
      });

      // Navigate to Stage 3: Validation (defaults to validate)
      await userEvent.click(stageButton(/3\. Validation/i));
      await waitFor(() => {
        expect(window.location.pathname).toBe("/projects/proj-b2b/validate");
      });
      expect(await screen.findByRole("navigation", { name: "Validation decision loop" })).toBeInTheDocument();

      // Simulate Browser Back Button (popstate to /projects/proj-b2b/evidence)
      window.history.pushState({}, "", "/projects/proj-b2b/evidence");
      window.dispatchEvent(new PopStateEvent("popstate"));

      await waitFor(() => {
        expect(within(screen.getByRole("navigation", { name: /Lifecycle stages/i })).getByRole("button", { name: /2\. Discovery/i })).toHaveAttribute("aria-current", "step");
      });
      // DecisionLoopRail must unmount when popping back to Stage 2
      expect(screen.queryByRole("navigation", { name: "Validation decision loop" })).toBeNull();

      // Simulate Browser Back Button again (popstate to /projects/proj-b2b)
      window.history.pushState({}, "", "/projects/proj-b2b");
      window.dispatchEvent(new PopStateEvent("popstate"));

      await waitFor(() => {
        expect(within(screen.getByRole("navigation", { name: /Lifecycle stages/i })).getByRole("button", { name: /1\. Strategy/i })).toHaveAttribute("aria-current", "step");
      });

      // Simulate Browser Forward Button (popstate back to /projects/proj-b2b/validate)
      window.history.pushState({}, "", "/projects/proj-b2b/validate");
      window.dispatchEvent(new PopStateEvent("popstate"));

      await waitFor(() => {
        expect(within(screen.getByRole("navigation", { name: /Lifecycle stages/i })).getByRole("button", { name: /3\. Validation/i })).toHaveAttribute("aria-current", "step");
      });
      expect(await screen.findByRole("navigation", { name: "Validation decision loop" })).toBeInTheDocument();
    });
  });

  describe("7. DecisionLoopRail Interactive Step Navigation", () => {
    it("navigates to the corresponding project view when clicking DecisionLoopRail steps", async () => {
      window.history.pushState({}, "", "/projects/proj-b2b/board");
      render(<App />);

      await screen.findByRole("heading", { name: /AI invoice reconciliation/i }, { timeout: 5000 });
      const rail = await screen.findByRole("navigation", { name: "Validation decision loop" });
      expect(rail).toBeInTheDocument();

      // 1. Click "Evidence" step -> /projects/proj-b2b/evidence
      const evidenceStep = within(rail).getByRole("button", { name: /Evidence:/i });
      await userEvent.click(evidenceStep);
      await waitFor(() => {
        expect(window.location.pathname).toBe("/projects/proj-b2b/evidence");
      });

      // Go back to Stage 3 to continue rail testing
      window.history.pushState({}, "", "/projects/proj-b2b/board");
      window.dispatchEvent(new PopStateEvent("popstate"));
      const railAgain = await screen.findByRole("navigation", { name: "Validation decision loop" });

      // 2. Click "Decision" step -> opens DecisionRecordModal directly (F-06 / F-16)
      const decisionStep = within(railAgain).getByRole("button", { name: /Decision:/i });
      await userEvent.click(decisionStep);
      expect(await screen.findByRole("dialog", { name: /Record validation decision/i })).toBeInTheDocument();
    });
  });

  describe("8. Command Palette Adversarial Filtering & Esc Behavior", () => {
    it("filters properly on search, handles empty queries, and closes on Escape", async () => {
      render(<App />);
      await screen.findByRole("heading", { name: /AI invoice reconciliation/i }, { timeout: 5000 });

      // Open palette
      await userEvent.keyboard("{Control>}k{/Control}");
      const dialog = screen.getByRole("dialog", { name: /command palette/i });
      expect(dialog).toBeInTheDocument();

      const searchInput = screen.getByPlaceholderText(/Type a command, project name, or tab/i);

      // Search for "Courtroom"
      await userEvent.type(searchInput, "Courtroom");
      expect(screen.getByText(/Validation Board Courtroom/i)).toBeInTheDocument();
      expect(screen.queryByText(/Audited Dossier Memo/i)).toBeNull();

      // Search for non-matching garbage
      await userEvent.clear(searchInput);
      await userEvent.type(searchInput, "xyznonexistent123");
      expect(screen.getByText(/No matching commands or projects found/i)).toBeInTheDocument();

      // Press Escape to close
      await userEvent.keyboard("{Escape}");
      await waitFor(() => {
        expect(screen.queryByRole("dialog", { name: /command palette/i })).toBeNull();
      });
    });

    it("opens and functions without active project on dashboard", async () => {
      window.history.pushState({}, "", "/");
      render(<App />);

      expect(await screen.findByText(/Start with the idea you want to validate/i, {}, { timeout: 5000 })).toBeInTheDocument();

      // Open command palette from dashboard
      await userEvent.keyboard("{Control>}k{/Control}");
      const dialog = screen.getByRole("dialog", { name: /command palette/i });
      expect(dialog).toBeInTheDocument();

      // CommandPalette groups items contiguously (Navigation followed by Actions),
      // verifying a single unified "NAVIGATION" group header in the UI.
      const navHeaders = within(dialog).getAllByText(/^Navigation$/i);
      expect(navHeaders).toHaveLength(1);
      expect(within(dialog).getByText(/^Actions$/i)).toBeInTheDocument();

      await userEvent.keyboard("{Escape}");
    });
  });

  describe("9. Adversarial Legacy URLs Clean Resolution & View Rendering", () => {
    const legacyRoutes = [
      { path: "/projects/proj-b2b/board", stageLabel: "Validation & Experiments", tabLabel: "Board", stageId: "validation", hasRail: true },
      { path: "/projects/proj-b2b/research", stageLabel: "Evidence & Market Discovery", tabLabel: "Research", stageId: "discovery", hasRail: false },
      { path: "/projects/proj-b2b/evidence", stageLabel: "Evidence & Market Discovery", tabLabel: "Evidence", stageId: "discovery", hasRail: false },
      { path: "/projects/proj-b2b/validate", stageLabel: "Validation & Experiments", tabLabel: "Validate", stageId: "validation", hasRail: true },
      { path: "/projects/proj-b2b/branches", stageLabel: "Verdict & Dossier", tabLabel: "Branches", stageId: "verdict", hasRail: false },
      { path: "/projects/proj-b2b/diagnosis", stageLabel: "Validation & Experiments", tabLabel: "Diagnosis", stageId: "validation", hasRail: true },
      { path: "/projects/proj-b2b/dossier", stageLabel: "Verdict & Dossier", tabLabel: "Dossier", stageId: "verdict", hasRail: false },
      { path: "/projects/proj-b2b/history", stageLabel: "Verdict & Dossier", tabLabel: "History", stageId: "verdict", hasRail: false },
    ];

    for (const r of legacyRoutes) {
      it(`cleanly resolves legacy URL ${r.path} without crashing or infinite loop`, async () => {
        window.history.pushState({}, "", r.path);
        render(<App />);

        const headings = await screen.findAllByRole("heading", { name: /AI invoice reconciliation/i }, { timeout: 10000 });
        expect(headings.length).toBeGreaterThanOrEqual(1);

        // 1. Breadcrumbs reflect workspace, projects, and project name
        const breadcrumbNav = screen.getByRole("navigation", { name: "Breadcrumb" });
        expect(breadcrumbNav).toHaveTextContent("Workspace");
        expect(breadcrumbNav).toHaveTextContent("Projects");
        expect(breadcrumbNav).toHaveTextContent("AI invoice reconciliation");

        // 2. Project sections shows the active tool via active tab button
        const projectSections = screen.getByRole("navigation", { name: "Project sections" });
        expect(projectSections).toHaveTextContent(r.tabLabel);
        expect(within(projectSections).getByRole("button", { name: r.tabLabel })).toHaveAttribute("aria-current", "page");

        // 3. DecisionLoopRail mount invariant
        if (r.hasRail) {
          expect(await screen.findByRole("navigation", { name: "Validation decision loop" })).toBeInTheDocument();
        } else {
          expect(screen.queryByRole("navigation", { name: "Validation decision loop" })).toBeNull();
        }
      });
    }
  });

  describe("10. Strict Mode Button Selector Collision Stress Test", () => {
    it("keeps Project sections unique and exposes advanced tools through one selector", async () => {
      window.history.pushState({}, "", "/projects/proj-b2b");
      render(<App />);

      expect(await screen.findByRole("heading", { name: /AI invoice reconciliation/i }, { timeout: 10000 })).toBeInTheDocument();

      // Ensure exact 1 Project sections nav exists (no duplicate nav containers)
      const projectSectionsList = screen.getAllByRole("navigation", { name: "Project sections" });
      expect(projectSectionsList).toHaveLength(1);
      const projectSections = projectSectionsList[0];

      expect(projectSections).toHaveTextContent("Overview");
      expect(within(projectSections).queryByRole("combobox")).toBeNull();
    });

    it("verifies global button selector collisions across other navigation components", async () => {
      window.history.pushState({}, "", "/projects/proj-b2b/board");
      render(<App />);

      expect(await screen.findByRole("heading", { name: /AI invoice reconciliation/i }, { timeout: 10000 })).toBeInTheDocument();

      // The project page owns the one lifecycle stage navigator.
      const stagePillsNavs = screen.getAllByRole("navigation", { name: "Lifecycle stages" });
      expect(stagePillsNavs).toHaveLength(1);

      // Stage tabs are clean pill buttons without duplicate select dropdown (F-01)
      const projectSections = screen.getByRole("navigation", { name: "Project sections" });
      expect(within(projectSections).getByRole("button", { name: "Board" })).toBeInTheDocument();
      expect(within(projectSections).getByRole("button", { name: "Validate" })).toBeInTheDocument();
      expect(within(projectSections).getByRole("button", { name: "Diagnosis" })).toBeInTheDocument();
      expect(within(projectSections).queryByRole("combobox")).toBeNull();
    });
  });
});

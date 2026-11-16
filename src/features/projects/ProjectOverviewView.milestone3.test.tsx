import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ProjectOverviewView } from "./ProjectOverviewView";
import type { BusinessProject } from "../../domain/project";
import { mockProjects } from "../../mocks/mockProjects";

describe("ProjectOverviewView (Milestone 3: F-04, F-05, F-10)", () => {
  const baseProject: BusinessProject = {
    ...mockProjects[0],
    id: "proj-m3-overview",
    name: "AI Procurement Intelligence",
    stage: "validation",
    health: "promising",
    decision: "build",
    recommendedDecision: "build",
    evidence: [
      {
        id: "ev-1",
        projectId: "proj-m3-overview",
        claimId: "claim-1",
        sourceId: "src-1",
        summary: "10 enterprise pilots requested demo",
        strength: "strong",
        status: "verified",
        dimension: "demand",
        capturedAt: "2026-10-15T00:00:00Z",
      },
    ],
  };

  it("F-10: renders unified hero status bar with verdict, stage, health, provenance, and settings", () => {
    const handleUpdate = vi.fn();
    render(
      <ProjectOverviewView
        project={baseProject}
        isWorking={false}
        onUpdateProject={handleUpdate}
        onNotice={vi.fn()}
      />
    );

    const statusBar = screen.getByTestId("hero-status-bar");
    expect(statusBar).toBeInTheDocument();

    // Contains Verdict pill
    expect(statusBar).toHaveTextContent(/Verdict: BUILD/i);

    // Contains Stage / Health badge
    expect(statusBar).toHaveTextContent(/VALIDATION/i);

    // Contains Provenance badge
    expect(statusBar).toHaveTextContent(/Verified/i);

    // Contains Settings button
    const settingsButton = screen.getByRole("button", { name: "Settings" });
    expect(settingsButton).toBeInTheDocument();
    expect(settingsButton).toHaveAttribute("title", "Project settings");
  });

  it("F-04: renders inline Quick Evidence Capture bar when onAddEvidence is provided and logs evidence in 1 step", async () => {
    const user = userEvent.setup();
    const handleAddEvidence = vi.fn().mockResolvedValue(baseProject);
    const handleNotice = vi.fn();
    const handleNavigate = vi.fn();

    render(
      <ProjectOverviewView
        project={baseProject}
        isWorking={false}
        onAddEvidence={handleAddEvidence}
        onNavigate={handleNavigate}
        onNotice={handleNotice}
      />
    );

    // Verify Quick Evidence Capture panel is visible
    const quickPanel = screen.getByTestId("quick-evidence-panel");
    expect(quickPanel).toBeInTheDocument();
    expect(screen.getByText(/Quick Evidence Capture/i)).toBeInTheDocument();

    // Verify "Open Full Evidence Ledger" link preserves full navigation capability
    const openLedgerBtn = screen.getByRole("button", { name: /Open Full Evidence Ledger/i });
    fireEvent.click(openLedgerBtn);
    expect(handleNavigate).toHaveBeenCalledWith("/projects/proj-m3-overview/evidence");

    // Enter a customer quote
    const summaryInput = screen.getByLabelText(/Quick evidence summary/i);
    await user.type(summaryInput, "Customer will pay $500 monthly for ERP integration");

    // Submit quick log
    const submitBtn = screen.getByRole("button", { name: /Quick Log/i });
    await user.click(submitBtn);

    expect(handleAddEvidence).toHaveBeenCalledOnce();
    expect(handleAddEvidence).toHaveBeenCalledWith("proj-m3-overview", expect.objectContaining({
      summary: "Customer will pay $500 monthly for ERP integration",
      dimension: "customer_problem",
      sourceType: "interview",
      relationship: "supports",
    }));

    expect(handleNotice).toHaveBeenCalledWith("Quick evidence captured and linked to active hypothesis.");
    expect(summaryInput).toHaveValue("");
  });

  it("F-04: auto-infers 'contradicts' relationship when negative keywords are typed", async () => {
    const user = userEvent.setup();
    const handleAddEvidence = vi.fn().mockResolvedValue(baseProject);

    render(
      <ProjectOverviewView
        project={baseProject}
        isWorking={false}
        onAddEvidence={handleAddEvidence}
        onNotice={vi.fn()}
      />
    );

    const summaryInput = screen.getByLabelText(/Quick evidence summary/i);
    await user.type(summaryInput, "Buyer won't pay because too expensive");

    const submitBtn = screen.getByRole("button", { name: /Quick Log/i });
    await user.click(submitBtn);

    expect(handleAddEvidence).toHaveBeenCalledWith("proj-m3-overview", expect.objectContaining({
      relationship: "contradicts",
      status: "contradictory",
    }));
  });

  it("F-04: hides Quick Evidence Capture bar when onAddEvidence is not provided (read-only mode)", () => {
    render(
      <ProjectOverviewView
        project={baseProject}
        isWorking={false}
        onNotice={vi.fn()}
      />
    );

    expect(screen.queryByTestId("quick-evidence-panel")).not.toBeInTheDocument();
  });

  it("F-05: provides streamlined Board Status & Quick Run with deep link and collapsible parameters", async () => {
    const handleNavigate = vi.fn();
    const handleStartBoard = vi.fn().mockResolvedValue({
      ...baseProject,
      autonomousRuns: [{ id: "run-m3", status: "queued", branchIds: [] }],
    });

    render(
      <ProjectOverviewView
        project={baseProject}
        isWorking={false}
        onNavigate={handleNavigate}
        onStartAutonomousValidation={handleStartBoard}
        onNotice={vi.fn()}
      />
    );

    // Deep link to /board
    const openBoardBtn = screen.getByRole("button", { name: /Open Board/i });
    fireEvent.click(openBoardBtn);
    expect(handleNavigate).toHaveBeenCalledWith("/projects/proj-m3-overview/board");

    // 1-click Run AI Validation Board
    const runBoardBtn = screen.getByRole("button", { name: /Run autonomous validation/i });
    expect(runBoardBtn).toBeInTheDocument();

    // Collapsible parameters details
    expect(screen.getByText(/Configure Autonomous Parameters/i)).toBeInTheDocument();
    expect(screen.getByLabelText("Goal")).toBeInTheDocument();
    expect(screen.getByLabelText("Maximum iterations")).toBeInTheDocument();
  });
});

import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ProjectOverviewView } from "./ProjectOverviewView";
import type { BusinessProject } from "../../domain/project";
import { mockProjects } from "../../mocks/mockProjects";

describe("ProjectOverviewView (Adversarial Empirical Stress Tests)", () => {
  const baseProject: BusinessProject = {
    ...mockProjects[0],
    id: "proj-stress-1",
    name: "AI Procurement Intelligence",
    stage: "validation",
    decision: "stop",
    recommendedDecision: "stop",
    hypotheses: [],
    evidence: [
      {
        id: "ev-1",
        projectId: "proj-stress-1",
        claimId: "claim-1",
        sourceId: "src-1",
        summary: "Buyer cannot approve purchase without RFP",
        strength: "strong",
        status: "contradictory",
        dimension: "willingness_to_pay",
        capturedAt: "2026-10-10T00:00:00Z",
      },
    ],
    experiments: [
      {
        id: "exp-1",
        projectId: "proj-stress-1",
        hypothesisId: mockProjects[0].currentHypothesis.id,
        type: "pilot",
        hypothesis: "CROs will pay for automated provenance",
        audience: "Chief Risk Officers",
        expectedOutcome: "5 signed pilots",
        method: "Pilot LOI Offer",
        status: "complete",
        resultOutcome: "inconclusive",
        decision: "stop",
        decisionReason: "Zero out of 10 prospects willing to sign upfront LOI.",
        metrics: [],
        evidenceGenerated: [],
      },
    ],
  };

  it("1. Edge Case: Handles empty hypotheses array without crashing and falls back to currentHypothesis", () => {
    const handleNavigate = vi.fn();
    const projectWithEmptyHypotheses: BusinessProject = {
      ...baseProject,
      hypotheses: [],
    };

    render(
      <ProjectOverviewView
        project={projectWithEmptyHypotheses}
        isWorking={false}
        onNavigate={handleNavigate}
        onRunResearch={vi.fn()}
        onNotice={vi.fn()}
      />
    );

    // Verify Executive Decision Hero renders with currentHypothesis in both heading and stepper
    const matches = screen.getAllByText(new RegExp(baseProject.currentHypothesis.statement, "i"));
    expect(matches.length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/1 · Assumption/i)).toBeInTheDocument();
    expect(screen.getByText(/2 · Test/i)).toBeInTheDocument();
    expect(screen.getByText(/3 · Verdict/i)).toBeInTheDocument();
  });

  it("2. Edge Case: Multiple hypotheses with an explicitly marked riskiest hypothesis", () => {
    const handleNavigate = vi.fn();
    const projectWithMultipleHypotheses: BusinessProject = {
      ...baseProject,
      hypotheses: [
        {
          id: "hyp-safe",
          projectId: "proj-stress-1",
          statement: "Buyers need automated invoice scanning",
          category: "positioning",
          targetCustomer: "CFOs",
          status: "supported",
          confidence: 0.7,
          supportingEvidenceIds: ["ev-1"],
          contradictingEvidenceIds: [],
          relatedExperimentIds: ["exp-1"],
          unresolvedQuestion: "Is scanning enough?",
          riskiest: false,
        },
        {
          id: "hyp-riskiest",
          projectId: "proj-stress-1",
          statement: "Enterprise CFOs will authorize $50k credit card charges without vendor risk reviews",
          category: "willingness_to_pay",
          targetCustomer: "Enterprise CFOs",
          status: "contradicted",
          confidence: 0.2,
          supportingEvidenceIds: [],
          contradictingEvidenceIds: ["ev-1"],
          relatedExperimentIds: ["exp-1"],
          unresolvedQuestion: "What is the procurement limit?",
          riskiest: true,
          riskRationale: "Procurement requires SOC2 Type II and vendor committee sign-off",
        },
        {
          id: "hyp-third",
          projectId: "proj-stress-1",
          statement: "Teams have more than 50 invoices per month",
          category: "demand",
          targetCustomer: "AP Clerks",
          status: "supported",
          confidence: 0.9,
          supportingEvidenceIds: ["ev-1"],
          contradictingEvidenceIds: [],
          relatedExperimentIds: ["exp-1"],
          unresolvedQuestion: "Does volume matter?",
          riskiest: false,
        },
      ],
    };

    render(
      <ProjectOverviewView
        project={projectWithMultipleHypotheses}
        isWorking={false}
        onNavigate={handleNavigate}
        onRunResearch={vi.fn()}
        onNotice={vi.fn()}
      />
    );

    // Stepper Assumption card MUST display the riskiest hypothesis statement
    const assumptionSection = screen.getByText(/1 · Assumption/i).closest("div");
    expect(assumptionSection).toHaveTextContent("Enterprise CFOs will authorize $50k credit card charges");
    expect(assumptionSection).toHaveTextContent("Procurement requires SOC2 Type II");
  });

  it("3. STOP Verdict: Empowers founder runway preservation and provides dossier / pivot actions", () => {
    const handleNavigate = vi.fn();
    const handleCreatePivot = vi.fn().mockResolvedValue(undefined);

    render(
      <ProjectOverviewView
        project={baseProject}
        isWorking={false}
        onNavigate={handleNavigate}
        onCreatePivotBranch={handleCreatePivot}
        onRunResearch={vi.fn()}
        onNotice={vi.fn()}
      />
    );

    expect(screen.getByText(/Decision: Stop/i)).toBeInTheDocument();
    expect(screen.getByText(/Capital & Runway Protected/i)).toBeInTheDocument();
    expect(screen.getByText(/Do not invest further in this version of the idea/i)).toBeInTheDocument();
    expect(screen.getByText(/fatal assumption.*resolved pre-code/i)).toBeInTheDocument();
    expect(screen.getByText(/engineering sprint.*runway preserved/i)).toBeInTheDocument();

    // Test actions
    fireEvent.click(screen.getAllByRole("button", { name: /Review decision dossier/i })[0]);
    expect(handleNavigate).toHaveBeenCalledWith("/projects/proj-stress-1/dossier");

    fireEvent.click(screen.getByRole("button", { name: /Create separate draft hypothesis/i }));
    expect(handleCreatePivot).toHaveBeenCalledOnce();
  });

  it("4. PIVOT Verdict: Displays Opportunity Repositioning and handles rapid/double-clicks gracefully", async () => {
    const user = userEvent.setup();
    const handleCreatePivot = vi.fn().mockImplementation(() => new Promise((resolve) => setTimeout(resolve, 50)));

    const pivotProject: BusinessProject = {
      ...baseProject,
      decision: "pivot",
      recommendedDecision: "pivot",
    };

    const { rerender } = render(
      <ProjectOverviewView
        project={pivotProject}
        isWorking={false}
        onCreatePivotBranch={handleCreatePivot}
        onRunResearch={vi.fn()}
        onNotice={vi.fn()}
      />
    );

    expect(screen.getByText(/Opportunity Repositioning/i)).toBeInTheDocument();
    expect(screen.getByText(/Consider a narrower buyer or problem/i)).toBeInTheDocument();

    const pivotButton = screen.getByRole("button", { name: /Create draft pivot branch/i });
    expect(pivotButton).toBeEnabled();

    // Trigger action
    await user.click(pivotButton);
    expect(handleCreatePivot).toHaveBeenCalledTimes(1);

    // When isWorking is true, verify the button is disabled to prevent double clicks
    rerender(
      <ProjectOverviewView
        project={pivotProject}
        isWorking={true}
        onCreatePivotBranch={handleCreatePivot}
        onRunResearch={vi.fn()}
        onNotice={vi.fn()}
      />
    );

    const disabledPivotButton = screen.getByRole("button", { name: /Create draft pivot branch/i });
    expect(disabledPivotButton).toBeDisabled();
  });

  it("5. BUILD Verdict: Confirms green status and recommends reviewing evidence ledger before code", () => {
    const handleNavigate = vi.fn();
    const buildProject: BusinessProject = {
      ...baseProject,
      decision: "build",
      recommendedDecision: "build",
      confidence: 88,
      health: "strong",
      experiments: [
        {
          id: "exp-build",
          projectId: "proj-stress-1",
          hypothesisId: baseProject.currentHypothesis.id,
          type: "pilot",
          hypothesis: "Strong demand verified with signed payment intent",
          audience: "Enterprises",
          expectedOutcome: "12 signed LOIs",
          method: "Pre-order checkout validation",
          status: "complete",
          resultOutcome: "success" as const,
          decision: "build",
          decisionReason: "Strong demand verified with signed payment intent.",
          metrics: [],
          evidenceGenerated: [],
        },
      ],
    };

    render(
      <ProjectOverviewView
        project={buildProject}
        isWorking={false}
        onNavigate={handleNavigate}
        onRunResearch={vi.fn()}
        onNotice={vi.fn()}
      />
    );

    expect(screen.getByText(/Verdict: BUILD/i)).toBeInTheDocument();
    expect(screen.getByText(/NEXT BEST ACTION/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Review evidence ledger/i })).toBeInTheDocument();
  });
});

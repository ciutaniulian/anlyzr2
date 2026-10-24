import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { ProjectOverviewView } from "./ProjectOverviewView";
import type { BusinessProject } from "../../domain/project";
import { mockProjects } from "../../mocks/mockProjects";

const baseMockProject: BusinessProject = {
  ...mockProjects[0],
  id: "proj-test-r3",
  name: "B2B Workflow Automation",
  decision: "stop",
  recommendedDecision: "stop",
  currentHypothesis: {
    ...mockProjects[0].currentHypothesis,
    statement: "General contractors will pay $500/mo for automated lien waiver indexing",
    category: "willingness_to_pay",
    status: "contradicted",
  },
  decisionProvenance: {
    verdictReason: "Contradiction density in willingness-to-pay exceeds safety threshold.",
    strongestSupport: "Problem recognized by all interviewees.",
    strongestContradiction: "Zero willingness to pay standalone subscription.",
    biggestUnknown: "Can positioning shift to sub-contractors?",
    nextRecommendedAction: "Explore pivot branches to trade sub-contractors.",
  },
};

describe("ProjectOverviewView (Milestone R3: Emotional Framing for STOP/PIVOT)", () => {
  it("acknowledges a queued production board run without claiming completion or a branch", async () => {
    const handleNavigate = vi.fn();
    const handleNotice = vi.fn();
    const onStart = vi.fn().mockResolvedValue({
      ...baseMockProject,
      autonomousRuns: [{ id: "run-1", status: "queued", branchIds: [], evidenceStatus: "unverified" }],
    });
    render(
      <ProjectOverviewView
        project={{ ...baseMockProject, autonomousRuns: [] }}
        isWorking={false}
        isDemoMode={false}
        onNavigate={handleNavigate}
        onRunResearch={vi.fn()}
        onStartAutonomousValidation={onStart}
        onNotice={handleNotice}
      />
    );

    expect(screen.getByText(/durable board run/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Run autonomous validation/i }));
    fireEvent.click(screen.getByRole("button", { name: /Queue validation board/i }));

    await waitFor(() => expect(handleNotice).toHaveBeenCalledWith(expect.stringMatching(/queued.*Board tab/i)));
    expect(handleNavigate).toHaveBeenCalledWith("/projects/proj-test-r3/board");
    expect(handleNotice).not.toHaveBeenCalledWith(expect.stringMatching(/complete.*Branch/i));
    expect(screen.queryByText(/Latest mock run|Mock analysis/i)).not.toBeInTheDocument();
  });

  it("explains a stop decision without unsupported savings claims", () => {
    const handleNavigate = vi.fn();
    const createDraft = vi.fn().mockResolvedValue(undefined);

    render(
      <ProjectOverviewView
        project={baseMockProject}
        isWorking={false}
        onNavigate={handleNavigate}
        onCreatePivotBranch={createDraft}
        onRunResearch={vi.fn()}
        onNotice={vi.fn()}
      />
    );

    expect(
      screen.getByText(/Decision: Stop/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Do not invest further in this version of the idea/i)
    ).toBeInTheDocument();
    expect(screen.queryByText(/\$50,000/)).not.toBeInTheDocument();

    fireEvent.click(screen.getAllByRole("button", { name: /Review decision dossier/i })[0]);
    expect(handleNavigate).toHaveBeenCalledWith("/projects/proj-test-r3/dossier");
    fireEvent.click(screen.getByRole("button", { name: /Create separate draft hypothesis/i }));
    expect(createDraft).toHaveBeenCalledOnce();
  });

  it("renders opportunity repositioning banner when decision is PIVOT", () => {
    const pivotProject: BusinessProject = {
      ...baseMockProject,
      decision: "pivot",
      recommendedDecision: "pivot",
    };
    const handleNavigate = vi.fn();
    const createDraft = vi.fn().mockResolvedValue(undefined);

    render(
      <ProjectOverviewView
        project={pivotProject}
        isWorking={false}
        onNavigate={handleNavigate}
        onCreatePivotBranch={createDraft}
        onRunResearch={vi.fn()}
        onNotice={vi.fn()}
      />
    );

    expect(
      screen.getByText(/Opportunity Repositioning/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/The current test did not establish enough buyer commitment/i)
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Create draft pivot branch/i }));
    expect(createDraft).toHaveBeenCalledOnce();
    expect(handleNavigate).not.toHaveBeenCalled();
  });
});

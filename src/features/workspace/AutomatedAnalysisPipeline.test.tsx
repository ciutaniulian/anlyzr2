import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DESK_RESEARCH_CERTAINTY_CAP } from "../../domain/certainty";
import { createMockProject, mockProjects } from "../../mocks/mockProjects";
import type { IValidationBoardService } from "../../services/http/httpValidationBoardService";
import { createProject, resetMockState } from "../../services/mock/projectService";
import { ValidationBoardView } from "../board/ValidationBoardView";
import { DiagnosisView } from "../diagnosis/DiagnosisView";
import { ProjectOverviewView } from "../projects/ProjectOverviewView";
import { ResearchView } from "../research/ResearchView";
import { WorkspaceHomeView } from "./WorkspaceHomeView";
import {
  clearPipelineStatus,
  getProjectPipelineStatus,
  INITIAL_ANALYSIS_STAGES,
} from "./initialAnalysisPipeline";

vi.mock("../../hooks/useResearchStatus", () => ({
  useResearchStatus: () => ({
    status: { state: "configured", externalAvailable: true, syntheticAvailable: true },
    error: null,
    refresh: vi.fn(),
  }),
}));

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("Automated Initial AI Analysis Pipeline & Demoted Manual Triggers", () => {
  beforeEach(() => {
    localStorage.clear();
    resetMockState();
    clearPipelineStatus();
    vi.clearAllMocks();
  });

  it("auto-dispatches all 3 AI analysis stages with AiProgressDialog milestones and navigates into workspace", async () => {
    const user = userEvent.setup();
    const createdProject = {
      ...createMockProject({
        idea: "Automated AP audit for logistics hubs",
        targetCustomer: "Freight Controllers",
      }),
      id: "proj-auto-1",
    };

    const researchGate = deferred<typeof createdProject>();
    const boardGate = deferred<void>();
    const diagnosisGate = deferred<void>();

    const onCreateProject = vi.fn().mockResolvedValue(createdProject);
    const onRunResearch = vi.fn().mockReturnValue(researchGate.promise);
    const onStartValidationBoard = vi.fn().mockReturnValue(boardGate.promise);
    const onSynthesizeDiagnosis = vi.fn().mockReturnValue(diagnosisGate.promise);
    const onNavigate = vi.fn();

    render(
      <WorkspaceHomeView
        projects={mockProjects}
        onNavigate={onNavigate}
        onCreateProject={onCreateProject}
        onRunResearch={onRunResearch}
        onStartValidationBoard={onStartValidationBoard}
        onSynthesizeDiagnosis={onSynthesizeDiagnosis}
      />
    );

    const textarea = screen.getByRole("textbox", { name: /Ask Anlyzr prompt input/i });
    await user.type(textarea, "Automated AP audit for logistics hubs");
    await user.click(screen.getByRole("button", { name: /Start validation/i }));

    // Step 1 milestone active
    await waitFor(() => {
      expect(screen.getByRole("dialog")).toBeInTheDocument();
      expect(onRunResearch).toHaveBeenCalledWith("proj-auto-1");
    });
    for (const stage of INITIAL_ANALYSIS_STAGES) {
      expect(screen.getAllByText(stage.label).length).toBeGreaterThan(0);
    }

    await act(async () => {
      researchGate.resolve(createdProject);
    });

    await waitFor(() => expect(onStartValidationBoard).toHaveBeenCalledWith("proj-auto-1"));

    await act(async () => {
      boardGate.resolve();
    });

    await waitFor(() => expect(onSynthesizeDiagnosis).toHaveBeenCalledWith(createdProject));

    await act(async () => {
      diagnosisGate.resolve();
    });

    await waitFor(() => {
      expect(onNavigate).toHaveBeenCalledWith("/projects/proj-auto-1");
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    expect(getProjectPipelineStatus("proj-auto-1")).toMatchObject({
      research: "completed",
      board: "completed",
      diagnosis: "completed",
    });
  });

  it("catches step failures gracefully, marks 'Pending retry', and still enters the workspace", async () => {
    const user = userEvent.setup();
    const createdProject = {
      ...createMockProject({
        idea: "Fleet cold-chain compliance monitor",
        targetCustomer: "Fleet Managers",
      }),
      id: "proj-resilient-1",
    };

    const onCreateProject = vi.fn().mockResolvedValue(createdProject);
    const onRunResearch = vi.fn().mockRejectedValue(new Error("External research rate limit exceeded"));
    const onStartValidationBoard = vi.fn().mockResolvedValue(undefined);
    const onSynthesizeDiagnosis = vi.fn().mockRejectedValue(new Error("SWOT write timeout"));
    const onNavigate = vi.fn();

    render(
      <WorkspaceHomeView
        projects={mockProjects}
        onNavigate={onNavigate}
        onCreateProject={onCreateProject}
        onRunResearch={onRunResearch}
        onStartValidationBoard={onStartValidationBoard}
        onSynthesizeDiagnosis={onSynthesizeDiagnosis}
      />
    );

    await user.type(
      screen.getByRole("textbox", { name: /Ask Anlyzr prompt input/i }),
      "Fleet cold-chain compliance monitor"
    );
    await user.click(screen.getByRole("button", { name: /Start validation/i }));

    await waitFor(() => {
      expect(onNavigate).toHaveBeenCalledWith("/projects/proj-resilient-1");
    });

    const status = getProjectPipelineStatus("proj-resilient-1");
    expect(status?.research).toBe("pending_retry");
    expect(status?.board).toBe("completed");
    expect(status?.diagnosis).toBe("pending_retry");
    expect(status?.errors.research).toContain("rate limit");

    // Overview and subviews expose actionable "Pending retry" state without crashing
    render(
      <ProjectOverviewView
        project={createdProject}
        isWorking={false}
        onNavigate={onNavigate}
        onNotice={vi.fn()}
      />
    );
    expect(screen.getByText(/Pending retry:/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Retry pending steps/i })).toBeInTheDocument();
  });

  it("keeps research and board actions available and auto-populates 8-dimension certainty and SWOT in DiagnosisView", async () => {
    const project = await createProject({
      idea: "Automated customs broker copilot",
      targetCustomer: "Import Operations Leads",
    });

    const onRunResearch = vi.fn().mockResolvedValue(project);
    const researchRender = render(<ResearchView project={project} onRunResearch={onRunResearch} />);
    await userEvent.click(screen.getByRole("button", { name: "Run synthetic research" }));
    expect(onRunResearch).toHaveBeenCalledWith(project.id, { provider: "synthetic" });
    researchRender.unmount();

    const emptyBoardService: IValidationBoardService = {
      startRun: vi.fn(),
      getLatestRun: vi.fn().mockResolvedValue(null),
      getRunSnapshot: vi.fn(),
    };

    const boardRender = render(<ValidationBoardView projectId={project.id} service={emptyBoardService} />);
    await waitFor(() => {
      expect(screen.getByText("No Validation Board Run Active")).toBeInTheDocument();
    });
    const boardButtons = screen.getAllByRole("button");
    expect(boardButtons.some((btn) => btn.textContent?.includes("Re-run board"))).toBe(true);
    expect(boardButtons.some((btn) => btn.textContent?.trim() === "Start validation board")).toBe(false);
    boardRender.unmount();

    render(
      <DiagnosisView
        project={project}
        isWorking={false}
        onLaunchMarketingExperiment={vi.fn()}
        onNotice={vi.fn()}
      />
    );

    expect(screen.getByRole("heading", { name: /8-Dimension Certainty Baseline/i })).toBeInTheDocument();
    expect(screen.getByText("Execution & Solution Readiness")).toBeInTheDocument();
    expect(screen.getByText("Willingness to Pay")).toBeInTheDocument();
    // Auto-seeded baseline SWOT entries render without requiring a click
    expect(await screen.findByText(/Focused wedge for Import Operations Leads/i)).toBeInTheDocument();

    // Desk Research cap invariant remains intact (scores <= 70%)
    const percentBadges = screen.getAllByText(/^\d+%$/);
    for (const badge of percentBadges) {
      const value = Number.parseInt(badge.textContent || "0", 10);
      expect(value).toBeLessThanOrEqual(DESK_RESEARCH_CERTAINTY_CAP);
    }
  });
});

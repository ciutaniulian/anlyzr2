import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { mockProjects } from "../../mocks/mockProjects";
import { createBranch, createExperiment, recordExperimentResult, selectBranch } from "../../services/mock/projectService";
import { BranchesView } from "./BranchesView";

function project() {
  return structuredClone(mockProjects.find((item) => item.id === "proj-b2b")!);
}

describe("branch promotion evidence", () => {
  it("marks legacy promoted branches as unreviewed and keeps their direction read-only", () => {
    const item = project();
    item.branches[0].status = "promoted";
    render(<BranchesView project={item} isWorking={false} onCreateBranch={vi.fn()}
      onUpdateBranch={vi.fn()} onUpdateBranchStatus={vi.fn()} onNotice={vi.fn()} />);

    const historicalBranch = screen.getByText(/Historical promotion — supporting evidence has not been reviewed/i).closest("article")!;
    expect(within(historicalBranch).queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
  });

  it("explains why a branch with only synthetic evidence cannot be promoted", () => {
    const onPromoteBranch = vi.fn();
    render(<BranchesView project={project()} isWorking={false} onCreateBranch={vi.fn()}
      onPromoteBranch={onPromoteBranch} onNotice={vi.fn()} />);

    fireEvent.click(screen.getAllByRole("button", { name: "Promote" })[0]);
    expect(screen.getByText(/No completed experiment with recorded customer evidence/i)).toBeInTheDocument();
    expect(onPromoteBranch).not.toHaveBeenCalled();
  });

  it("submits the specific completed experiment and linked evidence", async () => {
    const item = project();
    const experiment = item.experiments[0];
    const evidence = item.evidence.find((record) => record.id === experiment.evidenceGenerated[0])!;
    experiment.status = "complete";
    experiment.actualOutcome = "A customer requested a follow-up.";
    evidence.status = "user_supplied";
    evidence.kind = "customer_statement";
    const onPromoteBranch = vi.fn().mockResolvedValue(item);
    render(<BranchesView project={item} isWorking={false} onCreateBranch={vi.fn()}
      onPromoteBranch={onPromoteBranch} onNotice={vi.fn()} />);

    fireEvent.click(screen.getAllByRole("button", { name: "Promote" })[0]);
    fireEvent.click(screen.getByRole("button", { name: "Promote branch" }));
    await waitFor(() => expect(onPromoteBranch).toHaveBeenCalledWith(item.id,
      expect.any(String), { experimentId: experiment.id, evidenceId: evidence.id }));
  });

  it("renders inline side-by-side branch comparison when 2 or more branches exist", () => {
    const item = project();
    expect(item.branches.length).toBeGreaterThanOrEqual(2);

    render(<BranchesView project={item} isWorking={false} onCreateBranch={vi.fn()}
      onUpdateBranch={vi.fn()} onUpdateBranchStatus={vi.fn()} onNotice={vi.fn()} />);

    expect(screen.getByText("Branch comparison")).toBeInTheDocument();
    expect(screen.getByText("Side-by-side")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Compare branches" })).toBeInTheDocument();
  });

  it("renders low-score pivot banner and 2-4 candidate branch cards side-by-side", () => {
    const item = project();
    item.confidence = 32;
    item.decision = "pivot";
    item.branches = [
      ...item.branches,
      {
        id: "branch-sug-1",
        projectId: item.id,
        parentBranchId: item.branches[0].id,
        name: "Narrower ICP: Sub-segment",
        reason: "Focus on urgent mid-market controllers.",
        pivotType: "narrower_icp",
        assumptionsChanged: ["Target customer"],
        changedTargetCustomer: "Mid-market construction controllers",
        changedValueProposition: "Automated lien waiver checks",
        unresolvedQuestion: "Do urgent controllers convert faster?",
        intendedExperiment: "15-prospect targeted outreach",
        verdict: "test_demand",
        status: "suggested",
        confidence: 32,
      },
      {
        id: "branch-sug-2",
        projectId: item.id,
        parentBranchId: item.branches[0].id,
        name: "Wedge Offer Pivot",
        reason: "Lower commitment with a 48h audit.",
        pivotType: "channel_wedge",
        assumptionsChanged: ["Offer wedge"],
        changedTargetCustomer: "Regional finance managers",
        changedValueProposition: "Free 48-hour AP close diagnostic",
        unresolvedQuestion: "Will buyers book a free diagnostic?",
        intendedExperiment: "10-buyer concierge audit test",
        verdict: "test_demand",
        status: "suggested",
        confidence: 32,
      },
    ];

    render(
      <BranchesView
        project={item}
        isWorking={false}
        onCreateBranch={vi.fn()}
        onSelectBranch={vi.fn()}
        onNotice={vi.fn()}
      />
    );

    expect(screen.getByText("Low-score pivot directions ready")).toBeInTheDocument();
    const grid = screen.getByTestId("suggested-branches-grid");
    expect(within(grid).getByText("Narrower ICP: Sub-segment")).toBeInTheDocument();
    expect(within(grid).getByText("Wedge Offer Pivot")).toBeInTheDocument();
    expect(within(grid).getByText("Mid-market construction controllers")).toBeInTheDocument();
    expect(within(grid).getByText("Do urgent controllers convert faster?")).toBeInTheDocument();
    expect(within(grid).getByText("15-prospect targeted outreach")).toBeInTheDocument();
    expect(within(grid).getAllByRole("button", { name: "Select & Activate Direction" })).toHaveLength(2);
  });

  it("triggers branch activation when clicking Select & Activate Direction", async () => {
    const item = project();
    item.branches = [
      ...item.branches,
      {
        id: "branch-sug-1",
        projectId: item.id,
        parentBranchId: item.branches[0].id,
        name: "Narrower ICP: Sub-segment",
        reason: "Focus on urgent mid-market controllers.",
        pivotType: "narrower_icp",
        assumptionsChanged: ["Target customer"],
        changedTargetCustomer: "Mid-market construction controllers",
        changedValueProposition: "Automated lien waiver checks",
        unresolvedQuestion: "Do urgent controllers convert faster?",
        intendedExperiment: "15-prospect targeted outreach",
        verdict: "test_demand",
        status: "suggested",
        confidence: 32,
      },
    ];
    const onSelectBranch = vi.fn().mockResolvedValue({
      ...item,
      targetCustomer: "Mid-market construction controllers",
    });
    const onNotice = vi.fn();

    render(
      <BranchesView
        project={item}
        isWorking={false}
        onCreateBranch={vi.fn()}
        onSelectBranch={onSelectBranch}
        onNotice={onNotice}
      />
    );

    const grid = screen.getByTestId("suggested-branches-grid");
    fireEvent.click(within(grid).getByRole("button", { name: "Select & Activate Direction" }));

    await waitFor(() => expect(onSelectBranch).toHaveBeenCalledWith(item.id, "branch-sug-1"));
    expect(onNotice).toHaveBeenCalledWith('Activated "Narrower ICP: Sub-segment" as the current testing direction.');
  });

  it("creates and immediately activates a custom branch via Create Custom Branch", async () => {
    const item = project();
    const onCreateBranch = vi.fn().mockResolvedValue(item);
    const onNotice = vi.fn();

    render(
      <BranchesView
        project={item}
        isWorking={false}
        onCreateBranch={onCreateBranch}
        onSelectBranch={vi.fn()}
        onNotice={onNotice}
      />
    );

    fireEvent.click(screen.getAllByRole("button", { name: "Create Custom Branch" })[0]);
    fireEvent.change(screen.getByPlaceholderText("e.g. Mid-Market CFO Positioning"), {
      target: { value: "Enterprise ERP Wedge" },
    });
    fireEvent.change(screen.getByPlaceholderText("e.g. Construction CFOs"), {
      target: { value: "Enterprise Construction CFOs" },
    });
    fireEvent.change(screen.getByPlaceholderText("e.g. Real-time lien waiver reconciliation"), {
      target: { value: "Real-time job-costing sync" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Create & Activate Branch" }));

    await waitFor(() =>
      expect(onCreateBranch).toHaveBeenCalledWith(
        item.id,
        expect.objectContaining({
          name: "Enterprise ERP Wedge",
          changedTargetCustomer: "Enterprise Construction CFOs",
          changedValueProposition: "Real-time job-costing sync",
          activateImmediately: true,
          pivotType: "custom",
        })
      )
    );
    expect(onNotice).toHaveBeenCalledWith('Custom branch "Enterprise ERP Wedge" created and activated.');
  });

  it("mock service generates 2-4 pivot branches on low score and activates selected or custom branch", async () => {
    const baseProject = mockProjects.find((p) => p.id === "proj-b2b")!;
    const withExp = await createExperiment(baseProject.id, {
      type: "outreach",
      hypothesis: "Contractors will reply to broad AP automation outreach",
      method: "25-prospect cold email batch",
      audience: baseProject.targetCustomer,
      expectedOutcome: "At least 15% positive replies",
      successThreshold: 15,
      failureThreshold: 5,
      minimumSampleSize: 20,
      metricUnit: "percent",
      status: "running",
    });
    const runningExp = withExp.experiments[0];

    const afterLowScore = await recordExperimentResult(baseProject.id, runningExp.id, {
      actualOutcome: "0 positive replies from 25 outreach emails",
      status: "complete",
      interpretation: "Broad buyer segment did not engage.",
      observedValue: 0,
      observedSampleSize: 25,
      resultOutcome: "failure",
    });

    const suggested = afterLowScore.branches.filter((b) => b.status === "suggested");
    expect(suggested.length).toBeGreaterThanOrEqual(2);
    expect(suggested.length).toBeLessThanOrEqual(4);
    expect(afterLowScore.branches.some((b) => b.status === "baseline" || b.pivotType === "baseline")).toBe(true);

    const activated = await selectBranch(baseProject.id, suggested[0].id);
    const activeBranch = activated.branches.find((b) => b.id === suggested[0].id)!;
    expect(activeBranch.status).toBe("active");
    expect(activated.targetCustomer).toBe(suggested[0].changedTargetCustomer);
    expect(activated.replySynthesis).toBeUndefined();
    expect(activated.currentHypothesis.riskiest).toBe(true);
    expect(activated.currentHypothesis.status).toBe("untested");
    expect(activated.experiments.length).toBeGreaterThan(afterLowScore.experiments.length);

    const customActivated = await createBranch(baseProject.id, {
      name: "Custom Direct Pilot",
      reason: "Test direct pilot offer",
      assumptionsChanged: ["Offer"],
      changedTargetCustomer: "VP Finance at 100-person contractors",
      changedValueProposition: "48-hour close audit",
      activateImmediately: true,
      pivotType: "custom",
    });
    expect(customActivated.targetCustomer).toBe("VP Finance at 100-person contractors");
    expect(customActivated.originalIdea).toBe("48-hour close audit");
    expect(customActivated.branches.find((b) => b.id === suggested[0].id)?.status).toBe("paused");
  });
});

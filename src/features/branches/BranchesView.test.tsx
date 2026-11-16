import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { mockProjects } from "../../mocks/mockProjects";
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
});

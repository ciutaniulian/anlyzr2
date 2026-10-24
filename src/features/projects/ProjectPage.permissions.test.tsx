import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ProjectPage } from "./ProjectPage";
import { mockProjects } from "../../mocks/mockProjects";

const handlers = () => ({ onNavigate: vi.fn(), onNotice: vi.fn(), onRunResearch: vi.fn(), onCreateBranch: vi.fn(),
  onApproveCampaign: vi.fn(), onLaunchMarketingExperiment: vi.fn(), onUpdateProject: vi.fn(),
  onCreateHypothesis: vi.fn(), onRecordDecision: vi.fn(), onStartAutonomousValidation: vi.fn() });

describe("project permission controls", () => {
  it("keeps navigation and dossier export available to readers while hiding editing and research controls", async () => {
    const props = handlers();
    const project = { ...mockProjects[0], decision: "research_more" as const, evidence: [] };
    const { rerender } = render(<ProjectPage {...props} project={project} tab="overview" isWorking={false} isOwner={false} permissions={["PROJECT_READ"]} />);
    expect(screen.getByText(/Your role cannot edit/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Settings$/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Explore sourced context/ })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "2. Discovery" }));
    expect(props.onNavigate).toHaveBeenCalled();
    rerender(<ProjectPage {...props} project={project} tab="dossier" isWorking={false} isOwner={false} canShareReport={false} permissions={["PROJECT_READ"]} />);
    expect(screen.getByRole("button", { name: /Print|Export PDF/i })).toBeEnabled();
    expect(props.onUpdateProject).not.toHaveBeenCalled();
    expect(props.onRunResearch).not.toHaveBeenCalled();
  });

  it("allows writers to edit but cannot start AI research or boards without those capabilities", () => {
    const props = handlers();
    const project = { ...mockProjects[0], decision: "research_more" as const, evidence: [] };
    const { rerender } = render(<ProjectPage {...props} project={project} tab="overview" isWorking={false} isOwner={false} permissions={["PROJECT_READ", "PROJECT_WRITE"]} />);
    expect(screen.getByRole("button", { name: /^Settings$/ })).toBeEnabled();
    expect(screen.getByRole("button", { name: /Explore sourced context/ })).toBeDisabled();
    rerender(<ProjectPage {...props} project={project} tab="board" isWorking={false} isOwner={false} permissions={["PROJECT_READ", "PROJECT_WRITE"]} />);
    expect(screen.getAllByRole("button", { name: /Start|Run.*board|Launch/i }).every((button) => button.hasAttribute("disabled"))).toBe(true);
  });
});

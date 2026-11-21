import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ProjectPage } from "./ProjectPage";
import { Sidebar } from "../../app/layout/Sidebar";
import { mockProjects } from "../../mocks/mockProjects";

const handlers = () => ({ onNavigate: vi.fn(), onNotice: vi.fn(), onRunResearch: vi.fn(), onCreateBranch: vi.fn(),
  onApproveCampaign: vi.fn(), onLaunchMarketingExperiment: vi.fn(), onUpdateProject: vi.fn(),
  onCreateHypothesis: vi.fn(), onRecordDecision: vi.fn(), onStartAutonomousValidation: vi.fn() });

describe("project permission controls", () => {
  it("keeps navigation and dossier export available to readers while hiding editing and research controls", async () => {
    const props = handlers();
    const project = { ...mockProjects[0], decision: "research_more" as const, evidence: [] };
    const { rerender } = render(
      <>
        <Sidebar
          route={{ name: "project", projectId: project.id, tab: "overview", stage: "strategy" }}
          projects={[project]}
          activeProject={project}
          subscription={null}
          isNavOpen={false}
          onNavigate={props.onNavigate}
        />
        <ProjectPage {...props} project={project} tab="overview" isWorking={false} isOwner={false} permissions={["PROJECT_READ"]} />
      </>
    );
    expect(screen.getByText(/Your role cannot edit/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Settings$/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Explore sourced context/ })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "2. Discovery" }));
    expect(props.onNavigate).toHaveBeenCalled();
    rerender(<ProjectPage {...props} project={project} tab="dossier" isWorking={false} isOwner={false} canShareReport={false} permissions={["PROJECT_READ"]} />);
    expect(await screen.findByRole("button", { name: /Print|Export PDF/i })).toBeEnabled();
    expect(props.onUpdateProject).not.toHaveBeenCalled();
    expect(props.onRunResearch).not.toHaveBeenCalled();
  });

  it("allows writers to edit but cannot start AI research or boards without those capabilities", async () => {
    const props = handlers();
    const project = { ...mockProjects[0], decision: "research_more" as const, evidence: [] };
    const { rerender } = render(<ProjectPage {...props} project={project} tab="overview" isWorking={false} isOwner={false} permissions={["PROJECT_READ", "PROJECT_WRITE"]} />);
    expect(screen.getByRole("button", { name: /^Settings$/ })).toBeEnabled();
    expect(screen.getByRole("button", { name: /Explore sourced context/ })).toBeDisabled();
    rerender(<ProjectPage {...props} project={project} tab="board" isWorking={false} isOwner={false} permissions={["PROJECT_READ", "PROJECT_WRITE"]} />);
    expect((await screen.findAllByRole("button", { name: /Start|Run.*board|Launch/i })).every((button) => button.hasAttribute("disabled"))).toBe(true);
  });

  describe("Milestone 2: Shell, Navigation & Decision Flow Consolidation", () => {
    it("renders Record Decision button in header on any tab and opens DecisionRecordModal", async () => {
      const props = handlers();
      const project = { ...mockProjects[0], decision: "research_more" as const, evidence: [] };
      render(
        <ProjectPage
          {...props}
          project={project}
          tab="validate"
          isWorking={false}
          isOwner={true}
          permissions={["PROJECT_READ", "PROJECT_WRITE"]}
        />
      );

      const recordDecisionBtn = screen.getByRole("button", { name: "Record Decision" });
      expect(recordDecisionBtn).toBeInTheDocument();

      await userEvent.click(recordDecisionBtn);
      expect(await screen.findByRole("dialog", { name: /Record validation decision/i })).toBeInTheDocument();
    });

    it("opens DecisionRecordModal when Step 5 (Decision) is clicked in DecisionLoopRail", async () => {
      const props = handlers();
      const project = { ...mockProjects[0], decision: "research_more" as const, evidence: [] };
      render(
        <ProjectPage
          {...props}
          project={project}
          tab="validate"
          isWorking={false}
          isOwner={true}
          permissions={["PROJECT_READ", "PROJECT_WRITE"]}
        />
      );

      const decisionStep = screen.getByRole("button", { name: /Decision:/i });
      expect(decisionStep).toBeInTheDocument();

      await userEvent.click(decisionStep);
      expect(await screen.findByRole("dialog", { name: /Record validation decision/i })).toBeInTheDocument();
    });

    it("renders clean stage tab buttons without redundant select dropdown (F-01)", () => {
      const props = handlers();
      const project = { ...mockProjects[0], decision: "research_more" as const, evidence: [] };
      render(
        <ProjectPage
          {...props}
          project={project}
          tab="validate"
          isWorking={false}
          isOwner={true}
          permissions={["PROJECT_READ", "PROJECT_WRITE"]}
        />
      );

      const projectSections = screen.getByRole("navigation", { name: "Project sections" });
      expect(within(projectSections).getByRole("button", { name: "Board" })).toBeInTheDocument();
      expect(within(projectSections).getByRole("button", { name: "Validate" })).toBeInTheDocument();
      expect(within(projectSections).getByRole("button", { name: "Diagnosis" })).toBeInTheDocument();
      expect(within(projectSections).queryByRole("combobox")).toBeNull();
    });

    it("renders kbd shortcut indicators on stage pills and DecisionLoopRail steps (F-16)", () => {
      const props = handlers();
      const project = { ...mockProjects[0], decision: "research_more" as const, evidence: [] };
      render(
        <>
          <Sidebar
            route={{ name: "project", projectId: project.id, tab: "validate", stage: "validation" }}
            projects={[project]}
            activeProject={project}
            subscription={null}
            isNavOpen={false}
            onNavigate={props.onNavigate}
          />
          <ProjectPage
            {...props}
            project={project}
            tab="validate"
            isWorking={false}
            isOwner={true}
            permissions={["PROJECT_READ", "PROJECT_WRITE"]}
          />
        </>
      );

      // Stage pills have Ctrl 1..4 shortcuts
      const stagesNav = screen.getByRole("navigation", { name: "Lifecycle stages" });
      expect(within(stagesNav).getByText("Ctrl 1")).toBeInTheDocument();
      expect(within(stagesNav).getByText("Ctrl 2")).toBeInTheDocument();
      expect(within(stagesNav).getByText("Ctrl 3")).toBeInTheDocument();
      expect(within(stagesNav).getByText("Ctrl 4")).toBeInTheDocument();

      // DecisionLoopRail has shortcut indicators
      const rail = screen.getByRole("navigation", { name: "Validation decision loop" });
      expect(within(rail).getByText("Ctrl 1")).toBeInTheDocument();
      expect(within(rail).getByText("Ctrl 2")).toBeInTheDocument();
      expect(within(rail).getByText("Ctrl 3")).toBeInTheDocument();
      expect(within(rail).getByText("Ctrl 4")).toBeInTheDocument();
    });
  });
});

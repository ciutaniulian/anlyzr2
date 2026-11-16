import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { ProjectPage } from "./ProjectPage";
import { normalizeProject } from "../../domain/projectNormalization";
import type { BusinessProject } from "../../domain/project";

describe("ProjectPage (Bare Backend Object Resilience)", () => {
  it("renders overview without throwing when backed by a bare backend response", () => {
    const rawBackendProject = {
      id: "proj-bare-backend",
      name: "Cloud Cost Optimizer",
      originalIdea: "Cut AWS bill by 40% automatically",
      targetCustomer: "DevOps Managers",
      stage: "idea" as const,
      decision: "research_more" as const,
      confidence: 35,
      health: "unknown" as const,
    };

    const project: BusinessProject = normalizeProject(rawBackendProject as Partial<BusinessProject>);

    const { container } = render(
      <ProjectPage
        project={project}
        tab="overview"
        isWorking={false}
        onNavigate={vi.fn()}
        onRunResearch={vi.fn()}
        onCreateBranch={vi.fn()}
        onApproveCampaign={vi.fn()}
        onLaunchMarketingExperiment={vi.fn()}
        onNotice={vi.fn()}
      />
    );

    expect(screen.getByText("Cloud Cost Optimizer")).toBeInTheDocument();
    expect(screen.getAllByText(/Target buyers will value and commit to Cloud Cost Optimizer/i).length).toBeGreaterThan(0);
    expect(container.querySelector(".project-header")).toBeInTheDocument();
    expect(container.querySelector(".project-nav-console")).toBeInTheDocument();
    expect(container.querySelector(".tab-bar")).toBeInTheDocument();
  });
});

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BusinessProject } from "../../domain/project";
import { mockProjects } from "../../mocks/mockProjects";
import { ValidationView } from "./ValidationView";
import { useProjects } from "../../hooks/useProjects";
import { activeProjectService } from "../../services/serviceFactory";

const mockUseSubscription = vi.fn();
vi.mock("../../hooks/useSubscription", () => ({
  useSubscription: () => mockUseSubscription(),
}));

describe("ValidationView Landing Page Features", () => {
  const baseProject: BusinessProject = {
    ...mockProjects[0],
    id: "proj-gen-1",
    landingPages: [],
  };

  it("unpublishes through the workspace action and shows the persisted draft", async () => {
    mockUseSubscription.mockReturnValue({ subscription: { tier: "builder" }, refresh: vi.fn() });
    const original = mockProjects[0];
    const page = original.landingPages[0];
    const unpublish = vi.spyOn(activeProjectService, "unpublishLandingPage");
    const update = vi.spyOn(activeProjectService, "updateLandingPage");
    function Workspace() {
      const projects = useProjects();
      const project = projects.byId.get(original.id);
      return project ? <ValidationView project={project} isWorking={projects.isWorking}
        onApproveCampaign={projects.approveCampaign} onPublishLandingPage={projects.publishLandingPage}
        onUnpublishLandingPage={projects.unpublishLandingPage} onUpdateLandingPage={projects.updateLandingPage}
        onNotice={vi.fn()} /> : null;
    }
    try {
      render(<Workspace />);
      await userEvent.selectOptions(await screen.findByRole("combobox", { name: "More validation tools" }), "landing_pages");
      expect(screen.getByText("Demo Preview")).toBeInTheDocument();
      await userEvent.click(screen.getByRole("button", { name: "Revert to Draft" }));
      await waitFor(() => expect(screen.getByRole("button", { name: "Publish Live" })).toBeInTheDocument());
      expect(unpublish).toHaveBeenCalledWith(original.id, page.id);
      expect(update).not.toHaveBeenCalled();
      expect((await activeProjectService.getProject(original.id))?.landingPages[0].state).toBe("draft");
      expect(screen.queryByRole("button", { name: "Revert to Draft" })).not.toBeInTheDocument();
    } finally {
      unpublish.mockRestore();
      update.mockRestore();
    }
  });

  it("renders locked state for free tier users when no page exists", async () => {
    mockUseSubscription.mockReturnValue({
      subscription: { tier: "free", creditsRemaining: 25, creditsTotal: 25 },
      refresh: vi.fn(),
    });

    render(
      <ValidationView
        project={baseProject}
        isWorking={false}
        onApproveCampaign={vi.fn()}
        onUpdateLandingPage={vi.fn()}
        onNotice={vi.fn()}
      />
    );

    // Switch to Landing Pages tab
    const tabSelect = screen.getByRole("combobox", { name: "More validation tools" });
    await userEvent.selectOptions(tabSelect, "landing_pages");

    expect(screen.getByText("Landing Page Creation Locked")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Upgrade to Builder to Create Landing Pages/i })).toBeInTheDocument();
  });

  it("uses the project owner's Team tier for a member's shared landing page", async () => {
    mockUseSubscription.mockReturnValue({
      subscription: { tier: "free", creditsRemaining: 25, creditsTotal: 25 },
      refresh: vi.fn(),
    });

    render(
      <ValidationView
        project={{ ...baseProject, effectiveTier: "team" }}
        isWorking={false}
        onApproveCampaign={vi.fn()}
        onUpdateLandingPage={vi.fn()}
        onNotice={vi.fn()}
      />
    );

    await userEvent.selectOptions(screen.getByRole("combobox", { name: "More validation tools" }), "landing_pages");
    expect(screen.getByRole("button", { name: /Generate Landing Page with Anlyzr/i })).toBeInTheDocument();
    expect(screen.queryByText("Landing Page Creation Locked")).not.toBeInTheDocument();
  });

  it("renders empty state with Generate Landing Page button when tier is builder or higher", async () => {
    mockUseSubscription.mockReturnValue({
      subscription: { tier: "builder", creditsRemaining: 100, creditsTotal: 100 },
      refresh: vi.fn(),
    });
    const onUpdateLandingPage = vi.fn().mockResolvedValue(baseProject);
    const onNotice = vi.fn();

    render(
      <ValidationView
        project={baseProject}
        isWorking={false}
        onApproveCampaign={vi.fn()}
        onUpdateLandingPage={onUpdateLandingPage}
        onNotice={onNotice}
      />
    );

    // Switch to Landing Pages tab
    const tabSelect = screen.getByRole("combobox", { name: "More validation tools" });
    await userEvent.selectOptions(tabSelect, "landing_pages");

    expect(screen.getByText("No Validation Landing Page Yet")).toBeInTheDocument();
    const generateBtn = screen.getByRole("button", { name: /Generate Landing Page with Anlyzr/i });
    expect(generateBtn).toBeInTheDocument();

    await userEvent.click(generateBtn);

    await waitFor(() => {
      expect(onUpdateLandingPage).toHaveBeenCalledWith(
        "proj-gen-1",
        expect.stringMatching(/^lp-/),
        expect.objectContaining({
          headline: expect.stringContaining(baseProject.name),
          audience: baseProject.targetCustomer,
          state: "draft",
        })
      );
      expect(onNotice).toHaveBeenCalledWith("Validation landing page generated successfully.");
    });
  });

  it("renders preview frame and opens edit content modal when page exists", async () => {
    const projectWithPage: BusinessProject = {
      ...baseProject,
      landingPages: [
        {
          id: "lp-existing-1",
          projectId: "proj-gen-1",
          slug: "docusign-ai-test",
          hypothesis: "Automate contract clause risk scoring",
          audience: "Legal Counsel",
          headline: "Clause Risk Analysis in Seconds",
          subheadline: "Stop manually reading 80-page MSAs.",
          valueProposition: "Instant redlining and risk analysis powered by legal LLMs.",
          valuePropBullets: ["SOC2 Type II", "Custom playbook matching"],
          cta: "Join waitlist",
          trustElements: ["No training on your data", "Cancel anytime"],
          pricingSignal: "Starts at $99/mo",
          state: "draft",
          visitorCount: 15,
          signupCount: 3,
        },
      ],
    };

    const onUpdateLandingPage = vi.fn().mockResolvedValue(projectWithPage);
    const onNotice = vi.fn();

    render(
      <ValidationView
        project={projectWithPage}
        isWorking={false}
        onApproveCampaign={vi.fn()}
        onUpdateLandingPage={onUpdateLandingPage}
        onNotice={onNotice}
      />
    );

    // Switch to Landing Pages tab
    const tabSelect = screen.getByRole("combobox", { name: "More validation tools" });
    await userEvent.selectOptions(tabSelect, "landing_pages");

    // Preview frame is rendered
    expect(screen.getAllByText("Clause Risk Analysis in Seconds")[0]).toBeInTheDocument();
    expect(screen.getByText(/Draft preview/i)).toBeInTheDocument();

    // Click Edit Content button
    const editBtn = screen.getByRole("button", { name: /Edit Content/i });
    await userEvent.click(editBtn);

    expect(screen.getByText("Edit Landing Page Content")).toBeInTheDocument();
    const headlineInput = screen.getByDisplayValue("Clause Risk Analysis in Seconds");
    await userEvent.clear(headlineInput);
    await userEvent.type(headlineInput, "Automated Contract Redlines");

    const saveBtn = screen.getByRole("button", { name: /Save Changes/i });
    await userEvent.click(saveBtn);

    await waitFor(() => {
      expect(onUpdateLandingPage).toHaveBeenCalledWith(
        "proj-gen-1",
        "lp-existing-1",
        expect.objectContaining({
          headline: "Automated Contract Redlines",
          audience: "Legal Counsel",
        })
      );
      expect(onNotice).toHaveBeenCalledWith("Landing page content updated successfully.");
    });
  }, 15000);
});

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mockProjects } from "../../mocks/mockProjects";
import { getProject, recordCampaignReplies, resetMockState } from "../../services/mock/projectService";
import { ValidationView } from "./ValidationView";

vi.mock("../../hooks/useSubscription", () => ({
  useSubscription: () => ({
    subscription: { tier: "pro", creditsRemaining: 500, creditsTotal: 500 },
    refresh: vi.fn(),
  }),
}));

describe("Outbound B2B Lead Selector & Autonomous Reply Synthesizer (Feature 4.1)", () => {
  beforeEach(() => {
    resetMockState();
  });

  it("renders Lead Discovery Table fields, selection checkboxes, and dynamic Review Outbound Pitch bar", async () => {
    const user = userEvent.setup();
    const project = mockProjects.find((p) => p.id === "proj-b2b")!;
    const onSaveOutreachMessage = vi.fn().mockResolvedValue(project);
    const onBulkUpdateProspects = vi.fn().mockResolvedValue(project);
    const onNotice = vi.fn();

    render(
      <ValidationView
        project={project}
        isWorking={false}
        onSaveOutreachMessage={onSaveOutreachMessage}
        onBulkUpdateProspects={onBulkUpdateProspects}
        onNotice={onNotice}
      />
    );

    await user.click(screen.getByRole("button", { name: /Choose audience/i }));

    // Table headers
    expect(screen.getByText(/Key Decision Maker/i)).toBeInTheDocument();
    expect(screen.getByText(/Channel \/ Substack/i)).toBeInTheDocument();
    expect(screen.getByText(/Verification Status/i)).toBeInTheDocument();
    expect(screen.getByText(/Fit Score/i)).toBeInTheDocument();

    // Select a single prospect checkbox
    const firstCheckbox = screen.getByRole("checkbox", {
      name: `Select prospect ${project.prospects[0].company}`,
    });
    await user.click(firstCheckbox);

    expect(
      screen.getByRole("button", { name: /Review Outbound Pitch \(1 Selected\)/i })
    ).toBeInTheDocument();

    // Toggle Select All
    const selectAll = screen.getByRole("checkbox", { name: "Select all visible prospects" });
    await user.click(selectAll);

    expect(
      screen.getByRole("button", {
        name: new RegExp(`Review Outbound Pitch \\(${project.prospects.length} Selected\\)`, "i"),
      })
    ).toBeInTheDocument();

    // Open Email Review & Tweak Modal
    await user.click(
      screen.getByRole("button", {
        name: new RegExp(`Review Outbound Pitch \\(${project.prospects.length} Selected\\)`, "i"),
      })
    );

    expect(screen.getByRole("dialog", { name: /Review & Tweak Outbound Pitch/i })).toBeInTheDocument();

    // Switch template to 15-min Problem Interview and verify token interpolation preview
    await user.click(screen.getByRole("button", { name: "15-min Problem Interview" }));
    const subjectInput = screen.getByLabelText("Subject Line") as HTMLInputElement;
    expect(subjectInput.value).toContain("{{company}}");

    const bodyInput = screen.getByLabelText("Pitch Body") as HTMLTextAreaElement;
    expect(bodyInput.value).toContain("{{contact}}");
    expect(screen.getByText(`Quick 15-min question for ${project.prospects[0].company}`)).toBeInTheDocument();

    // Dispatch batch outreach
    await user.click(screen.getByRole("button", { name: /Confirm & Dispatch Batch Outreach/i }));

    await waitFor(() => {
      expect(onSaveOutreachMessage).toHaveBeenCalledTimes(project.prospects.length);
      expect(onSaveOutreachMessage).toHaveBeenCalledWith(
        project.id,
        expect.objectContaining({
          prospectId: project.prospects[0].id,
          subject: `Quick 15-min question for ${project.prospects[0].company}`,
          reviewState: "approved",
        })
      );
    });
    expect(onNotice).toHaveBeenCalledWith(
      expect.stringContaining(`Dispatched batch outreach (${project.prospects.length} personalized pitches queued).`)
    );
  });

  it("synthesizes incoming replies into structured Evidence with sentiment score, objection tags, and updated dimension certainty", async () => {
    const user = userEvent.setup();
    let activeProject = (await getProject("proj-b2b"))!;

    const handleReplies = vi.fn(async (projectId, campaignId, replies) => {
      activeProject = await recordCampaignReplies(projectId, campaignId, replies);
      return activeProject;
    });
    const onNotice = vi.fn();

    const { rerender } = render(
      <ValidationView
        project={activeProject}
        isWorking={false}
        onRecordCampaignReplies={handleReplies}
        onNotice={onNotice}
      />
    );

    await user.click(screen.getByRole("button", { name: /Read signals/i }));
    expect(screen.getByText(/Autonomous Reply Synthesizer/i)).toBeInTheDocument();

    // Trigger "Interested in beta"
    await user.click(screen.getByRole("button", { name: "Interested in beta" }));
    await waitFor(() => expect(onNotice).toHaveBeenCalledTimes(1));

    rerender(
      <ValidationView
        project={activeProject}
        isWorking={false}
        onRecordCampaignReplies={handleReplies}
        onNotice={onNotice}
      />
    );

    expect(screen.getByText(/Sentiment: 88%/i)).toBeInTheDocument();
    expect(screen.getAllByText(/#beta_interest/i).length).toBeGreaterThan(0);

    // Demand dimension should now have Real Observed evidence pushing certainty > 70%
    const demandScore = activeProject.evidenceStrength.find((s) => s.dimension === "demand");
    expect(demandScore).toBeDefined();
    expect(demandScore!.score).toBeGreaterThan(70);

    // Trigger "Send pricing" and "Not relevant"
    await user.click(screen.getByRole("button", { name: "Send pricing" }));
    await waitFor(() => expect(onNotice).toHaveBeenCalledTimes(2));

    rerender(
      <ValidationView
        project={activeProject}
        isWorking={false}
        onRecordCampaignReplies={handleReplies}
        onNotice={onNotice}
      />
    );

    await user.click(screen.getByRole("button", { name: "Not relevant" }));
    await waitFor(() => expect(onNotice).toHaveBeenCalledTimes(3));

    rerender(
      <ValidationView
        project={activeProject}
        isWorking={false}
        onRecordCampaignReplies={handleReplies}
        onNotice={onNotice}
      />
    );

    expect(screen.getAllByText(/#pricing_inquiry/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/#not_relevant/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText("Real Observed").length).toBeGreaterThan(0);
  });
});

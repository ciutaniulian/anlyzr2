import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { BusinessProject } from "../../domain/project";
import { mockProjects } from "../../mocks/mockProjects";
import { ValidationView } from "./ValidationView";

const mockUseSubscription = vi.fn();
vi.mock("../../hooks/useSubscription", () => ({
  useSubscription: () => mockUseSubscription(),
}));

function renderValidation(project: BusinessProject) {
  return render(
    <ValidationView
      project={project}
      isWorking={false}
      onApproveCampaign={vi.fn()}
      onDispatchCampaign={vi.fn()}
      onUpdateLandingPage={vi.fn().mockResolvedValue(project)}
      onCreateExperiment={vi.fn().mockResolvedValue(project)}
      onNotice={vi.fn()}
    />
  );
}

describe("Validation workflow capability discoverability", () => {
  const b2bProject = mockProjects.find((project) => project.id === "proj-b2b")!;

  beforeEach(() => {
    mockUseSubscription.mockReturnValue({
      subscription: { tier: "builder", creditsRemaining: 100, creditsTotal: 100 },
      refresh: vi.fn(),
    });
  });

  it("uses the project owner's Team tier for campaign controls on a free member account", async () => {
    mockUseSubscription.mockReturnValue({
      subscription: { tier: "free", creditsRemaining: 25, creditsTotal: 25 },
      refresh: vi.fn(),
    });
    renderValidation({ ...b2bProject, effectiveTier: "team" });

    await userEvent.click(screen.getByRole("button", { name: /Launch outreach/i }));

    expect(screen.getByRole("button", { name: /Approve ready batch/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Dispatch Campaign Emails/i })).toBeInTheDocument();
    expect(screen.queryByText("Sending outreach emails is disabled on the Free tier.")).not.toBeInTheDocument();
  });

  it("surfaces outreach after an ICP is defined and customer signals are still missing", async () => {
    const user = userEvent.setup();
    renderValidation({ ...b2bProject, replyInsights: [] });

    await user.click(screen.getByRole("button", { name: /Choose audience/i }));

    expect(screen.getByText("Turn your ICP into customer conversations")).toBeInTheDocument();
    expect(
      screen.getByText("Contact matched prospects to collect direct problem, urgency, and buying-intent signals.")
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Start outreach" }));
    expect(screen.getByText("Outreach Messages & Approvals")).toBeInTheDocument();
  });

  it("does not surface outreach before an ICP exists or after customer signals arrive", async () => {
    const user = userEvent.setup();
    const withoutIcp = { ...b2bProject, icp: undefined, replyInsights: [] };
    const { rerender } = renderValidation(withoutIcp);

    expect(screen.queryByRole("button", { name: /Launch outreach/i })).not.toBeInTheDocument();

    rerender(
      <ValidationView
        project={b2bProject}
        isWorking={false}
        onApproveCampaign={vi.fn()}
        onNotice={vi.fn()}
      />
    );
    await user.click(screen.getByRole("button", { name: /Choose audience/i }));
    expect(screen.queryByRole("button", { name: "Start outreach" })).not.toBeInTheDocument();
  });

  it("surfaces the landing page builder when a project is ready to test demand", async () => {
    const user = userEvent.setup();
    renderValidation({ ...b2bProject, landingPages: [], decision: "test_demand" });

    await user.click(screen.getByRole("button", { name: /^Experiments/i }));

    expect(screen.getByText("Measure demand with a focused test page")).toBeInTheDocument();
    expect(
      screen.getByText("Create a focused page to measure visitor interest, CTA clicks, and signups.")
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Create test landing page" }));
    expect(screen.getByText("No Validation Landing Page Yet")).toBeInTheDocument();
  });

  it("keeps the builder under More tools before the project reaches demand testing", async () => {
    const user = userEvent.setup();
    renderValidation({
      ...b2bProject,
      decision: "research_more",
      experiments: [],
      landingPages: [],
    });

    await user.click(screen.getByRole("button", { name: /^Experiments/i }));
    expect(screen.queryByRole("button", { name: "Create test landing page" })).not.toBeInTheDocument();

    const moreTools = screen.getByRole("combobox", { name: "More validation tools" });
    expect(moreTools).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Landing page" })).toBeInTheDocument();
  });

  it("navigates between outreach workflow steps directly via the tab bar", async () => {
    const user = userEvent.setup();
    renderValidation(b2bProject);

    const audienceBtn = screen.getByRole("button", { name: /Choose audience/i });
    await user.click(audienceBtn);
    expect(audienceBtn).toHaveClass("is-active");

    // Test navigation from Prospects to Outreach
    const outreachBtn = screen.getByRole("button", { name: /Launch outreach/i });
    await user.click(outreachBtn);
    expect(outreachBtn).toHaveClass("is-active");
    expect(screen.getByRole("button", { name: /Approve ready batch/i })).toBeInTheDocument();
  });

  it("saves recipient email on pressing Enter in prospects table (F-18)", async () => {
    const user = userEvent.setup();
    const onUpdateProspectState = vi.fn().mockResolvedValue(b2bProject);
    const onNotice = vi.fn();

    render(
      <ValidationView
        project={b2bProject}
        isWorking={false}
        onUpdateProspectState={onUpdateProspectState}
        onNotice={onNotice}
      />
    );

    await user.click(screen.getByRole("button", { name: /Choose audience/i }));

    const prospect = b2bProject.prospects[0];
    const emailInput = screen.getByLabelText(`Recipient email for ${prospect.company}`);
    await user.clear(emailInput);
    await user.type(emailInput, "cfo@acmebuild.com{enter}");

    expect(onUpdateProspectState).toHaveBeenCalledWith(
      b2bProject.id,
      prospect.id,
      expect.any(String),
      "verified",
      "cfo@acmebuild.com"
    );
    expect(onNotice).toHaveBeenCalledWith(`Recipient email marked manually verified for ${prospect.company}.`);
  });

  it("renders Open Validation Studio as primary CTA for landing page editing (F-08)", async () => {
    const user = userEvent.setup();
    renderValidation(b2bProject);

    await user.click(screen.getByRole("button", { name: /^Landing page/i }));
    const studioBtn = screen.getByRole("button", { name: /Open Validation Studio/i });
    expect(studioBtn).toBeInTheDocument();
  });
});

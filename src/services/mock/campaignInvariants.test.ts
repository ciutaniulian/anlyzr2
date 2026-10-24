import { beforeEach, describe, expect, it } from "vitest";
import {
  approveCampaign,
  bulkUpdateProspects,
  dispatchCampaign,
  getProject,
  resetMockState,
  saveOutreachMessage,
  updateOutreachMessageState,
  updateProspectState,
  updateSubscription,
} from "./projectService";

describe("Outreach Campaign Readiness Invariants", () => {
  beforeEach(() => {
    resetMockState();
  });

  it("requires explicitly entered verified recipient emails before dispatch", async () => {
    const project = await getProject("proj-b2b");
    const campaign = project!.campaigns[0];
    expect(campaign.readyProspectIds.length).toBeGreaterThan(0);
    await expect(dispatchCampaign(project!.id, campaign.id)).rejects.toThrow(/verified recipient email/i);

    for (const [index, prospectId] of campaign.readyProspectIds.entries()) {
      const prospect = project!.prospects.find((item) => item.id === prospectId)!;
      await updateProspectState(project!.id, prospectId, prospect.state, "verified", `recipient${index}@example.com`);
    }
    await expect(dispatchCampaign(project!.id, campaign.id)).resolves.toMatchObject({
      queuedCount: campaign.readyProspectIds.length,
    });

    const firstId = campaign.readyProspectIds[0];
    const firstProspect = project!.prospects.find((item) => item.id === firstId)!;
    const changed = await updateProspectState(project!.id, firstId, firstProspect.state, undefined, "changed@example.com");
    expect(changed.prospects.find((item) => item.id === firstId)?.verificationState).toBe("needs_review");
    await expect(dispatchCampaign(project!.id, campaign.id)).rejects.toThrow(/verified recipient email/i);
  });

  it("1. prospect added to campaign without approved message is NOT placed in readyProspectIds", async () => {
    const project = await getProject("proj-b2b");
    expect(project).not.toBeNull();

    const prospectId = project!.prospects[1].id; // pros-b2b-2 (needs_review message initially)
    const campaignId = project!.campaigns[0].id;

    // Reset message to draft
    const msg = project!.outreachMessages.find((m) => m.prospectId === prospectId)!;
    await updateOutreachMessageState(project!.id, msg.id, "draft");

    // Add to campaign
    const updated = await bulkUpdateProspects(project!.id, {
      prospectIds: [prospectId],
      action: "add_to_campaign",
      campaignId,
    });

    const campaign = updated.campaigns.find((c) => c.id === campaignId);
    expect(campaign?.readyProspectIds).not.toContain(prospectId);
  });

  it("2. draft -> needs_review places prospect in review, NOT ready", async () => {
    const project = await getProject("proj-b2b");
    expect(project).not.toBeNull();

    const prospectId = project!.prospects[1].id;
    const campaignId = project!.campaigns[0].id;

    // Save draft message
    const withDraft = await saveOutreachMessage(project!.id, {
      prospectId,
      campaignId,
      subject: "Lien waiver question",
      body: "Draft body text",
      reviewState: "draft",
    });

    const msgId = withDraft.outreachMessages.find((m) => m.prospectId === prospectId)!.id;
    const draftCamp = withDraft.campaigns.find((c) => c.id === campaignId);
    expect(draftCamp?.readyProspectIds).not.toContain(prospectId);

    // Move to needs_review
    const inReview = await updateOutreachMessageState(project!.id, msgId, "needs_review");
    const campaign = inReview.campaigns.find((c) => c.id === campaignId);

    expect(campaign?.needsReviewProspectIds).toContain(prospectId);
    expect(campaign?.readyProspectIds).not.toContain(prospectId);
  });

  it("3. needs_review -> approved transitions prospect to ready", async () => {
    const project = await getProject("proj-b2b");
    expect(project).not.toBeNull();

    const prospectId = project!.prospects[1].id;
    const campaignId = project!.campaigns[0].id;

    const withReview = await saveOutreachMessage(project!.id, {
      prospectId,
      campaignId,
      subject: "Lien waiver question",
      body: "Draft body text",
      reviewState: "needs_review",
    });

    const msgId = withReview.outreachMessages.find((m) => m.prospectId === prospectId)!.id;

    // Approve message
    const approved = await updateOutreachMessageState(project!.id, msgId, "approved");
    const campaign = approved.campaigns.find((c) => c.id === campaignId);

    expect(campaign?.readyProspectIds).toContain(prospectId);
    expect(campaign?.needsReviewProspectIds).not.toContain(prospectId);
    expect(campaign?.rejectedProspectIds).not.toContain(prospectId);
  });

  it("4. approved -> rejected removes prospect from ready and adds to rejectedProspectIds", async () => {
    const project = await getProject("proj-b2b");
    expect(project).not.toBeNull();

    const prospectId = project!.prospects[0].id;
    const campaignId = project!.campaigns[0].id;

    const withApproved = await saveOutreachMessage(project!.id, {
      prospectId,
      campaignId,
      subject: "Lien waiver question",
      body: "Draft body text",
      reviewState: "approved",
    });

    const msgId = withApproved.outreachMessages.find((m) => m.prospectId === prospectId)!.id;
    const readyCamp = withApproved.campaigns.find((c) => c.id === campaignId);
    expect(readyCamp?.readyProspectIds).toContain(prospectId);

    // Reject message
    const rejected = await updateOutreachMessageState(project!.id, msgId, "rejected");
    const updatedCamp = rejected.campaigns.find((c) => c.id === campaignId);

    expect(updatedCamp?.readyProspectIds).not.toContain(prospectId);
    expect(updatedCamp?.rejectedProspectIds).toContain(prospectId);
  });

  it("5. campaign cannot be approved with zero approved messages", async () => {
    const project = await getProject("proj-b2b");
    expect(project).not.toBeNull();

    const campaignId = project!.campaigns[0].id;

    // Free tier cannot approve campaign
    await expect(approveCampaign(project!.id, campaignId)).rejects.toThrow(
      "Sending outreach emails requires a Pro plan or higher."
    );

    // Upgrade to Pro
    await updateSubscription("pro");

    // Set all messages to rejected or draft
    for (const msg of project!.outreachMessages) {
      await updateOutreachMessageState(project!.id, msg.id, "rejected");
    }

    await expect(approveCampaign(project!.id, campaignId)).rejects.toThrow(
      /Cannot approve outreach campaign without at least one approved outreach message/i
    );
  });

  it("6. campaign can be approved when at least one approved message exists", async () => {
    const project = await getProject("proj-b2b");
    expect(project).not.toBeNull();

    // Upgrade to Pro
    await updateSubscription("pro");

    const campaignId = project!.campaigns[0].id;
    // In seeded proj-b2b, msg-b2b-1 is approved for pros-b2b-1
    const approved = await approveCampaign(project!.id, campaignId);
    const campaign = approved.campaigns.find((c) => c.id === campaignId);

    expect(campaign?.status).toBe("approved");
    const contacted = approved.prospects.find((p) => p.id === "pros-b2b-1");
    expect(contacted?.state).toBe("contacted");
  });
});

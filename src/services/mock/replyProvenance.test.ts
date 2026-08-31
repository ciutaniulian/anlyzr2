import { beforeEach, describe, expect, it } from "vitest";
import { getProject, recordCampaignReplies, resetMockState } from "./projectService";

describe("Outreach Reply -> Prospect Provenance", () => {
  beforeEach(() => {
    resetMockState();
  });

  it("updates ONLY the linked prospect (Prospect A) while leaving unrelated prospects (B and C) untouched", async () => {
    const initial = await getProject("proj-b2b");
    expect(initial).not.toBeNull();

    const campaignId = initial!.campaigns[0].id;
    const p1 = initial!.prospects[0]; // pros-b2b-1
    const p2 = initial!.prospects[1]; // pros-b2b-2
    const p3 = initial!.prospects[2]; // pros-b2b-3

    const p2InitialState = p2.state;
    const p3InitialState = p3.state;

    // Send reply linked specifically to Prospect 1 (interview_accepted)
    const updated = await recordCampaignReplies("proj-b2b", campaignId, [
      {
        prospectId: p1.id,
        label: "interview_accepted",
        quote: "We can do a 15-minute discovery call next Tuesday at 2 PM.",
      },
    ]);

    const updatedP1 = updated.prospects.find((p) => p.id === p1.id);
    const updatedP2 = updated.prospects.find((p) => p.id === p2.id);
    const updatedP3 = updated.prospects.find((p) => p.id === p3.id);

    // Only P1 moved to interview
    expect(updatedP1?.state).toBe("interview");

    // P2 and P3 remained completely unmodified
    expect(updatedP2?.state).toBe(p2InitialState);
    expect(updatedP3?.state).toBe(p3InitialState);

    // Provenance preserved in evidence / sources
    const generatedSource = updated.sources[0];
    expect(generatedSource.publisher).toContain(p1.company);
    expect(generatedSource.note).toContain(p1.company);
  });

  it("negative reply updates only the targeted prospect and does not affect others", async () => {
    const initial = await getProject("proj-b2b");
    const campaignId = initial!.campaigns[0].id;

    const p1 = initial!.prospects[0];
    const p2 = initial!.prospects[1];

    const p1InitialState = p1.state;

    const updated = await recordCampaignReplies("proj-b2b", campaignId, [
      {
        prospectId: p2.id,
        label: "negative",
        quote: "Not interested at all, please remove our company.",
      },
    ]);

    const updatedP1 = updated.prospects.find((p) => p.id === p1.id);
    const updatedP2 = updated.prospects.find((p) => p.id === p2.id);

    expect(updatedP2?.state).toBe("not_interested");
    expect(updatedP1?.state).toBe(p1InitialState);
  });

  it("does not mutate arbitrary prospects when prospectId is omitted", async () => {
    const initial = await getProject("proj-b2b");
    const campaignId = initial!.campaigns[0].id;

    const initialStates = initial!.prospects.map((p) => ({ id: p.id, state: p.state }));

    // Unlinked reply
    const updated = await recordCampaignReplies("proj-b2b", campaignId, [
      {
        label: "positive",
        quote: "Great tool concept from industry newsletter mention.",
      },
    ]);

    // No prospects changed state
    for (const item of initialStates) {
      const p = updated.prospects.find((x) => x.id === item.id);
      expect(p?.state).toBe(item.state);
    }

    // But evidence and reply insights are still properly recorded
    expect(updated.evidence.length).toBeGreaterThan(initial!.evidence.length);
    expect(updated.replyInsights.some((r) => r.label === "positive")).toBe(true);
  });
});

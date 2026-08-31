import { beforeEach, describe, expect, it } from "vitest";
import {
  createExperiment,
  getProject,
  recordExperimentResult,
  resetMockState,
  updateExperiment,
  updateExperimentStatus,
} from "./projectService";

describe("Experiment Mutation Contracts & State Machine", () => {
  beforeEach(() => {
    resetMockState();
  });

  it("generic update updates only mutable hypothesis/method/audience/metrics and cannot touch protected fields", async () => {
    const project = await getProject("proj-b2b");
    const withExp = await createExperiment(project!.id, {
      type: "interview",
      hypothesis: "Initial hypothesis statement",
      method: "10 interviews",
      audience: "Controllers",
      expectedOutcome: "5 yes",
      targetMetricLabel: "Conversion",
      targetMetricValue: "50%",
      status: "running",
    });

    const expId = withExp.experiments[0].id;
    const initialExp = withExp.experiments[0];

    const updated = await updateExperiment(project!.id, expId, {
      hypothesis: "Refined hypothesis statement",
      method: "15 video interviews",
      audience: "Chief Financial Officers",
      expectedOutcome: "8 yes",
      targetMetricLabel: "Qualified response rate",
      targetMetricValue: "60%",
    });

    const exp = updated.experiments.find((e) => e.id === expId);
    expect(exp?.hypothesis).toBe("Refined hypothesis statement");
    expect(exp?.method).toBe("15 video interviews");
    expect(exp?.audience).toBe("Chief Financial Officers");
    expect(exp?.expectedOutcome).toBe("8 yes");
    expect(exp?.metrics[0].label).toBe("Qualified response rate");
    expect(exp?.metrics[0].target).toBe("60%");
    expect(exp?.status).toBe("running"); // Status unchanged
    expect(exp?.evidenceGenerated).toEqual(initialExp.evidenceGenerated); // Evidence unchanged
  });

  it("enforces state machine and rejects illegal status transitions", async () => {
    const project = await getProject("proj-b2b");
    const withExp = await createExperiment(project!.id, {
      type: "survey",
      hypothesis: "Survey hypothesis",
      method: "Google form",
      audience: "Accountants",
      expectedOutcome: "20 answers",
      status: "draft",
    });

    const expId = withExp.experiments[0].id;

    // Illegal: draft -> complete directly without running
    await expect(updateExperimentStatus(project!.id, expId, "complete")).rejects.toThrow(
      /Invalid experiment status transition from "draft" to "complete"/i
    );

    // Valid: draft -> running
    const running = await updateExperimentStatus(project!.id, expId, "running");
    expect(running.experiments.find((e) => e.id === expId)?.status).toBe("running");

    // Valid: running -> paused
    const paused = await updateExperimentStatus(project!.id, expId, "paused");
    expect(paused.experiments.find((e) => e.id === expId)?.status).toBe("paused");

    // Illegal: paused -> complete directly
    await expect(updateExperimentStatus(project!.id, expId, "complete")).rejects.toThrow(
      /Invalid experiment status transition from "paused" to "complete"/i
    );
  });

  it("enforces experiment lifecycle in recordExperimentResult and locks completed provenance", async () => {
    const project = await getProject("proj-b2b");
    const withExp = await createExperiment(project!.id, {
      type: "interview",
      hypothesis: "Test hypothesis",
      method: "Call",
      audience: "Buyers",
      expectedOutcome: "5 signups",
      status: "draft",
    });

    const expId = withExp.experiments[0].id;

    // Illegal: recording result on draft experiment directly to complete
    await expect(
      recordExperimentResult(project!.id, expId, {
        status: "complete",
        actualOutcome: "Outcome",
        interpretation: "Interpretation",
      })
    ).rejects.toThrow(/Invalid experiment status transition from "draft" to "complete"/i);

    // Advance to running
    await updateExperimentStatus(project!.id, expId, "running");

    // Valid result record: running -> complete
    const completed = await recordExperimentResult(project!.id, expId, {
      status: "complete",
      actualOutcome: "4 completed discovery sessions with VP Finance.",
      interpretation: "Problem validated with high urgency.",
    });

    const compExp = completed.experiments.find((e) => e.id === expId);
    expect(compExp?.status).toBe("complete");
    expect(compExp?.actualOutcome).toBe("4 completed discovery sessions with VP Finance.");
    expect(compExp?.evidenceGenerated.length).toBeGreaterThan(0);

    // Attempting to record result again on already completed experiment is rejected
    await expect(
      recordExperimentResult(project!.id, expId, {
        status: "complete",
        actualOutcome: "Overwritten outcome",
        interpretation: "Overwritten interpretation",
      })
    ).rejects.toThrow(/Cannot record result on an already completed experiment/i);

    // Generic update on completed experiment preserves completed outcome & interpretation
    const afterUpdate = await updateExperiment(project!.id, expId, {
      hypothesis: "Refined post-completion hypothesis note",
    });
    const finalExp = afterUpdate.experiments.find((e) => e.id === expId);
    expect(finalExp?.actualOutcome).toBe("4 completed discovery sessions with VP Finance.");
    expect(finalExp?.interpretation).toBe("Problem validated with high urgency.");
    expect(finalExp?.hypothesis).toBe("Refined post-completion hypothesis note");
  });
});

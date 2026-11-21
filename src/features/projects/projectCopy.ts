import type { BusinessProject, DecisionState, ProjectStage } from "../../domain/project";
import type { SubscriptionTier } from "../../domain/subscription";

export function decisionLabel(decision: DecisionState) {
  if (decision === "test_demand") return "TEST MORE";
  return decision.replaceAll("_", " ").toUpperCase();
}

export function stageLabel(stage: ProjectStage | string) {
  return stage.replaceAll("_", " ");
}

export function computePreservationMetrics(project: {
  evidence?: Array<{ status?: string }>;
  hypotheses?: Array<{ status?: string }>;
  experiments?: Array<unknown>;
}) {
  const contradictedEvidenceCount = (project.evidence ?? []).filter(
    (e) => e.status === "contradictory" || e.status === "failed"
  ).length;
  const invalidatedAssumptionsCount = project.hypotheses
    ? project.hypotheses.filter((h) => h.status === "contradicted" || h.status === "invalidated").length || Math.max(1, contradictedEvidenceCount)
    : Math.max(1, contradictedEvidenceCount);
  const sprintsPreserved = Math.max(
    1,
    Math.round((project.experiments?.length || 1) * 1.5 + invalidatedAssumptionsCount * 0.5)
  );
  return { contradictedEvidenceCount, invalidatedAssumptionsCount, sprintsPreserved };
}

export function nextAction(project: BusinessProject) {
  if (project.decision === "build") return "Build a narrow version backed by the strongest evidence.";
  if (project.decision === "pivot") return "Compare branches and test a sharper positioning before building more.";
  if (project.decision === "test_demand") return "Run the recommended validation test and inspect replies as evidence.";
  if (project.evidence.length === 0) return "Collect direct customer evidence before trusting the idea.";
  return "Resolve the biggest remaining unknown.";
}

export function tierCopy(tier: SubscriptionTier) {
  if (tier === "free") return "Basic research and limited synthetic scenarios.";
  if (tier === "builder") return "Landing pages, experiments, exports, and deeper research.";
  if (tier === "pro") return "Demand validation, prospects, outreach, and reply analysis.";
  return "Shared Team workspace, Pro workflows, and 2,500 daily credits.";
}

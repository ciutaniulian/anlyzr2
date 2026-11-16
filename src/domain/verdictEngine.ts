import type { BusinessProject, DecisionProvenance, DecisionState, ProjectStage } from "./project";
import { DESK_RESEARCH_CERTAINTY_CAP, isRealObservedEvidence } from "./certainty";

export interface DecisionEvaluation {
  confidence: number;
  health: "unknown" | "weak" | "promising" | "strong";
  decision: DecisionState;
  stage: ProjectStage;
  provenance: DecisionProvenance;
}

export function evaluateProjectVerdict(project: BusinessProject): DecisionEvaluation {
  const totalEvidence = project.evidence.length;
  const verifiedEvidence = project.evidence.filter((e) => e.status === "verified" && (e.kind === "observed_behavior" || e.kind === "committed_value"));
  const contradictoryEvidence = project.evidence.filter((e) => e.status === "contradictory");

  // Check hypotheses status if present
  const hypotheses = project.hypotheses ?? [];
  const supportedHypotheses = hypotheses.filter((h) => h.status === "supported");
  const contradictedHypotheses = hypotheses.filter((h) => h.status === "contradicted" || h.status === "invalidated");
  const wtpHypothesis = hypotheses.find((h) => h.category === "willingness_to_pay");

  // Calculate Base Confidence
  let baseConfidence = 20; // default starting confidence for raw idea
  if (supportedHypotheses.length > 0) {
    baseConfidence += supportedHypotheses.length * 5;
  }
  if (totalEvidence > 0) {
    baseConfidence += verifiedEvidence.length * 15;
    baseConfidence += (totalEvidence - verifiedEvidence.length - contradictoryEvidence.length) * 10;
    baseConfidence -= contradictoryEvidence.length * 18;
  }

  // Stage baseline
  if (project.stage === "research" || project.stage === "validation" || project.stage === "demand_testing") {
    baseConfidence = Math.max(baseConfidence, 46);
  }

  // Adjust for completed experiments
  const completedExperiments = project.experiments.filter((e) => e.status === "complete" && e.hypothesisId === project.currentHypothesis.id && e.resultOutcome);
  baseConfidence += completedExperiments.filter((e) => e.resultOutcome === "success").length * 12;

  // Adjust for reply insights (B2B signal)
  const positiveReplies = project.replyInsights.filter((r) => r.label === "positive" || r.label === "interview_accepted" || r.label === "pilot_interest");
  const negativeReplies = project.replyInsights.filter((r) => r.label === "negative" || r.label === "price_concern");
  const totalPositiveCount = positiveReplies.reduce((sum, r) => sum + r.count, 0);
  const totalNegativeCount = negativeReplies.reduce((sum, r) => sum + r.count, 0);

  baseConfidence += totalPositiveCount * 8;
  baseConfidence -= totalNegativeCount * 10;

  // Enforce Desk Research cap: only Real Observed behavioral evidence can push certainty above 70%
  const hasRealObserved =
    project.evidence.some((e) =>
      isRealObservedEvidence(e, project.sources.find((s) => s.id === e.sourceId))
    ) ||
    completedExperiments.some(
      (e) =>
        e.resultOutcome === "success" &&
        (e.resultEvidenceKind === "observed_behavior" || e.resultEvidenceKind === "committed_value")
    );

  // Clamp confidence between 5% and 95% (capped at 70% without Real Observed evidence)
  const confidenceCap = hasRealObserved ? 95 : DESK_RESEARCH_CERTAINTY_CAP;
  const confidence = Math.min(confidenceCap, Math.max(5, Math.round(baseConfidence)));

  // Determine Health
  let health: "unknown" | "weak" | "promising" | "strong" = "unknown";
  if (totalEvidence === 0 && completedExperiments.length === 0) {
    health = "unknown";
  } else if (contradictoryEvidence.length > verifiedEvidence.length || confidence < 35) {
    health = "weak";
  } else if (confidence >= 70 && verifiedEvidence.length >= 3) {
    health = "strong";
  } else {
    health = "promising";
  }

  // Determine Decision State
  let decision: DecisionState = "test_demand";
  let verdictReason = "";

  const measuredResult = completedExperiments[0];
  const qualifyingBuild = measuredResult?.resultOutcome === "success" &&
    (measuredResult.resultEvidenceKind === "observed_behavior" || measuredResult.resultEvidenceKind === "committed_value") &&
    measuredResult.evidenceGenerated.some((id) => project.evidence.some((e) => e.id === id && Boolean(project.sources.find((s) => s.id === e.sourceId)?.url)));

  if (measuredResult?.resultOutcome === "failure" || contradictedHypotheses.length > 0 || (contradictoryEvidence.length >= 2 && confidence < 40)) {
    decision = "pivot";
    verdictReason = `Direct evidence or user replies contradicted core assumptions (${contradictedHypotheses.map((h) => h.category).join(", ") || "demand/pricing"}). A pivot is required.`;
  } else if (qualifyingBuild) {
    decision = "build";
    verdictReason = `The linked experiment passed its predeclared threshold with sourced observed behavior or committed value. ${measuredResult.decisionReason || "Review the result source before building."}`;
  } else if (totalEvidence === 0 && completedExperiments.length === 0) {
    decision = "research_more";
    verdictReason = "Insufficient direct evidence recorded. Conduct research and run initial demand experiments.";
  } else if (confidence < 30 && totalEvidence >= 3) {
    decision = "stop";
    verdictReason = "Persistent weak signals and high contradiction density indicate unviable market fit.";
  } else {
    decision = "test_demand";
    verdictReason = `Promising early signals (${confidence}% confidence), but willingness-to-pay and market demand need further empirical testing.`;
  }

  // Determine Decision Provenance Details
  const strongestSupportObj = verifiedEvidence.find((e) => e.strength === "strong") ?? verifiedEvidence[0];
  const strongestSupport = strongestSupportObj ? strongestSupportObj.summary : "No direct verified support logged yet.";

  const strongestContradictionObj = contradictoryEvidence[0];
  const strongestContradiction = strongestContradictionObj
    ? strongestContradictionObj.summary
    : contradictedHypotheses.length > 0
    ? `Hypothesis ${contradictedHypotheses[0].statement} marked contradicted.`
    : "No direct contradiction logged.";

  const biggestUnknown =
    project.market.unresolvedQuestions[0] ??
    wtpHypothesis?.unresolvedQuestion ??
    (project.evidenceStrength[0]?.unresolvedQuestion || "Unverified willingness-to-pay signal.");

  let nextRecommendedAction = "";
  if (decision === "build") {
    nextRecommendedAction = "Build a narrow MVP version focused on the validated value proposition.";
  } else if (decision === "pivot") {
    nextRecommendedAction = "Create a validation branch with a sharper customer ICP or positioning statement.";
  } else if (decision === "stop") {
    nextRecommendedAction = "Archive project or pivot completely to an alternative high-urgency pain point.";
  } else if (decision === "research_more") {
    nextRecommendedAction = "Run mock research and refine customer problem hypotheses.";
  } else {
    nextRecommendedAction = "Execute the active validation experiment and record reply or conversion evidence.";
  }

  // Advance stage if appropriate
  let stage = project.stage;
  if (decision === "build" && (stage === "idea" || stage === "research" || stage === "validation")) {
    stage = "building";
  } else if (decision === "test_demand" && stage === "idea") {
    stage = "validation";
  }

  return {
    confidence,
    health,
    decision,
    stage,
    provenance: {
      verdictReason,
      strongestSupport,
      strongestContradiction,
      biggestUnknown,
      nextRecommendedAction,
    },
  };
}

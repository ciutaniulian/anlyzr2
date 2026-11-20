import {
  EVIDENCE_DIMENSION_LABELS,
  type DataProvenanceTier,
  type Evidence,
  type EvidenceDimension,
  type EvidenceScore,
  type Source,
} from "../evidence";
import type { BusinessProject } from "../project";

export const DESK_RESEARCH_CERTAINTY_CAP = 70;
export const DEFAULT_DIMENSION_BASE_SCORE = 45;

const DESK_RESEARCH_STATUSES = new Set(["synthetic", "inferred", "discovered", "retrieved"]);
const DESK_RESEARCH_SOURCE_TYPES = new Set(["market_report", "website", "web_article", "dataset"]);
const REAL_OBSERVED_SOURCE_TYPES = new Set(["interview", "outreach_reply", "analytics_event", "user_observation"]);

/**
 * Classifies an evidence item into "real_observed" (first-party behavioral signals,
 * verified payments, recorded interviews, inbound replies) vs "desk_research"
 * (market reports, web scrapes, synthetic AI personas, assumptions).
 */
export function resolveEvidenceProvenance(
  evidence: Pick<Evidence, "status" | "kind" | "provenance">,
  source?: Pick<Source, "type" | "status" | "kind"> | null
): DataProvenanceTier {
  if (evidence.provenance === "real_observed" || evidence.provenance === "desk_research") {
    return evidence.provenance;
  }
  if (DESK_RESEARCH_STATUSES.has(evidence.status)) {
    return "desk_research";
  }
  if (evidence.kind === "assumption" || evidence.kind === "external_research") {
    return "desk_research";
  }
  if (evidence.kind === "observed_behavior" || evidence.kind === "committed_value") {
    return "real_observed";
  }
  if (source && DESK_RESEARCH_SOURCE_TYPES.has(source.type)) {
    return "desk_research";
  }
  if (
    source &&
    REAL_OBSERVED_SOURCE_TYPES.has(source.type) &&
    (evidence.status === "verified" || evidence.status === "user_supplied")
  ) {
    return "real_observed";
  }
  if (evidence.status === "verified") {
    return "real_observed";
  }
  return "desk_research";
}

/**
 * Returns true when the evidence represents non-contradictory, active real-world
 * observed behavioral proof capable of unlocking certainty above 70%.
 */
export function isRealObservedEvidence(
  evidence: Pick<Evidence, "status" | "kind" | "provenance">,
  source?: Pick<Source, "type" | "status" | "kind"> | null
): boolean {
  if (evidence.status === "contradictory" || evidence.status === "failed" || evidence.status === "stale") {
    return false;
  }
  return resolveEvidenceProvenance(evidence, source) === "real_observed";
}

/**
 * Computes certainty (0-95) for a single dimension.
 * Enforces Anlyzr's integrity rule: scores cannot exceed 70% based solely on Desk Research;
 * only Real Observed behavioral evidence can push scores above 70%.
 */
export function calculateDimensionCertainty(
  dimension: EvidenceDimension,
  evidenceList: Evidence[],
  sources: Source[] = [],
  baseScore: number = DEFAULT_DIMENSION_BASE_SCORE
): number {
  const dimEvidence = evidenceList.filter((e) => e.dimension === dimension);
  if (dimEvidence.length === 0) {
    return Math.min(DESK_RESEARCH_CERTAINTY_CAP, Math.max(0, Math.round(baseScore)));
  }

  let score = baseScore;
  let hasRealObserved = false;

  for (const ev of dimEvidence) {
    const src = sources.find((s) => s.id === ev.sourceId);
    const isContradiction = ev.status === "contradictory" || ev.status === "failed";
    if (isContradiction) {
      score -= 15;
      continue;
    }

    const tier = resolveEvidenceProvenance(ev, src);
    if (tier === "real_observed") {
      hasRealObserved = true;
      score += ev.strength === "strong" ? 18 : ev.strength === "medium" ? 14 : 10;
    } else {
      score += ev.strength === "strong" ? 12 : ev.strength === "medium" ? 9 : 6;
    }
  }

  const maxAllowed = hasRealObserved ? 95 : DESK_RESEARCH_CERTAINTY_CAP;
  return Math.min(maxAllowed, Math.max(5, Math.round(score)));
}

function formatDimensionLabel(dim?: string | null): string {
  if (!dim) return "this dimension";
  const mapped = EVIDENCE_DIMENSION_LABELS[dim as EvidenceDimension];
  if (mapped) return mapped.toLowerCase();
  return String(dim).replace(/_/g, " ").toLowerCase();
}

/**
 * Recomputes dimension certainty scores across a project while preserving existing
 * unresolved questions and enforcing the 70% Desk Research cap.
 */
export function computeProjectDimensionScores(
  project: Pick<BusinessProject, "evidence" | "sources" | "evidenceStrength">
): EvidenceScore[] {
  const existingByDim = new Map<EvidenceDimension, EvidenceScore>();
  for (const item of project.evidenceStrength ?? []) {
    if (item?.dimension) {
      existingByDim.set(item.dimension, item);
    }
  }

  const dimensions = new Set<EvidenceDimension>(existingByDim.keys());
  for (const ev of project.evidence ?? []) {
    if (ev?.dimension) {
      dimensions.add(ev.dimension);
    }
  }

  const results: EvidenceScore[] = [];
  for (const dim of dimensions) {
    const existing = existingByDim.get(dim);
    const dimEvidence = (project.evidence ?? []).filter((e) => e.dimension === dim);
    const score =
      dimEvidence.length > 0
        ? calculateDimensionCertainty(dim, project.evidence ?? [], project.sources ?? [], DEFAULT_DIMENSION_BASE_SCORE)
        : Math.min(DESK_RESEARCH_CERTAINTY_CAP, Math.max(0, Math.round(existing?.score ?? 0)));

    results.push({
      dimension: dim,
      score,
      evidenceIds: dimEvidence.length > 0 ? dimEvidence.map((e) => e.id) : existing?.evidenceIds ?? [],
      unresolvedQuestion:
        existing?.unresolvedQuestion ||
        `Validate ${formatDimensionLabel(dim)} with real observed customer behavior.`,
    });
  }

  return results;
}

export type EightBaselineDimensionKey = EvidenceDimension | "execution";

export interface EightDimensionBaselineItem {
  key: EightBaselineDimensionKey;
  label: string;
  score: number;
  provenance: DataProvenanceTier;
  evidenceCount: number;
  rationale: string;
}

const EIGHT_DIMENSION_DEFS: Array<{
  key: EightBaselineDimensionKey;
  label: string;
  defaultBaseScore: number;
}> = [
  { key: "market", label: "Market Size & Growth", defaultBaseScore: 46 },
  { key: "customer_problem", label: "Customer Problem Urgency", defaultBaseScore: 48 },
  { key: "demand", label: "Market Demand Signal", defaultBaseScore: 38 },
  { key: "willingness_to_pay", label: "Willingness to Pay", defaultBaseScore: 34 },
  { key: "differentiation", label: "Competitive Differentiation", defaultBaseScore: 44 },
  { key: "acquisition", label: "Customer Acquisition", defaultBaseScore: 36 },
  { key: "economics", label: "Unit Economics", defaultBaseScore: 38 },
  { key: "execution", label: "Execution & Solution Readiness", defaultBaseScore: 42 },
];

/**
 * Generates the initial 8-dimension certainty baseline profile for Strategic Diagnosis,
 * enforcing the 70% cap whenever a dimension rests solely on Desk Research.
 */
export function buildEightDimensionCertaintyBaseline(
  project: BusinessProject
): EightDimensionBaselineItem[] {
  const evidence = project.evidence ?? [];
  const sources = project.sources ?? [];
  const existingScores = computeProjectDimensionScores(project);
  const existingByDim = new Map<EvidenceDimension, EvidenceScore>(
    existingScores.map((item) => [item.dimension, item])
  );

  return EIGHT_DIMENSION_DEFS.map(({ key, label, defaultBaseScore }) => {
    if (key === "execution") {
      const hasCompletedRealExp = (project.experiments ?? []).some(
        (exp) =>
          exp.status === "complete" &&
          exp.resultOutcome === "success" &&
          (exp.resultEvidenceKind === "observed_behavior" || exp.resultEvidenceKind === "committed_value")
      );
      const hasLandingOrCampaign =
        (project.landingPages?.length ?? 0) > 0 || (project.campaigns?.length ?? 0) > 0;
      const rawScore = hasCompletedRealExp ? 76 : hasLandingOrCampaign ? 48 : defaultBaseScore;
      const provenance: DataProvenanceTier = hasCompletedRealExp ? "real_observed" : "desk_research";
      const capped = provenance === "real_observed" ? Math.min(95, rawScore) : Math.min(DESK_RESEARCH_CERTAINTY_CAP, rawScore);
      return {
        key,
        label,
        score: capped,
        provenance,
        evidenceCount: project.experiments?.length ?? 0,
        rationale:
          project.validationRoute?.strategy ||
          "Validate solution scope after buyer commitment is confirmed.",
      };
    }

    const dimEvidence = evidence.filter((item) => item.dimension === key);
    const hasReal = dimEvidence.some((item) =>
      isRealObservedEvidence(item, sources.find((src) => src.id === item.sourceId))
    );
    const provenance: DataProvenanceTier = hasReal ? "real_observed" : "desk_research";
    const existing = existingByDim.get(key);

    let baselineHint = defaultBaseScore;
    if (key === "market" && (project.market?.signals?.length ?? 0) > 0) baselineHint = 52;
    else if (key === "customer_problem" && (project.customer?.pains?.length ?? 0) > 0) baselineHint = 50;
    else if (key === "differentiation" && (project.competitors?.length ?? 0) > 0) baselineHint = 48;
    else if (key === "demand" && (project.replyInsights?.length ?? 0) > 0) baselineHint = 50;
    else if (key === "economics" && (project.economics?.pricingHypotheses?.length ?? 0) > 0) baselineHint = 42;

    const score =
      dimEvidence.length > 0
        ? calculateDimensionCertainty(key, evidence, sources, DEFAULT_DIMENSION_BASE_SCORE)
        : Math.min(
            DESK_RESEARCH_CERTAINTY_CAP,
            Math.max(baselineHint, existing?.score && existing.score > 0 ? existing.score : baselineHint)
          );

    return {
      key,
      label,
      score,
      provenance,
      evidenceCount: dimEvidence.length,
      rationale:
        existing?.unresolvedQuestion ||
        `Validate ${formatDimensionLabel(key)} with real observed customer behavior.`,
    };
  });
}

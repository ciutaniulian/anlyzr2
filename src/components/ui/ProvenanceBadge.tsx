import type { ReactNode } from "react";
import { BookOpen, ShieldCheck } from "lucide-react";
import { resolveEvidenceProvenance } from "../../domain/certainty";
import type { DataProvenanceTier, Evidence, Source } from "../../domain/evidence";

type ProvenanceState =
  | "synthetic"
  | "mock"
  | "verified"
  | "retrieved"
  | "inferred"
  | "user_supplied"
  | "unverified"
  | "stale"
  | "contradictory"
  | "real_observed"
  | "desk_research"
  | "unknown";

const provenanceLabels: Record<ProvenanceState, string> = {
  synthetic: "Synthetic",
  mock: "Synthetic",
  verified: "Verified",
  retrieved: "Externally retrieved",
  inferred: "Public inference",
  user_supplied: "User supplied",
  unverified: "Unverified",
  stale: "Stale",
  contradictory: "Contradictory",
  real_observed: "Real Observed",
  desk_research: "Desk Research",
  unknown: "Unknown",
};

const provenanceTones: Record<ProvenanceState, string> = {
  synthetic: "unknown",
  mock: "unknown",
  verified: "strong",
  retrieved: "promising",
  inferred: "unknown",
  user_supplied: "promising",
  unverified: "unknown",
  stale: "weak",
  contradictory: "weak",
  real_observed: "real-observed",
  desk_research: "desk-research",
  unknown: "unknown",
};

export function ProvenanceBadge({
  state,
  children,
}: {
  state?: string | null;
  children?: ReactNode;
}) {
  const normalized = normalizeState(state);
  return (
    <span className={`provenance-badge provenance-${provenanceTones[normalized]}`}>
      {children ?? provenanceLabels[normalized]}
    </span>
  );
}

/**
 * Distinct provenance badge distinguishing "Real Observed" behavioral proof
 * (emerald green) from "Desk Research" / synthetic assumptions (soft blue/slate).
 */
export function DataProvenanceBadge({
  tier,
  evidence,
  source,
}: {
  tier?: DataProvenanceTier;
  evidence?: Pick<Evidence, "status" | "kind" | "provenance"> | null;
  source?: Pick<Source, "type" | "status" | "kind"> | null;
}) {
  const resolvedTier: DataProvenanceTier =
    tier ??
    (evidence
      ? resolveEvidenceProvenance(evidence, source)
      : source
      ? resolveEvidenceProvenance({ status: source.status, kind: source.kind }, source)
      : "desk_research");

  const isReal = resolvedTier === "real_observed";

  return (
    <span
      className={`provenance-badge ${isReal ? "provenance-real-observed" : "provenance-desk-research"}`}
      title={
        isReal
          ? "Real Observed: behavioral customer proof capable of pushing certainty above 70%"
          : "Desk Research: market reports, scrapes, or synthetic assumptions (capped at 70%)"
      }
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "4px",
        padding: "2px 8px",
        borderRadius: "999px",
        fontSize: "11px",
        fontWeight: 650,
        whiteSpace: "nowrap",
        transition: "all 0.2s ease",
        background: isReal ? "rgba(16, 185, 129, 0.12)" : "rgba(71, 85, 105, 0.1)",
        color: isReal ? "#059669" : "#475569",
        border: isReal ? "1px solid rgba(16, 185, 129, 0.35)" : "1px solid rgba(100, 116, 139, 0.28)",
      }}
    >
      {isReal ? <ShieldCheck size={12} aria-hidden="true" /> : <BookOpen size={12} aria-hidden="true" />}
      <span>{isReal ? "Real Observed" : "Desk Research"}</span>
    </span>
  );
}

function normalizeState(state?: string | null): ProvenanceState {
  if (!state) return "unknown";
  if (state in provenanceLabels) return state as ProvenanceState;
  return "unknown";
}

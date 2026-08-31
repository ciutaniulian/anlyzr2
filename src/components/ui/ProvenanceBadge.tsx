import type { ReactNode } from "react";

type ProvenanceState =
  | "synthetic"
  | "mock"
  | "verified"
  | "retrieved"
  | "user_supplied"
  | "unverified"
  | "stale"
  | "contradictory"
  | "unknown";

const provenanceLabels: Record<ProvenanceState, string> = {
  synthetic: "Synthetic",
  mock: "Synthetic",
  verified: "Verified",
  retrieved: "Verified",
  user_supplied: "User supplied",
  unverified: "Unverified",
  stale: "Stale",
  contradictory: "Contradictory",
  unknown: "Unknown",
};

const provenanceTones: Record<ProvenanceState, string> = {
  synthetic: "unknown",
  mock: "unknown",
  verified: "strong",
  retrieved: "strong",
  user_supplied: "promising",
  unverified: "unknown",
  stale: "weak",
  contradictory: "weak",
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

function normalizeState(state?: string | null): ProvenanceState {
  if (!state) return "unknown";
  if (state in provenanceLabels) return state as ProvenanceState;
  return "unknown";
}

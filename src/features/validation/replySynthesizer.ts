import type { DataProvenanceTier, EvidenceDimension, EvidenceKind } from "../../domain/evidence";
import type { ReplyPayload } from "../../services/contracts";

export interface SynthesizedReplySignal {
  rawText: string;
  label: ReplyPayload["label"];
  sentimentScore: number;
  sentimentPolarity: "positive" | "neutral" | "negative";
  objectionTags: string[];
  dimension: EvidenceDimension;
  provenance: DataProvenanceTier;
  strength: "weak" | "medium" | "strong";
  evidenceKind: EvidenceKind;
}

export const REPLY_SYNTHESIS_PRESETS: Array<{ label: string; text: string }> = [
  { label: "Interested in beta", text: "Interested in beta — can we get early access for our finance team?" },
  { label: "Send pricing", text: "Send pricing details for a 50-seat rollout." },
  { label: "Not relevant", text: "Not relevant for our workflow right now, please remove us." },
];

/**
 * Parses an inbound or simulated outreach reply into structured signal metadata:
 * classification label, 0-100 sentiment score, objection tags, evidence dimension,
 * and provenance tier.
 */
export function parseInboundReply(
  rawText: string,
  options?: {
    prospectId?: string;
    simulated?: boolean;
    overrideLabel?: ReplyPayload["label"];
  }
): SynthesizedReplySignal {
  const normalized = rawText.trim().toLowerCase();
  const provenance: DataProvenanceTier = options?.simulated ? "desk_research" : "real_observed";

  let label: ReplyPayload["label"] = options?.overrideLabel ?? "positive";
  if (!options?.overrideLabel) {
    if (/\b(not relevant|unsubscribe|remove me|remove us|stop emailing|not interested|no thanks|pass on this|do not contact|irrelevant)\b/.test(normalized)) {
      label = "negative";
    } else if (/\b(wrong person|not my role|reach out to|talk to my colleague|no longer at|different department)\b/.test(normalized)) {
      label = "wrong_person";
    } else if (/\b(beta|pilot|trial|test it|poc|sandbox|try it out|sign us up|early access)\b/.test(normalized)) {
      label = "pilot_interest";
    } else if (/\b(send pricing|pricing|price|expensive|budget|cost|too high|afford|quote)\b/.test(normalized)) {
      label = "price_concern";
    } else if (/\b(not now|next quarter|next year|later|timing|bandwidth|busy right now|revisit)\b/.test(normalized)) {
      label = "timing_concern";
    } else if (/\b(tuesday|wednesday|thursday|monday|friday|call|chat|meet|zoom|15 min|15-min|schedule|calendar|let's talk)\b/.test(normalized)) {
      label = "interview_accepted";
    } else if (/\b(objection|concern|already use|competitor|missing)\b/.test(normalized)) {
      label = "objection";
    } else {
      label = "positive";
    }
  }

  const objectionTags = extractObjectionTags(normalized, label);
  let sentimentScore = 72;
  let sentimentPolarity: "positive" | "neutral" | "negative" = "positive";
  let dimension: EvidenceDimension = "demand";
  let strength: "weak" | "medium" | "strong" = "medium";
  let evidenceKind: EvidenceKind = "customer_statement";

  if (label === "pilot_interest") {
    sentimentScore = 88;
    sentimentPolarity = "positive";
    dimension = "demand";
    strength = "strong";
    evidenceKind = options?.simulated ? "customer_statement" : "observed_behavior";
  } else if (label === "interview_accepted") {
    sentimentScore = 85;
    sentimentPolarity = "positive";
    dimension = "demand";
    strength = "strong";
    evidenceKind = options?.simulated ? "customer_statement" : "observed_behavior";
  } else if (label === "positive") {
    sentimentScore = 76;
    sentimentPolarity = "positive";
    dimension = "demand";
    strength = "medium";
    evidenceKind = "customer_statement";
  } else if (label === "price_concern") {
    const isHardPushback = /\b(too high|too expensive|no budget|cannot afford|can't afford)\b/.test(normalized);
    sentimentScore = isHardPushback ? 32 : 64;
    sentimentPolarity = isHardPushback ? "negative" : "neutral";
    dimension = "willingness_to_pay";
    strength = "medium";
    evidenceKind = "customer_statement";
  } else if (label === "timing_concern") {
    sentimentScore = 46;
    sentimentPolarity = "neutral";
    dimension = "demand";
    strength = "medium";
    evidenceKind = "customer_statement";
  } else if (label === "wrong_person") {
    sentimentScore = 38;
    sentimentPolarity = "negative";
    dimension = "acquisition";
    strength = "weak";
    evidenceKind = "customer_statement";
  } else if (label === "objection") {
    sentimentScore = 35;
    sentimentPolarity = "negative";
    dimension = "differentiation";
    strength = "medium";
    evidenceKind = "customer_statement";
  } else {
    // negative / not relevant
    sentimentScore = 15;
    sentimentPolarity = "negative";
    dimension = "customer_problem";
    strength = "medium";
    evidenceKind = "customer_statement";
  }

  return {
    rawText: rawText.trim(),
    label,
    sentimentScore,
    sentimentPolarity,
    objectionTags,
    dimension,
    provenance,
    strength,
    evidenceKind,
  };
}

function extractObjectionTags(normalized: string, label: ReplyPayload["label"]): string[] {
  const tags = new Set<string>();
  if (/\b(beta|pilot|trial|early access)\b/.test(normalized)) tags.add("beta_interest");
  if (/\b(pricing|send pricing|price|cost|quote)\b/.test(normalized)) tags.add("pricing_inquiry");
  if (/\b(too expensive|too high|budget|afford)\b/.test(normalized)) tags.add("budget_friction");
  if (/\b(not relevant|irrelevant|not interested|unsubscribe)\b/.test(normalized)) tags.add("not_relevant");
  if (/\b(next quarter|later|timing|bandwidth|busy)\b/.test(normalized)) tags.add("timing_deferral");
  if (/\b(wrong person|not my role|different department)\b/.test(normalized)) tags.add("routing_mismatch");
  if (/\b(erp|sso|soc2|security|integration)\b/.test(normalized)) tags.add("integration_requirement");
  if (/\b(already use|competitor|incumbent)\b/.test(normalized)) tags.add("incumbent_tool");

  if (tags.size === 0) {
    if (label === "pilot_interest") tags.add("beta_interest");
    else if (label === "interview_accepted") tags.add("discovery_call");
    else if (label === "price_concern") tags.add("pricing_inquiry");
    else if (label === "negative") tags.add("not_relevant");
    else if (label === "timing_concern") tags.add("timing_deferral");
    else if (label === "wrong_person") tags.add("routing_mismatch");
    else if (label === "objection") tags.add("product_objection");
    else tags.add("warm_interest");
  }

  return Array.from(tags);
}

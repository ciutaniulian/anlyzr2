import type { SubscriptionTier } from "./subscription";

export type FeatureKey =
  | "research_unlimited"
  | "experiments_unlimited"
  | "landing_pages_publish"
  | "prospect_qualification"
  | "outreach_campaign_approval"
  | "reply_ingestion"
  | "branches_unlimited"
  | "team_collaboration";

export interface FeatureEntitlement {
  key: FeatureKey;
  label: string;
  description: string;
  requiredTier: SubscriptionTier;
}

export const FEATURE_ENTITLEMENTS: Record<FeatureKey, FeatureEntitlement> = {
  research_unlimited: {
    key: "research_unlimited",
    label: "Unlimited Research Runs",
    description: "Execute unlimited synthetic and external market research passes.",
    requiredTier: "builder",
  },
  experiments_unlimited: {
    key: "experiments_unlimited",
    label: "Unlimited Validation Experiments",
    description: "Launch and manage arbitrary concurrent validation experiments.",
    requiredTier: "builder",
  },
  landing_pages_publish: {
    key: "landing_pages_publish",
    label: "Public Hosted Landing Pages",
    description: "Publish live hosted validation landing pages at /v/:slug with click & signup tracking.",
    requiredTier: "builder",
  },
  prospect_qualification: {
    key: "prospect_qualification",
    label: "Full Prospect Qualification Matrix",
    description: "Qualify, verify, and filter unlimited prospective buyer contacts.",
    requiredTier: "pro",
  },
  outreach_campaign_approval: {
    key: "outreach_campaign_approval",
    label: "Outreach Campaign Batch Transmission",
    description: "Review, approve, and dispatch customized validation outreach campaigns.",
    requiredTier: "pro",
  },
  reply_ingestion: {
    key: "reply_ingestion",
    label: "Automated Reply Ingestion & Signal Extraction",
    description: "Classify incoming replies, detect price and urgency signals, and update evidence.",
    requiredTier: "pro",
  },
  branches_unlimited: {
    key: "branches_unlimited",
    label: "Unlimited Pivot & Hypothesis Branches",
    description: "Branch and compare parallel strategic directions without overwriting history.",
    requiredTier: "builder",
  },
  team_collaboration: {
    key: "team_collaboration",
    label: "Team Collaboration & Multi-Seat Workspaces",
    description: "Invite teammates, share workspaces, and collaborate on validation loops.",
    requiredTier: "team",
  },
};

const TIER_LEVELS: Record<SubscriptionTier, number> = {
  free: 0,
  builder: 1,
  pro: 2,
  team: 3,
};

export function hasFeatureAccess(tier: SubscriptionTier | undefined, feature: FeatureKey): boolean {
  const currentTier = tier ?? "free";
  const requiredTier = FEATURE_ENTITLEMENTS[feature]?.requiredTier ?? "free";
  return TIER_LEVELS[currentTier] >= TIER_LEVELS[requiredTier];
}

export function getTierName(tier: SubscriptionTier): string {
  if (tier === "free") return "Free Plan";
  if (tier === "builder") return "Builder Plan";
  if (tier === "pro") return "Pro Plan";
  return "Team Plan";
}

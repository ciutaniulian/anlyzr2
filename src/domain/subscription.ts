export type SubscriptionTier = "free" | "builder" | "pro" | "team";

export interface SubscriptionLimit {
  key: string;
  label: string;
  included: boolean;
  note?: string;
}

export interface Subscription {
  tier: SubscriptionTier;
  creditsRemaining: number;
  creditsTotal: number;
  limits: SubscriptionLimit[];
}

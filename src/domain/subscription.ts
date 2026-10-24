export type SubscriptionTier = "free" | "builder" | "pro" | "team";
export type BillingInterval = "monthly" | "yearly";

export interface SubscriptionLimit {
  key: string;
  label: string;
  included: boolean;
  note?: string;
}

export interface Subscription {
  tier: SubscriptionTier;
  interval?: BillingInterval;
  creditsRemaining: number;
  creditsTotal: number;
  lastCreditReset?: string;
  hasPaymentMethod?: boolean;
  status?: string;
  limits: SubscriptionLimit[];
}

import { useCallback, useEffect, useState } from "react";
import type { Subscription, SubscriptionTier } from "../domain/subscription";
import { FeatureKey, hasFeatureAccess } from "../domain/entitlements";
import { activeSubscriptionService } from "../services/serviceFactory";

export function useSubscription() {
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const refresh = useCallback(async () => {
    setIsLoading(true);
    try {
      setSubscription(await activeSubscriptionService.getSubscription());
    } catch {
      setSubscription(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function setTier(tier: SubscriptionTier) {
    const updated = await activeSubscriptionService.updateSubscription(tier);
    setSubscription(updated);
    return updated;
  }

  async function beginCheckout(tier: SubscriptionTier, interval: "monthly" | "yearly" = "monthly") {
    const res = await activeSubscriptionService.beginCheckout({ tier, interval });
    await setTier(tier);
    return res;
  }

  function hasAccess(feature: FeatureKey): boolean {
    return hasFeatureAccess(subscription?.tier, feature);
  }

  return {
    subscription,
    isLoading,
    setTier,
    beginCheckout,
    hasAccess,
    refresh,
  };
}

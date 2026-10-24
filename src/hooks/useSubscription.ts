import { useCallback, useEffect, useRef, useState } from "react";
import type { Subscription, SubscriptionTier } from "../domain/subscription";
import { FeatureKey, hasFeatureAccess } from "../domain/entitlements";
import { activeSubscriptionService } from "../services/serviceFactory";

export function useSubscription(enabled = true) {
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const generation = useRef(0);

  const refresh = useCallback(async () => {
    const requestGeneration = ++generation.current;
    setIsLoading(true);
    try {
      const loaded = await activeSubscriptionService.getSubscription();
      if (requestGeneration === generation.current) setSubscription(loaded);
    } catch {
      if (requestGeneration === generation.current) setSubscription(null);
    } finally {
      if (requestGeneration === generation.current) setIsLoading(false);
    }
  }, []);

  const clear = useCallback(() => {
    generation.current += 1;
    setSubscription(null);
    setIsLoading(false);
  }, []);

  useEffect(() => {
    if (enabled) void refresh();
    else clear();
  }, [enabled, refresh, clear]);

  async function setTier(tier: SubscriptionTier) {
    const updated = await activeSubscriptionService.updateSubscription(tier);
    setSubscription(updated);
    return updated;
  }

  async function beginCheckout(tier: SubscriptionTier, interval: "monthly" | "yearly" = "monthly") {
    return activeSubscriptionService.beginCheckout({ tier, interval });
  }

  async function openCustomerPortal() {
    return activeSubscriptionService.openCustomerPortal();
  }

  function hasAccess(feature: FeatureKey): boolean {
    return hasFeatureAccess(subscription?.tier, feature);
  }

  return {
    subscription,
    isLoading,
    setTier,
    beginCheckout,
    openCustomerPortal,
    hasAccess,
    refresh,
    clear,
  };
}

import { useEffect, useState } from "react";
import type { Subscription, SubscriptionTier } from "../domain/subscription";
import { getSubscription, updateSubscription } from "../services/mock/projectService";

export function useSubscription() {
  const [subscription, setSubscription] = useState<Subscription | null>(null);

  useEffect(() => {
    void getSubscription().then(setSubscription);
  }, []);

  async function setTier(tier: SubscriptionTier) {
    setSubscription(await updateSubscription(tier));
  }

  return { subscription, setTier };
}

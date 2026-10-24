import type { Subscription, SubscriptionTier } from "../../domain/subscription";
import type { CheckoutSessionPayload, ISubscriptionService } from "../contracts";
import { httpFetch } from "./httpClient";

export class HttpSubscriptionService implements ISubscriptionService {
  async getSubscription(): Promise<Subscription> {
    return httpFetch<Subscription>("/api/subscription");
  }

  async updateSubscription(tier: SubscriptionTier): Promise<Subscription> {
    await this.beginCheckout({ tier });
    return this.getSubscription();
  }

  async beginCheckout(payload: CheckoutSessionPayload): Promise<{ checkoutUrl: string; sessionId: string }> {
    return httpFetch<{ checkoutUrl: string; sessionId: string }>("/api/subscription/checkout", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  async openCustomerPortal(): Promise<{ portalUrl: string }> {
    return httpFetch<{ portalUrl: string }>("/api/subscription/portal", {
      method: "POST",
    });
  }
}

export const httpSubscriptionService: ISubscriptionService = new HttpSubscriptionService();

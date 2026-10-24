import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { activeSubscriptionService } from "../services/serviceFactory";
import { mockSubscription } from "../mocks/mockProjects";
import { useSubscription } from "./useSubscription";

describe("useSubscription checkout", () => {
  afterEach(() => vi.restoreAllMocks());

  it("starts one checkout without granting a tier before payment", async () => {
    const beginCheckout = vi.spyOn(activeSubscriptionService, "beginCheckout").mockResolvedValue({
      checkoutUrl: "https://checkout.stripe.com/test",
      sessionId: "cs_test",
    });
    const updateSubscription = vi.spyOn(activeSubscriptionService, "updateSubscription");
    const { result } = renderHook(() => useSubscription());

    await act(async () => {
      await result.current.beginCheckout("pro", "yearly");
    });

    expect(beginCheckout).toHaveBeenCalledOnce();
    expect(beginCheckout).toHaveBeenCalledWith({ tier: "pro", interval: "yearly" });
    expect(updateSubscription).not.toHaveBeenCalled();
  });

  it("clears prior account entitlements and ignores its delayed response", async () => {
    let resolveFirst!: (subscription: typeof mockSubscription) => void;
    const firstRequest = new Promise<typeof mockSubscription>((resolve) => { resolveFirst = resolve; });
    const secondAccount = { ...mockSubscription, tier: "pro" as const };
    const getSubscription = vi.spyOn(activeSubscriptionService, "getSubscription")
      .mockReturnValueOnce(firstRequest)
      .mockResolvedValueOnce(secondAccount);
    const { result } = renderHook(() => useSubscription());
    await waitFor(() => expect(getSubscription).toHaveBeenCalledTimes(1));

    act(() => result.current.clear());
    expect(result.current.subscription).toBeNull();
    await act(async () => { await result.current.refresh(); });
    expect(result.current.subscription?.tier).toBe("pro");

    await act(async () => { resolveFirst(mockSubscription); await firstRequest; });
    expect(result.current.subscription?.tier).toBe("pro");
  });
});

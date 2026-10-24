import { beforeEach, describe, expect, it } from "vitest";
import { beginCheckout, getSubscription, resetMockState } from "./projectService";

describe("demo checkout", () => {
  beforeEach(() => resetMockState());

  it("does not grant a paid tier just for opening checkout", async () => {
    const before = await getSubscription();
    const checkout = await beginCheckout({ tier: "pro", interval: "yearly" });
    const after = await getSubscription();

    expect(checkout.checkoutUrl).toContain("checkout.stripe.mock");
    expect(after.tier).toBe(before.tier);
    expect(after.creditsRemaining).toBe(before.creditsRemaining);
  });
});

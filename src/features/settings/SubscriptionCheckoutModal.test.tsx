import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SubscriptionCheckoutModal } from "./SubscriptionCheckoutModal";

describe("SubscriptionCheckoutModal", () => {
  beforeEach(() => sessionStorage.clear());

  it("does not claim an upgrade when demo checkout has no payment redirect", async () => {
    const onUpgrade = vi.fn().mockResolvedValue({
      checkoutUrl: "https://checkout.stripe.mock/pay?tier=builder",
      sessionId: "cs_test_123",
    });
    render(
      <SubscriptionCheckoutModal
        isOpen
        currentTier="free"
        checkoutAccountId="user-1"
        onClose={vi.fn()}
        onUpgrade={onUpgrade}
      />
    );

    await userEvent.click(screen.getByRole("button", { name: /Upgrade to Builder/i }));

    expect(await screen.findByText(/Checkout is unavailable in demo mode/i)).toBeInTheDocument();
    expect(screen.queryByText(/Upgrade complete|now unlocked/i)).not.toBeInTheDocument();
    expect(sessionStorage.getItem("anlyzr_checkout_intent")).toBeNull();
  });

  it("describes Team's multi-seat workspace and Pro workflows", () => {
    render(
      <SubscriptionCheckoutModal
        isOpen
        currentTier="pro"
        initialSelectedTier="team"
        onClose={vi.fn()}
        onUpgrade={vi.fn()}
      />
    );

    expect(screen.getByText(/2,500 validation credits per day/i)).toBeInTheDocument();
    expect(screen.getByText(/Everything in Pro/i)).toBeInTheDocument();
    expect(screen.getByText(/Multi-seat Team workspace with member invitations/i)).toBeInTheDocument();
    expect(screen.queryByText(/Shared hypothesis branches|Dedicated validation engineer/i)).not.toBeInTheDocument();
  });

  it("does not promise unlimited research without mentioning daily credits", () => {
    render(
      <SubscriptionCheckoutModal
        isOpen
        currentTier="free"
        initialSelectedTier="builder"
        onClose={vi.fn()}
        onUpgrade={vi.fn()}
      />
    );

    expect(screen.getByText(/Research runs within daily credits/i)).toBeInTheDocument();
    expect(screen.queryByText(/Unlimited research runs/i)).not.toBeInTheDocument();
  });
});

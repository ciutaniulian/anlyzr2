import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SettingsView } from "./SettingsView";
import { DEMO_USER } from "../../services/mock/authService";

describe("SettingsView - External Market Intelligence (Tavily Configuration)", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it("does not advertise demo reset in production settings", () => {
    render(<SettingsView tier="pro" user={DEMO_USER} />);

    expect(screen.queryByText(/Reset demo workspace/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Reset demo/i })).not.toBeInTheDocument();
  });

  it("does not claim a browser key activated server research and removes legacy secrets", () => {
    localStorage.setItem("anlyzr_tavily_api_key", "tvly-existing-key");
    localStorage.setItem("anlyzr_research_provider", "tavily");
    render(
      <SettingsView
        tier="pro"
        onReset={vi.fn()}
      />
    );

    expect(screen.getByRole("heading", { name: /External Market Intelligence/i })).toBeInTheDocument();
    expect(screen.getByText(/Server managed/i)).toBeInTheDocument();
    expect(screen.getByText(/cannot connect an individual API key/i)).toBeInTheDocument();
    expect(screen.queryByText(/Live API Connected|Tavily Live Search Active/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: /Tavily Search API Key/i })).not.toBeInTheDocument();
    expect(localStorage.getItem("anlyzr_tavily_api_key")).toBeNull();
    expect(localStorage.getItem("anlyzr_research_provider")).toBeNull();
  });

  it("automatically opens SubscriptionCheckoutModal when initialUpgradeTier is provided", () => {
    render(
      <SettingsView
        tier="free"
        initialUpgradeTier="builder"
        onReset={vi.fn()}
      />
    );

    expect(screen.getByText(/Upgrade your validation capacity/i)).toBeInTheDocument();
    expect(screen.getByText(/Select a plan to unlock advanced research/i)).toBeInTheDocument();
  });

  it("renders Manage Billing & Invoices button on paid tier and calls onOpenCustomerPortal", async () => {
    const handlePortal = vi.fn().mockResolvedValue({ portalUrl: "https://billing.stripe.com/p/session_test" });

    render(
      <SettingsView
        tier="pro"
        onOpenCustomerPortal={handlePortal}
        onReset={vi.fn()}
      />
    );

    const portalBtn = screen.getByRole("button", { name: /Manage Billing & Invoices/i });
    expect(portalBtn).toBeInTheDocument();

    await userEvent.click(portalBtn);
    expect(handlePortal).toHaveBeenCalledTimes(1);
  });

  it("waits for backend tier confirmation after a matching checkout return", async () => {
    const handleRefresh = vi.fn().mockResolvedValue(undefined);
    sessionStorage.setItem("anlyzr_checkout_intent", JSON.stringify({
      tier: "builder", sessionId: "cs_123", accountId: DEMO_USER.id,
    }));
    window.history.pushState({}, "", "/settings?checkout=success&session_id=cs_123");

    const { rerender } = render(
      <SettingsView
        tier="free"
        user={DEMO_USER}
        onRefreshSubscription={handleRefresh}
        onReset={vi.fn()}
      />
    );

    expect(screen.getByText(/Waiting for your subscription to update/i)).toBeInTheDocument();
    expect(screen.queryByText(/Payment successful/i)).not.toBeInTheDocument();
    await waitFor(() => expect(handleRefresh).toHaveBeenCalled());
    rerender(<SettingsView tier="builder" user={DEMO_USER} onRefreshSubscription={handleRefresh} onReset={vi.fn()} />);
    await waitFor(() => expect(screen.getByText(/Your account now shows the BUILDER plan/i)).toBeInTheDocument());
    expect(sessionStorage.getItem("anlyzr_checkout_intent")).toBeNull();
  });

  it("does not confirm a checkout return from another account", () => {
    const handleRefresh = vi.fn();
    sessionStorage.setItem("anlyzr_checkout_intent", JSON.stringify({
      tier: "pro", sessionId: "cs_123", accountId: "another-account",
    }));
    window.history.pushState({}, "", "/settings?checkout=success&session_id=cs_123");

    render(<SettingsView tier="free" user={DEMO_USER} onRefreshSubscription={handleRefresh} onReset={vi.fn()} />);

    expect(screen.getByText(/could not be matched to this account/i)).toBeInTheDocument();
    expect(handleRefresh).not.toHaveBeenCalled();
  });

  it("stops retrying when the backend never confirms the tier", async () => {
    vi.useFakeTimers();
    try {
      const handleRefresh = vi.fn().mockResolvedValue(undefined);
      sessionStorage.setItem("anlyzr_checkout_intent", JSON.stringify({
        tier: "pro", sessionId: "cs_456", accountId: DEMO_USER.id,
      }));
      window.history.pushState({}, "", "/settings?checkout=success&session_id=cs_456");
      render(<SettingsView tier="free" user={DEMO_USER} onRefreshSubscription={handleRefresh} onReset={vi.fn()} />);

      for (let check = 0; check < 5; check += 1) {
        await act(async () => { await vi.advanceTimersByTimeAsync(check === 0 ? 0 : 1500); });
      }
      expect(handleRefresh).toHaveBeenCalledTimes(5);
      expect(screen.getByText(/subscription has not updated yet/i)).toBeInTheDocument();
      expect(screen.queryByText(/Payment successful/i)).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("handles checkout=cancel parameter and shows notice", () => {
    const handleNotice = vi.fn();
    window.history.pushState({}, "", "/settings?checkout=cancel");

    render(
      <SettingsView
        tier="free"
        onNotice={handleNotice}
        onReset={vi.fn()}
      />
    );

    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByText(/Checkout was cancelled. Your current plan is shown below./i)).toBeInTheDocument();
  });
});

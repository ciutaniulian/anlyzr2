import { Check, CreditCard, Loader2, Sparkles } from "lucide-react";
import { useState } from "react";
import type { SubscriptionTier } from "../../domain/subscription";
import { Modal } from "../../components/ui/Modal";

interface SubscriptionCheckoutModalProps {
  isOpen: boolean;
  currentTier: SubscriptionTier;
  initialSelectedTier?: SubscriptionTier;
  isWorking?: boolean;
  onClose: () => void;
  onUpgrade: (tier: SubscriptionTier, interval: "monthly" | "yearly") => Promise<{ checkoutUrl?: string; sessionId?: string } | void | unknown>;
  checkoutAccountId?: string;
  onNotice?: (msg: string) => void;
}

interface TierPlan {
  id: SubscriptionTier;
  name: string;
  monthlyPrice: number;
  annualPrice: number;
  credits: string;
  tagline: string;
  features: string[];
  recommended?: boolean;
}

const PLANS: TierPlan[] = [
  {
    id: "free",
    name: "Free",
    monthlyPrice: 0,
    annualPrice: 0,
    credits: "25 credits/day",
    tagline: "Basic idea intake & synthetic evidence preview.",
    features: [
      "Basic market research passes",
      "Evidence ledger & provenance logs",
      "Up to 2 active experiments",
      "Hypothesis branches (up to 2)",
      "Landing pages & outreach emails locked",
      "Single workspace seat",
    ],
  },
  {
    id: "builder",
    name: "Builder",
    monthlyPrice: 29,
    annualPrice: 24,
    credits: "100 credits/day",
    tagline: "Unlimited experiments & hosted validation pages.",
    features: [
      "Everything in Free",
      "Validation landing page creation",
      "Public hosted pages at /v/:slug",
      "Live conversion & signup tracking",
      "Research runs within daily credits",
      "Unlimited hypothesis & pivot branches",
    ],
    recommended: true,
  },
  {
    id: "pro",
    name: "Pro",
    monthlyPrice: 79,
    annualPrice: 65,
    credits: "500 credits/day",
    tagline: "Prospect qualification & batch outreach approval.",
    features: [
      "Everything in Builder",
      "Outreach campaign email dispatch",
      "B2B prospect discovery & qualification",
      "Outreach message generation & drafts",
      "Inbound email reply insight ingestion",
      "WTP & pricing sentiment scoring",
    ],
  },
  {
    id: "team",
    name: "Team",
    monthlyPrice: 199,
    annualPrice: 160,
    credits: "2,500 credits/day",
    tagline: "A shared workspace with higher daily capacity.",
    features: [
      "Everything in Pro",
      "2,500 validation credits per day",
      "Multi-seat Team workspace with member invitations",
      "Outreach campaign email dispatch",
      "Prospect qualification and reply tracking",
      "Hosted validation pages and experiments",
    ],
  },
];

export function SubscriptionCheckoutModal({
  isOpen,
  currentTier,
  initialSelectedTier = "builder",
  isWorking = false,
  onClose,
  onUpgrade,
  checkoutAccountId,
}: SubscriptionCheckoutModalProps) {
  const [selectedTier, setSelectedTier] = useState<SubscriptionTier>(
    initialSelectedTier === currentTier ? (currentTier === "pro" ? "team" : "pro") : initialSelectedTier
  );
  const [billingInterval, setBillingInterval] = useState<"monthly" | "yearly">("monthly");
  const [isProcessing, setIsProcessing] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  if (!isOpen) return null;

  const chosenPlan = PLANS.find((p) => p.id === selectedTier) ?? PLANS[1];
  const price = billingInterval === "yearly" ? chosenPlan.annualPrice : chosenPlan.monthlyPrice;

  async function handleCheckoutSubmit(e: React.FormEvent) {
    e.preventDefault();
    setIsProcessing(true);
    setCheckoutError(null);
    try {
      const res = (await onUpgrade(selectedTier, billingInterval)) as { checkoutUrl?: string; sessionId?: string } | undefined;
      if (!res?.checkoutUrl || !res.sessionId || typeof window === "undefined") {
        throw new Error("Checkout could not be opened. Your plan has not been confirmed as changed.");
      }
      const checkoutUrl = new URL(res.checkoutUrl, window.location.origin);
      if (checkoutUrl.hostname.endsWith(".mock")) throw new Error("Checkout is unavailable in demo mode. Your plan has not changed.");
      const stripeCheckout = checkoutUrl.protocol === "https:" && checkoutUrl.hostname === "checkout.stripe.com";
      const localReturn = checkoutUrl.origin === window.location.origin &&
        checkoutUrl.pathname === "/settings" && checkoutUrl.searchParams.get("checkout") === "success";
      if (!stripeCheckout && !localReturn) {
        throw new Error("Checkout returned an unexpected destination. Your plan has not been confirmed as changed.");
      }
      sessionStorage.setItem("anlyzr_checkout_intent", JSON.stringify({
        tier: selectedTier,
        sessionId: res.sessionId,
        accountId: checkoutAccountId,
      }));
      window.location.assign(checkoutUrl.href);
    } catch (caught) {
      setCheckoutError(caught instanceof Error ? caught.message : "Failed to process checkout. Please try again.");
    } finally {
      setIsProcessing(false);
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      title="Upgrade your validation capacity"
      subtitle="Select a plan to unlock advanced research, experiments, and outreach workflows."
      onClose={onClose}
      maxWidth="880px"
      headerAction={
        <span className="chip" style={{ background: "var(--accent-soft)", color: "var(--accent)", fontWeight: 700 }}>
          <Sparkles size={12} /> PLANS & SUBSCRIPTION
        </span>
      }
    >
      <div>
          {/* Billing Interval Toggle */}
          <div style={{ display: "flex", justifyContent: "center", marginBottom: "20px" }}>
            <div
              style={{
                display: "flex",
                background: "var(--surface-subtle, #f5f5f7)",
                padding: "4px",
                borderRadius: "980px",
                border: "1px solid var(--line)",
              }}
            >
              <button
                type="button"
                onClick={() => setBillingInterval("monthly")}
                style={{
                  padding: "6px 16px",
                  borderRadius: "980px",
                  border: "none",
                  background: billingInterval === "monthly" ? "var(--surface-solid, #ffffff)" : "transparent",
                  color: billingInterval === "monthly" ? "var(--ink)" : "var(--muted)",
                  fontWeight: 600,
                  fontSize: "12.5px",
                  cursor: "pointer",
                  boxShadow: billingInterval === "monthly" ? "0 2px 6px rgba(0,0,0,0.06)" : "none",
                }}
              >
                Monthly billing
              </button>
              <button
                type="button"
                onClick={() => setBillingInterval("yearly")}
                style={{
                  padding: "6px 16px",
                  borderRadius: "980px",
                  border: "none",
                  background: billingInterval === "yearly" ? "var(--surface-solid, #ffffff)" : "transparent",
                  color: billingInterval === "yearly" ? "var(--ink)" : "var(--muted)",
                  fontWeight: 600,
                  fontSize: "12.5px",
                  cursor: "pointer",
                  boxShadow: billingInterval === "yearly" ? "0 2px 6px rgba(0,0,0,0.06)" : "none",
                }}
              >
                Annual (20% discount)
              </button>
            </div>
          </div>

          {/* Plans Grid */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
              gap: "12px",
              marginBottom: "20px",
            }}
          >
            {PLANS.map((plan) => {
              const isCurrent = currentTier === plan.id;
              const isSelected = selectedTier === plan.id;
              const planPrice = billingInterval === "yearly" ? plan.annualPrice : plan.monthlyPrice;

              return (
                <button
                  key={plan.id}
                  type="button"
                  onClick={() => setSelectedTier(plan.id)}
                  style={{
                    textAlign: "left",
                    padding: "16px",
                    borderRadius: "14px",
                    border: isSelected
                      ? "1px solid var(--accent, #0071e3)"
                      : "1px solid var(--line)",
                    boxShadow: isSelected
                      ? "0 0 0 1px var(--accent, #0071e3)"
                      : "none",
                    background: isSelected
                      ? "var(--accent-soft, rgba(0, 113, 227, 0.04))"
                      : "var(--surface-solid, #ffffff)",
                    cursor: "pointer",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                    position: "relative",
                    transition: "all 0.15s ease",
                  }}
                >
                  {plan.recommended && (
                    <span
                      style={{
                        position: "absolute",
                        top: "-10px",
                        right: "12px",
                        background: "var(--accent, #0071e3)",
                        color: "#ffffff",
                        fontSize: "10px",
                        fontWeight: 700,
                        padding: "2px 8px",
                        borderRadius: "980px",
                      }}
                    >
                      POPULAR
                    </span>
                  )}

                  <div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                      <strong style={{ fontSize: "15px", color: "var(--ink)" }}>{plan.name}</strong>
                      {isCurrent && (
                        <span className="status status-promising" style={{ fontSize: "10px", padding: "2px 6px" }}>
                          CURRENT
                        </span>
                      )}
                    </div>

                    <div style={{ marginBottom: "10px" }}>
                      <span className="tabular" style={{ fontSize: "22px", fontWeight: 800, color: "var(--ink)", fontVariantNumeric: "tabular-nums" }}>
                        ${planPrice}
                      </span>
                      <span style={{ fontSize: "12px", color: "var(--muted)" }}>/mo</span>
                    </div>

                    <p style={{ fontSize: "11.5px", color: "var(--muted)", margin: "0 0 12px 0", lineHeight: 1.4 }}>
                      {plan.tagline}
                    </p>
                  </div>

                  <div style={{ borderTop: "1px solid var(--line)", paddingTop: "10px", width: "100%" }}>
                    <span style={{ fontSize: "11px", fontWeight: 700, color: "var(--accent)" }}>
                      {plan.credits}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Plan Details & Feature List */}
          <div
            style={{
              background: "var(--surface-subtle, #fbfbfd)",
              borderRadius: "14px",
              border: "1px solid var(--line)",
              padding: "16px 20px",
              marginBottom: "20px",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px", flexWrap: "wrap", gap: "10px" }}>
              <div>
                <strong style={{ fontSize: "14px" }}>What's included in {chosenPlan.name}:</strong>
                <span style={{ fontSize: "12px", color: "var(--muted)", display: "block" }}>
                  {chosenPlan.credits} · Secure billing powered by Stripe Checkout
                </span>
              </div>
              <div style={{ fontSize: "16px", fontWeight: 800, color: "var(--accent)" }}>
                ${price}/month {billingInterval === "yearly" && "(billed annually)"}
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "8px" }}>
              {chosenPlan.features.map((feat, idx) => (
                <div key={idx} style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "12px", color: "var(--ink)" }}>
                  <Check size={14} color="#34c759" style={{ flexShrink: 0 }} />
                  <span>{feat}</span>
                </div>
              ))}
            </div>
          </div>

          {checkoutError && (
            <p style={{ margin: "0 0 16px 0", color: "var(--bad, #ff3b30)", fontSize: "12.5px", fontWeight: 600 }}>
              {checkoutError}
            </p>
          )}

          {/* Actions */}
          <form onSubmit={handleCheckoutSubmit} style={{ display: "flex", justifyContent: "flex-end", gap: "10px", alignItems: "center" }}>
            <button type="button" className="btn-secondary" onClick={onClose} disabled={isProcessing}>
              Cancel
            </button>

            <button
              type="submit"
              className="primary-action"
              disabled={isProcessing || isWorking || selectedTier === currentTier}
              style={{ fontSize: "13px", padding: "8px 20px", gap: "8px" }}
            >
              {isProcessing ? (
                <>
                  <Loader2 className="spin" size={16} /> Connecting to Stripe...
                </>
              ) : selectedTier === currentTier ? (
                "Currently on this plan"
              ) : (
                <>
                  <CreditCard size={16} /> Upgrade to {chosenPlan.name} (${price}/mo)
                </>
              )}
            </button>
          </form>
      </div>
    </Modal>
  );
}

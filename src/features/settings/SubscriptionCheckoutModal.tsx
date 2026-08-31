import { Check, CheckCircle2, CreditCard, Loader2, Sparkles } from "lucide-react";
import { useState } from "react";
import type { SubscriptionTier } from "../../domain/subscription";
import { Modal } from "../../components/ui/Modal";

interface SubscriptionCheckoutModalProps {
  isOpen: boolean;
  currentTier: SubscriptionTier;
  initialSelectedTier?: SubscriptionTier;
  isWorking?: boolean;
  onClose: () => void;
  onUpgrade: (tier: SubscriptionTier, interval: "monthly" | "yearly") => Promise<void>;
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
    credits: "25 credits",
    tagline: "Basic idea intake & synthetic evidence preview.",
    features: [
      "Basic market research passes",
      "Evidence ledger & provenance logs",
      "Up to 2 active experiments",
      "Hypothesis branches (up to 2)",
      "Single workspace seat",
    ],
  },
  {
    id: "builder",
    name: "Builder",
    monthlyPrice: 29,
    annualPrice: 24,
    credits: "100 credits/mo",
    tagline: "Unlimited experiments & hosted validation pages.",
    features: [
      "Everything in Free",
      "Unlimited research runs",
      "Unlimited validation experiments",
      "Public hosted validation pages at /v/:slug",
      "Live conversion & signup tracking",
      "Unlimited hypothesis & pivot branches",
    ],
    recommended: true,
  },
  {
    id: "pro",
    name: "Pro",
    monthlyPrice: 79,
    annualPrice: 65,
    credits: "500 credits/mo",
    tagline: "Prospect qualification & batch outreach approval.",
    features: [
      "Everything in Builder",
      "B2B prospect discovery & qualification",
      "Outreach message generation & drafts",
      "Batch outreach approval & dispatch",
      "Inbound email reply insight ingestion",
      "WTP & pricing sentiment scoring",
    ],
  },
  {
    id: "team",
    name: "Team",
    monthlyPrice: 199,
    annualPrice: 160,
    credits: "2,500 credits/mo",
    tagline: "Multi-seat workspace & team validation workflows.",
    features: [
      "Everything in Pro",
      "Multi-seat team workspace",
      "Shared hypothesis branches & reviews",
      "Priority AI validation passes",
      "Dedicated validation engineer support",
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
  onNotice,
}: SubscriptionCheckoutModalProps) {
  const [selectedTier, setSelectedTier] = useState<SubscriptionTier>(
    initialSelectedTier === currentTier ? (currentTier === "pro" ? "team" : "pro") : initialSelectedTier
  );
  const [billingInterval, setBillingInterval] = useState<"monthly" | "yearly">("monthly");
  const [isProcessing, setIsProcessing] = useState(false);
  const [step, setStep] = useState<"select" | "success">("select");

  if (!isOpen) return null;

  const chosenPlan = PLANS.find((p) => p.id === selectedTier) ?? PLANS[1];
  const price = billingInterval === "yearly" ? chosenPlan.annualPrice : chosenPlan.monthlyPrice;

  async function handleCheckoutSubmit(e: React.FormEvent) {
    e.preventDefault();
    setIsProcessing(true);
    try {
      await onUpgrade(selectedTier, billingInterval);
      setStep("success");
      onNotice?.(`Upgraded to ${chosenPlan.name} plan successfully!`);
    } finally {
      setIsProcessing(false);
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      title={step === "select" ? "Upgrade your validation capacity" : "Upgrade complete!"}
      subtitle={
        step === "select"
          ? "Select a plan to unlock advanced research, experiments, and outreach workflows."
          : `Your workspace has been upgraded to the ${chosenPlan.name} plan.`
      }
      onClose={onClose}
      maxWidth="880px"
      headerAction={
        <span className="chip" style={{ background: "var(--accent-soft)", color: "var(--accent)", fontWeight: 700 }}>
          <Sparkles size={12} /> PLANS & SUBSCRIPTION
        </span>
      }
    >
      {step === "success" ? (
        <div style={{ textAlign: "center", padding: "24px 16px" }}>
          <div
            style={{
              width: "56px",
              height: "56px",
              borderRadius: "50%",
              background: "rgba(52, 199, 89, 0.15)",
              color: "#34c759",
              display: "grid",
              placeItems: "center",
              margin: "0 auto 16px auto",
            }}
          >
            <CheckCircle2 size={32} />
          </div>
          <h3 style={{ fontSize: "20px", fontWeight: 800, margin: "0 0 8px 0" }}>
            Welcome to {chosenPlan.name}
          </h3>
          <p style={{ fontSize: "14px", color: "var(--muted)", maxWidth: "460px", margin: "0 auto 24px auto", lineHeight: 1.5 }}>
            All features for the {chosenPlan.name} tier are now unlocked in this mock session. Credits have been refreshed.
          </p>
          <button
            type="button"
            className="primary-action"
            onClick={onClose}
            style={{ padding: "10px 28px", fontSize: "14px" }}
          >
            Continue to Workspace
          </button>
        </div>
      ) : (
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
                      ? "2px solid var(--accent, #0071e3)"
                      : "1px solid var(--line)",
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
                      <span style={{ fontSize: "22px", fontWeight: 800, color: "var(--ink)" }}>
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
                  {chosenPlan.credits} · Mock billing via Stripe Checkout simulation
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

          {/* Actions */}
          <form onSubmit={handleCheckoutSubmit} style={{ display: "flex", justifyContent: "flex-end", gap: "10px", alignItems: "center" }}>
            <button type="button" onClick={onClose} disabled={isProcessing}>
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
                  <Loader2 className="spin" size={16} /> Processing mock upgrade...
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
      )}
    </Modal>
  );
}

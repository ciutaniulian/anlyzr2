import React, { useState } from "react";
import { ArrowRight, Check, ShieldCheck, Sparkles } from "lucide-react";
import type { SubscriptionTier } from "../../../domain/subscription";

interface PricingSectionProps {
  onSelectPlan: (tier: SubscriptionTier) => void;
}

export const PricingSection: React.FC<PricingSectionProps> = ({ onSelectPlan }) => {
  const [isYearly, setIsYearly] = useState(false);

  return (
    <section
      id="pricing"
      style={{
        padding: "clamp(48px, 7vw, 80px) clamp(14px, 3.5vw, 24px)",
        background: "rgba(255, 255, 255, 0.65)",
        borderTop: "1px solid rgba(0, 0, 0, 0.06)",
        borderBottom: "1px solid rgba(0, 0, 0, 0.06)",
      }}
      aria-labelledby="pricing-heading"
    >
      <div style={{ maxWidth: "1200px", margin: "0 auto" }}>
        <div style={{ textAlign: "center", marginBottom: "36px" }}>
          <span
            style={{
              fontSize: "12px",
              fontWeight: 700,
              textTransform: "uppercase",
              letterSpacing: "0.08em",
              color: "#0071e3",
              display: "block",
              marginBottom: "8px",
            }}
          >
            Predictable, Grounded Pricing
          </span>
          <h2
            id="pricing-heading"
            style={{
              fontSize: "clamp(26px, 4vw, 40px)",
              fontWeight: 800,
              color: "#1d1d1f",
              letterSpacing: "-0.02em",
              margin: "0 0 14px 0",
            }}
          >
            Start Free. Expand As Evidence Compounds.
          </h2>
          <p
            style={{
              fontSize: "clamp(15px, 2vw, 16.5px)",
              color: "#6e6e73",
              maxWidth: "640px",
              margin: "0 auto 24px auto",
              lineHeight: 1.5,
            }}
          >
            Zero friction to get started. No credit card required to structure your first venture hypotheses.
          </p>

          {/* Economic ROI Comparison Banner */}
          <div
            style={{
              maxWidth: "760px",
              margin: "0 auto 28px auto",
              padding: "14px 20px",
              background: "rgba(0, 113, 227, 0.06)",
              border: "1px solid rgba(0, 113, 227, 0.18)",
              borderRadius: "14px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "12px",
              textAlign: "center",
            }}
          >
            <span style={{ fontSize: "14px", color: "#1d1d1f", lineHeight: 1.45, display: "inline-flex", alignItems: "center", gap: "8px", flexWrap: "wrap", justifyContent: "center" }}>
              <Sparkles size={14} color="#0071e3" style={{ flexShrink: 0 }} aria-hidden="true" />
              <span>
                <strong>The Economics of Validation:</strong> A typical failed MVP costs <strong>$25,000+</strong> and 4 months of engineering runway. Anlyzr proves customer demand and willingness to pay for <strong>$29</strong>.
              </span>
            </span>
          </div>

          {/* Billing interval switch */}
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              background: "rgba(0, 0, 0, 0.05)",
              padding: "4px",
              borderRadius: "980px",
              gap: "4px",
            }}
          >
            <button
              type="button"
              onClick={() => setIsYearly(false)}
              style={{
                border: "none",
                background: !isYearly ? "#ffffff" : "transparent",
                color: !isYearly ? "#1d1d1f" : "#6e6e73",
                padding: "6px 14px",
                borderRadius: "980px",
                fontSize: "13px",
                fontWeight: 600,
                cursor: "pointer",
                boxShadow: !isYearly ? "0 2px 8px rgba(0,0,0,0.08)" : "none",
                transition: "all 0.15s ease",
              }}
            >
              Monthly billing
            </button>
            <button
              type="button"
              onClick={() => setIsYearly(true)}
              style={{
                border: "none",
                background: isYearly ? "#ffffff" : "transparent",
                color: isYearly ? "#1d1d1f" : "#6e6e73",
                padding: "6px 14px",
                borderRadius: "980px",
                fontSize: "13px",
                fontWeight: 600,
                cursor: "pointer",
                boxShadow: isYearly ? "0 2px 8px rgba(0,0,0,0.08)" : "none",
                transition: "all 0.15s ease",
              }}
            >
              Annual billing <span style={{ color: "#34c759", fontSize: "11px", fontWeight: 700 }}>(Save 20%)</span>
            </button>
          </div>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 260px), 1fr))",
            gap: "20px",
            alignItems: "stretch",
          }}
        >
          {/* Free Tier */}
          <div
            className="apple-glass-card"
            style={{
              padding: "clamp(24px, 3.5vw, 30px) clamp(18px, 2.5vw, 24px)",
              display: "flex",
              flexDirection: "column",
              background: "rgba(255, 255, 255, 0.8)",
            }}
          >
            <div>
              <span className="apple-pill-badge apple-pill-neutral" style={{ marginBottom: "12px" }}>
                Individual Builders
              </span>
              <h3 style={{ fontSize: "21px", fontWeight: 700, margin: "0 0 4px 0", color: "#1d1d1f" }}>
                Free
              </h3>
              <p style={{ fontSize: "13px", color: "#6e6e73", margin: "0 0 16px 0" }}>
                Foundational workspace to test your first business hypothesis.
              </p>
              <div className="tabular" style={{ fontSize: "32px", fontWeight: 800, color: "#1d1d1f", marginBottom: "16px", fontVariantNumeric: "tabular-nums" }}>
                $0{" "}
                <span style={{ fontSize: "13.5px", fontWeight: 500, color: "#86868b" }}>
                  / month
                </span>
              </div>
            </div>

            <ul
              style={{
                margin: "0 0 24px 0",
                padding: 0,
                listStyle: "none",
                display: "flex",
                flexDirection: "column",
                gap: "9px",
                flex: 1,
              }}
            >
              {[
                "25 Validation Credits",
                "1 Active Business Project",
                "Hypothesis Decomposition Matrix",
                "Empirical Evidence Ledger",
                "1 Public Validation Landing Page (/v/:slug)",
                "Objective Decision Verdict Engine",
              ].map((feat, i) => (
                <li key={i} style={{ display: "flex", alignItems: "center", gap: "9px", fontSize: "13px" }}>
                  <Check size={15} color="#34c759" style={{ flexShrink: 0 }} />
                  <span>{feat}</span>
                </li>
              ))}
            </ul>

            <button
              type="button"
              onClick={() => onSelectPlan("free")}
              className="apple-btn-secondary"
              style={{ width: "100%", minHeight: "42px" }}
            >
              Start Free Workspace
            </button>
          </div>

          {/* Builder Tier */}
          <div
            className="apple-glass-card"
            style={{
              padding: "clamp(24px, 3.5vw, 30px) clamp(18px, 2.5vw, 24px)",
              display: "flex",
              flexDirection: "column",
              background: "rgba(255, 255, 255, 0.8)",
            }}
          >
            <div>
              <span className="apple-pill-badge apple-pill-neutral" style={{ marginBottom: "12px" }}>
                Early-Stage Founders
              </span>
              <h3 style={{ fontSize: "21px", fontWeight: 700, margin: "0 0 4px 0", color: "#1d1d1f" }}>
                Builder
              </h3>
              <p style={{ fontSize: "13px", color: "#6e6e73", margin: "0 0 16px 0" }}>
                For founders running multiple discovery initiatives simultaneously.
              </p>
              <div className="tabular" style={{ fontSize: "32px", fontWeight: 800, color: "#1d1d1f", marginBottom: "16px", fontVariantNumeric: "tabular-nums" }}>
                {isYearly ? "$24" : "$29"}{" "}
                <span style={{ fontSize: "13.5px", fontWeight: 500, color: "#86868b" }}>
                  / mo {isYearly ? "($288/yr)" : ""}
                </span>
              </div>
            </div>

            <ul
              style={{
                margin: "0 0 24px 0",
                padding: 0,
                listStyle: "none",
                display: "flex",
                flexDirection: "column",
                gap: "9px",
                flex: 1,
              }}
            >
              {[
                "100 Validation Credits / month",
                "Up to 3 Active Projects",
                "Complete Operating Loop Automation",
                "Experiment Status Tracking Machine",
                "Hosted Public Validation Pages",
                "Validation Board Adversarial Critique",
              ].map((feat, i) => (
                <li key={i} style={{ display: "flex", alignItems: "center", gap: "9px", fontSize: "13px" }}>
                  <Check size={15} color="#0071e3" style={{ flexShrink: 0 }} />
                  <span>{feat}</span>
                </li>
              ))}
            </ul>

            <button
              type="button"
              onClick={() => onSelectPlan("builder")}
              className="apple-btn-secondary"
              style={{ width: "100%", minHeight: "42px" }}
            >
              Select Builder
            </button>
          </div>

          {/* Pro Tier (Highlighted) */}
          <div
            className="apple-glass-card"
            style={{
              padding: "clamp(24px, 3.5vw, 30px) clamp(18px, 2.5vw, 24px)",
              display: "flex",
              flexDirection: "column",
              background: "rgba(255, 255, 255, 0.96)",
              border: "1px solid #0071e3",
              boxShadow: "0 16px 40px rgba(0, 113, 227, 0.16), 0 0 0 1px #0071e3",
              position: "relative",
            }}
          >
            <div
              style={{
                position: "absolute",
                top: "-12px",
                left: "24px",
                background: "#0071e3",
                color: "#ffffff",
                fontSize: "10.5px",
                fontWeight: 700,
                padding: "3px 10px",
                borderRadius: "980px",
                letterSpacing: "0.04em",
              }}
            >
              POPULAR FOR VALIDATORS
            </div>

            <div>
              <span className="apple-pill-badge apple-pill-blue" style={{ marginBottom: "12px" }}>
                Active Operators
              </span>
              <h3 style={{ fontSize: "21px", fontWeight: 700, margin: "0 0 4px 0", color: "#1d1d1f" }}>
                Pro
              </h3>
              <p style={{ fontSize: "13px", color: "#6e6e73", margin: "0 0 16px 0" }}>
                Full customer discovery toolkit and targeted outbound experiments.
              </p>
              <div className="tabular" style={{ fontSize: "32px", fontWeight: 800, color: "#1d1d1f", marginBottom: "16px", fontVariantNumeric: "tabular-nums" }}>
                {isYearly ? "$65" : "$79"}{" "}
                <span style={{ fontSize: "13.5px", fontWeight: 500, color: "#86868b" }}>
                  / mo {isYearly ? "($780/yr)" : ""}
                </span>
              </div>
            </div>

            <ul
              style={{
                margin: "0 0 24px 0",
                padding: 0,
                listStyle: "none",
                display: "flex",
                flexDirection: "column",
                gap: "9px",
                flex: 1,
              }}
            >
              {[
                "500 Validation Credits / month",
                "Unlimited Active Projects",
                "Targeted B2B Outreach Generator",
                "Prospect List & Reply Sentiment Tracking",
                "Multi-Branch Pivot Modeling",
                "Structured Evidence Export Reports",
              ].map((feat, i) => (
                <li key={i} style={{ display: "flex", alignItems: "center", gap: "9px", fontSize: "13px" }}>
                  <Check size={15} color="#0071e3" style={{ flexShrink: 0 }} />
                  <strong style={{ fontWeight: 600 }}>{feat}</strong>
                </li>
              ))}
            </ul>

            <button
              type="button"
              onClick={() => onSelectPlan("pro")}
              className="apple-btn-primary"
              style={{ width: "100%", minHeight: "42px", fontSize: "14px" }}
            >
              <span>Get Started with Pro</span>
              <ArrowRight size={14} />
            </button>
          </div>

          {/* Team Tier */}
          <div
            className="apple-glass-card"
            style={{
              padding: "clamp(24px, 3.5vw, 30px) clamp(18px, 2.5vw, 24px)",
              display: "flex",
              flexDirection: "column",
              background: "rgba(255, 255, 255, 0.8)",
            }}
          >
            <div>
              <span className="apple-pill-badge apple-pill-neutral" style={{ marginBottom: "12px" }}>
                Higher Capacity
              </span>
              <h3 style={{ fontSize: "21px", fontWeight: 700, margin: "0 0 4px 0", color: "#1d1d1f" }}>
                Team
              </h3>
              <p style={{ fontSize: "13px", color: "#6e6e73", margin: "0 0 16px 0" }}>
                A shared Team workspace with more daily validation capacity.
              </p>
              <div className="tabular" style={{ fontSize: "32px", fontWeight: 800, color: "#1d1d1f", marginBottom: "16px", fontVariantNumeric: "tabular-nums" }}>
                {isYearly ? "$160" : "$199"}{" "}
                <span style={{ fontSize: "13.5px", fontWeight: 500, color: "#86868b" }}>
                  / mo {isYearly ? "($1,920/yr)" : ""}
                </span>
              </div>
            </div>

            <ul
              style={{
                margin: "0 0 24px 0",
                padding: 0,
                listStyle: "none",
                display: "flex",
                flexDirection: "column",
                gap: "9px",
                flex: 1,
              }}
            >
              {[
                "2,500 validation credits / day",
                "Everything in Pro",
                "Multi-seat Team workspace with member invitations",
                "Outreach campaign email dispatch",
                "Prospect qualification and reply tracking",
                "Hosted validation pages and experiments",
                "Evidence ledger and decision records",
              ].map((feat, i) => (
                <li key={i} style={{ display: "flex", alignItems: "center", gap: "9px", fontSize: "13px" }}>
                  <Check size={15} color="#34c759" style={{ flexShrink: 0 }} />
                  <span>{feat}</span>
                </li>
              ))}
            </ul>

            <button
              type="button"
              onClick={() => onSelectPlan("team")}
              className="apple-btn-secondary"
              style={{ width: "100%", minHeight: "42px" }}
            >
              Select Team
            </button>
          </div>
        </div>

        {/* Risk-reversal Guarantee Badge */}
        <div
          style={{
            marginTop: "36px",
            textAlign: "center",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "8px",
          }}
        >
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              padding: "6px 16px",
              borderRadius: "980px",
              background: "rgba(52, 199, 89, 0.1)",
              border: "1px solid rgba(52, 199, 89, 0.25)",
              color: "#28a745",
              fontSize: "13px",
              fontWeight: 600,
            }}
          >
            <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
              <ShieldCheck size={15} aria-hidden="true" /> Zero-Risk Validation Guarantee
            </span>
          </div>
          <p style={{ fontSize: "13.5px", color: "#6e6e73", maxWidth: "540px", margin: "0 auto", lineHeight: 1.45 }}>
            Invalidate bad assumptions early or prove genuine customer willingness to pay before writing a single line of backend code. Cancel or change plans anytime in one click.
          </p>
        </div>
      </div>
    </section>
  );
};

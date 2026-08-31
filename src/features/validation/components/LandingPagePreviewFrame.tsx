import { Laptop, Smartphone, Sparkles } from "lucide-react";
import { useState } from "react";
import type { ValidationLandingPage } from "../../../domain/experiment";
import { Modal } from "../../../components/ui/Modal";

interface LandingPagePreviewFrameProps {
  page?: ValidationLandingPage;
  targetCustomer?: string;
  headline?: string;
  subheadline?: string;
  audience?: string;
  valueProposition?: string;
  cta?: ValidationLandingPage["cta"];
  pricingSignal?: string;
  trustElements?: string[];
  trustDisclaimerText?: string;
}

export function LandingPagePreviewFrame({
  page,
  targetCustomer,
  headline: propHeadline,
  subheadline: propSubheadline,
  audience: propAudience,
  valueProposition: propValueProp,
  cta: propCta,
  pricingSignal: propPricing,
  trustElements: propTrust,
  trustDisclaimerText: propDisclaimer,
}: LandingPagePreviewFrameProps) {
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [showCtaModal, setShowCtaModal] = useState(false);

  const headline = propHeadline ?? page?.headline ?? "Enter page headline...";
  const subheadline = propSubheadline ?? page?.subheadline ?? "Enter page subheadline...";
  const audience = propAudience ?? page?.audience ?? targetCustomer ?? "Target audience";
  const valueProposition = propValueProp ?? page?.valueProposition ?? "Clear value proposition for early adopters.";
  const cta = propCta ?? page?.cta ?? "Join waitlist";
  const pricingSignal = propPricing ?? page?.pricingSignal;
  const trustElements = propTrust ?? page?.trustElements ?? [];
  const trustDisclaimerText = propDisclaimer ?? page?.trustDisclaimerText;

  const bullets = page?.valuePropBullets && page.valuePropBullets.length > 0
    ? page.valuePropBullets
    : valueProposition.split(".").filter((b) => b.trim().length > 0);

  return (
    <div style={{ background: "var(--surface)", borderRadius: "12px", border: "1px solid var(--line)", overflow: "hidden", display: "flex", flexDirection: "column" }}>
      {/* Frame Header & Device Switcher */}
      <div
        style={{
          padding: "10px 16px",
          background: "var(--surface-muted, rgba(255,255,255,0.03))",
          borderBottom: "1px solid var(--line)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: "8px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <span className="chip" style={{ fontSize: "11px", textTransform: "uppercase", letterSpacing: "0.5px" }}>
            Mock preview
          </span>
          <span style={{ fontSize: "12px", color: "var(--muted)", fontStyle: "italic" }}>
            Preview only
          </span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
          <button
            type="button"
            className={device === "desktop" ? "chip is-active" : "chip"}
            onClick={() => setDevice("desktop")}
            style={{ padding: "4px 10px", fontSize: "12px", cursor: "pointer" }}
          >
            <Laptop size={14} style={{ marginRight: "4px" }} /> Desktop
          </button>
          <button
            type="button"
            className={device === "mobile" ? "chip is-active" : "chip"}
            onClick={() => setDevice("mobile")}
            style={{ padding: "4px 10px", fontSize: "12px", cursor: "pointer" }}
          >
            <Smartphone size={14} style={{ marginRight: "4px" }} /> Mobile
          </button>
        </div>
      </div>

      {/* Frame Preview Viewport Container */}
      <div
        style={{
          padding: "24px 16px",
          display: "flex",
          justifyContent: "center",
          background: "var(--background, #090d16)",
          minHeight: "420px",
        }}
      >
        <div
          style={{
            width: device === "mobile" ? "360px" : "100%",
            maxWidth: "680px",
            background: "var(--surface, #111827)",
            borderRadius: device === "mobile" ? "24px" : "12px",
            border: "1px solid var(--line, #1e293b)",
            boxShadow: "0 12px 32px rgba(0,0,0,0.3)",
            padding: device === "mobile" ? "24px 20px" : "36px 32px",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            transition: "all 0.25s ease",
          }}
        >
          {/* Main Hero Section */}
          <div>
            {/* Header Badge */}
            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "16px" }}>
              <span
                style={{
                  background: "rgba(59, 130, 246, 0.12)",
                  color: "#60a5fa",
                  border: "1px solid rgba(59, 130, 246, 0.3)",
                  borderRadius: "12px",
                  padding: "4px 12px",
                  fontSize: "12px",
                  fontWeight: 600,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "4px",
                }}
              >
                <Sparkles size={12} /> Concept test
              </span>
              {pricingSignal && (
                <span
                  style={{
                    background: "rgba(16, 185, 129, 0.12)",
                    color: "#34d399",
                    border: "1px solid rgba(16, 185, 129, 0.3)",
                    borderRadius: "12px",
                    padding: "4px 12px",
                    fontSize: "12px",
                    fontWeight: 500,
                  }}
                >
                  {pricingSignal}
                </span>
              )}
            </div>

            {/* Headline */}
            <h1
              style={{
                fontSize: device === "mobile" ? "20px" : "26px",
                fontWeight: 800,
                lineHeight: "1.25",
                color: "#f8fafc",
                marginBottom: "12px",
              }}
            >
              {headline}
            </h1>

            {/* Subheadline */}
            <p
              style={{
                fontSize: device === "mobile" ? "13px" : "15px",
                lineHeight: "1.6",
                color: "#94a3b8",
                marginBottom: "24px",
              }}
            >
              {subheadline}
            </p>

            {/* Value Prop Bullets */}
            <div
              style={{
                background: "rgba(255,255,255,0.02)",
                border: "1px solid rgba(255,255,255,0.06)",
                borderRadius: "8px",
                padding: "16px",
                marginBottom: "24px",
              }}
            >
              <h4 style={{ fontSize: "12px", textTransform: "uppercase", color: "#64748b", margin: "0 0 10px 0", letterSpacing: "0.5px" }}>
                Targeting: {audience}
              </h4>
              <ul style={{ margin: 0, paddingLeft: "20px", fontSize: "13px", color: "#cbd5e1" }}>
                {bullets.map((bullet, idx) => (
                  <li key={idx} style={{ marginBottom: "6px" }}>
                    {bullet.trim()}
                  </li>
                ))}
              </ul>
            </div>

            {/* Interactive CTA Form */}
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              <div style={{ display: "flex", gap: "8px", flexDirection: device === "mobile" ? "column" : "row" }}>
                <input
                  type="email"
                  disabled
                  placeholder="name@company.com"
                  style={{
                    flex: 1,
                    padding: "10px 14px",
                    borderRadius: "6px",
                    border: "1px solid var(--line, #334155)",
                    background: "rgba(0,0,0,0.2)",
                    color: "#64748b",
                    fontSize: "13px",
                  }}
                />
                <button
                  type="button"
                  className="primary-action"
                  onClick={() => setShowCtaModal(true)}
                  style={{ padding: "10px 20px", fontSize: "14px", fontWeight: 600, cursor: "pointer", whiteSpace: "nowrap" }}
                >
                  {cta}
                </button>
              </div>

              {trustElements.length > 0 && (
                <div style={{ display: "flex", gap: "12px", justifyContent: "center", flexWrap: "wrap", fontSize: "11.5px", color: "#94a3b8" }}>
                  {trustElements.map((item, idx) => (
                    <span key={idx}>✓ {item}</span>
                  ))}
                </div>
              )}

              {trustDisclaimerText ? (
                <p style={{ fontSize: "11px", color: "#64748b", margin: "4px 0 0 0", textAlign: "center" }}>
                  {trustDisclaimerText}
                </p>
              ) : (
                <p style={{ fontSize: "11px", color: "#64748b", margin: "4px 0 0 0", textAlign: "center" }}>
                  Analyzr Concept Validation: Evaluating early market interest prior to release.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* CTA Trigger Preview Overlay Modal */}
      {showCtaModal && (
        <Modal
          isOpen={showCtaModal}
          title="CTA preview"
          onClose={() => setShowCtaModal(false)}
          maxWidth="420px"
        >
          <p style={{ fontSize: "13px", color: "var(--muted)", margin: "0 0 16px 0" }}>
            Clicking <strong>"{cta}"</strong> records a conversion signal.
          </p>
          <div style={{ background: "var(--surface-subtle)", padding: "12px", borderRadius: "8px", fontSize: "12px", margin: "0 0 16px 0", border: "1px solid var(--line)" }}>
            <strong>Pricing:</strong> {pricingSignal || "N/A"}<br />
            <strong>CTA:</strong> {cta}
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <button type="button" className="primary-action" onClick={() => setShowCtaModal(false)}>
              Close preview
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

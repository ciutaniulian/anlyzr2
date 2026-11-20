import { Check, Laptop, Smartphone, Sparkles } from "lucide-react";
import { useState } from "react";
import { Modal } from "../../../components/ui/Modal";
import type { ValidationLandingPage } from "../../../domain/experiment";
import { resolveAudienceLabel } from "../../../domain/audience";
import "../../public/components/landingCinematic.css";
import { ARCHETYPES, type CampaignVariant } from "../landingPageContextEngine";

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
  variant?: CampaignVariant;
  onOpenContextModal?: () => void;
}

export function LandingPagePreviewFrame({
  page,
  targetCustomer,
  headline: propHeadline,
  subheadline: propSubheadline,
  audience: propAudience,
  valueProposition: propValueProposition,
  cta: propCta,
  pricingSignal: propPricing,
  trustElements: propTrust,
  trustDisclaimerText: propDisclaimer,
  variant: propVariant,
  onOpenContextModal,
}: LandingPagePreviewFrameProps) {
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [showCtaModal, setShowCtaModal] = useState(false);
  const headline = propHeadline ?? page?.headline ?? "Enter a specific outcome headline";
  const subheadline = propSubheadline ?? page?.subheadline ?? "Explain what changes and who it is for.";
  const audience = resolveAudienceLabel({ audience: propAudience ?? page?.audience, targetCustomer });
  const valueProposition = propValueProposition ?? page?.valueProposition ?? "Describe the proposed value in concrete terms.";
  const cta = propCta ?? page?.cta ?? "Join waitlist";
  const pricingSignal = propPricing ?? page?.pricingSignal;
  const trustElements = propTrust ?? page?.trustElements ?? [];
  const trustDisclaimerText = propDisclaimer ?? page?.trustDisclaimerText;
  const bullets = page?.valuePropBullets?.length ? page.valuePropBullets : [valueProposition];

  // Resolve variant archetype
  const resolvedVariant: CampaignVariant =
    propVariant ||
    (/discovery|consult|audit|retainer|advisory/i.test(cta + " " + headline)
      ? "service"
      : /marketplace|bidding|exchange|contractors/i.test(headline + " " + valueProposition)
      ? "marketplace"
      : /roommate|fitness|habit|routine|student|consumer/i.test(headline + " " + audience)
      ? "consumer"
      : "b2b");

  const archetype = ARCHETYPES[resolvedVariant] || ARCHETYPES.b2b;

  return (
    <div className="landing-preview-frame">
      <div className="landing-preview-toolbar">
        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <span className={`status ${page?.state === "published" ? "status-strong" : "status-weak"}`}>
            {page?.state === "published" ? "Live page" : page?.state === "published_mock" ? "Demo content" : "Draft preview"}
          </span>
          <span
            style={{
              fontSize: "11px",
              fontWeight: 700,
              padding: "2px 8px",
              borderRadius: "999px",
              background: `color-mix(in srgb, ${archetype.color} 14%, transparent)`,
              color: archetype.color,
            }}
          >
            {archetype.name}
          </span>
          <small>Uses the same campaign structure as the hosted page</small>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
          {onOpenContextModal && (
            <button
              type="button"
              className="landing-preview-dictate-btn"
              onClick={onOpenContextModal}
              aria-label="Open Context Window to dictate look and feel"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "5px",
                padding: "5px 12px",
                borderRadius: "8px",
                background: "linear-gradient(135deg, #1769e8 0%, #16a34a 100%)",
                color: "#ffffff",
                border: "none",
                fontSize: "11px",
                fontWeight: 700,
                cursor: "pointer",
                boxShadow: "0 2px 8px rgba(0,0,0,0.15)",
                transition: "transform 150ms ease",
              }}
            >
              <Sparkles size={13} />
              Dictate Look (Context Window)
            </button>
          )}

          <div role="group" aria-label="Preview device">
            <button type="button" aria-pressed={device === "desktop"} onClick={() => setDevice("desktop")}>
              <Laptop size={15} /> Desktop
            </button>
            <button type="button" aria-pressed={device === "mobile"} onClick={() => setDevice("mobile")}>
              <Smartphone size={15} /> Mobile
            </button>
          </div>
        </div>
      </div>

      <div className="landing-preview-stage">
        <div className={`landing-preview-site landing-preview-site--${device} campaign-page--${resolvedVariant}`}>
          <header>
            <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <div style={{ width: "8px", height: "8px", borderRadius: "50%", background: archetype.color }} />
              <strong>{page?.slug || "your-campaign"}</strong>
            </div>
            {pricingSignal && <span>{pricingSignal}</span>}
          </header>

          <main style={{ background: `linear-gradient(180deg, #fbfcfe 0%, var(--campaign-wash, #f5f8ff) 100%)` }}>
            <div className="landing-preview-audience" style={{ color: archetype.color }}>
              For {audience}
            </div>
            <h1 style={{ wordBreak: "keep-all", overflowWrap: "normal", hyphens: "none" }}>{headline}</h1>
            <p>{subheadline}</p>

            <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap", marginTop: "1.2rem" }}>
              <button
                type="button"
                onClick={() => setShowCtaModal(true)}
                style={{
                  background: archetype.color,
                  boxShadow: `0 8px 20px color-mix(in srgb, ${archetype.color} 25%, transparent)`,
                }}
              >
                {cta} →
              </button>
              {pricingSignal && (
                <span style={{ fontSize: "11px", fontWeight: 650, color: "var(--ink, #101a2b)" }}>
                  {pricingSignal}
                </span>
              )}
            </div>

            {/* Mini Scenario Film Stage Preview */}
            <div
              style={{
                marginTop: "1.5rem",
                borderRadius: "10px",
                background: archetype.nightColor,
                color: "#ecf4ff",
                padding: "1rem",
                display: "grid",
                gap: "8px",
                boxShadow: "0 10px 25px rgba(0,0,0,0.18)",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "10px", opacity: 0.75 }}>
                <span>SCENARIO PLAYBACK</span>
                <span style={{ textTransform: "uppercase", letterSpacing: "0.06em", color: archetype.color }}>● LIVE</span>
              </div>
              <strong style={{ fontSize: "12px", color: "#ffffff", lineHeight: 1.35 }}>
                {headline}
              </strong>
              <div style={{ display: "flex", gap: "6px", borderTop: "1px solid rgba(255,255,255,0.1)", paddingTop: "6px", marginTop: "4px" }}>
                {archetype.narrativeStages.map((stage, idx) => (
                  <span
                    key={stage}
                    style={{
                      fontSize: "9px",
                      opacity: idx === 0 ? 1 : 0.6,
                      fontWeight: 650,
                      borderBottom: idx === 0 ? `2px solid ${archetype.color}` : "none",
                      paddingBottom: "2px",
                    }}
                  >
                    {stage}
                  </span>
                ))}
              </div>
            </div>
          </main>

          <section>
            <h2>{valueProposition}</h2>
            <div>
              {bullets.map((bullet) => (
                <span key={bullet}>
                  <Check size={13} style={{ color: archetype.color }} /> {bullet}
                </span>
              ))}
            </div>
          </section>

          {trustElements.length > 0 && (
            <footer>
              {trustElements.map((item) => (
                <span key={item} style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                  <Check size={11} aria-hidden="true" /> {item}
                </span>
              ))}
            </footer>
          )}

          {trustDisclaimerText && <p className="landing-preview-disclaimer">{trustDisclaimerText}</p>}
        </div>
      </div>

      {showCtaModal && (
        <Modal
          isOpen={showCtaModal}
          onClose={() => setShowCtaModal(false)}
          title={cta}
          subtitle="Preview only — no response will be recorded."
          maxWidth="420px"
        >
          <div style={{ display: "grid", gap: "12px" }}>
            <label style={{ display: "grid", gap: "6px", fontSize: "12px", fontWeight: 600 }}>
              Work email
              <input
                disabled
                placeholder="you@company.com"
                style={{ minHeight: "42px", border: "1px solid var(--line)", borderRadius: "8px", padding: "0 12px" }}
              />
            </label>
            <button type="button" className="apple-btn-primary" onClick={() => setShowCtaModal(false)}>
              Close preview
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

import { ArrowRight, CheckCircle2, Globe, Loader2, ShieldCheck, Sparkles, UserCheck } from "lucide-react";
import { useEffect, useState } from "react";
import type { IPublicValidationService, PublicCtaSubmissionPayload, PublicValidationPageDto } from "../../services/contracts";
import { activePublicValidationService } from "../../services/serviceFactory";
import { Modal } from "../../components/ui/Modal";

interface PublicValidationPageProps {
  slug: string;
  service?: IPublicValidationService;
  isPreview?: boolean;
  onNavigate: (path: string) => void;
}

export function PublicValidationPage({
  slug,
  service = activePublicValidationService,
  isPreview,
  onNavigate,
}: PublicValidationPageProps) {
  const [data, setData] = useState<PublicValidationPageDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [hasTrackedView, setHasTrackedView] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isPreviewMode =
    isPreview ?? (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("preview") === "true");

  useEffect(() => {
    let isCancelled = false;
    setIsLoading(true);
    service
      .getPage(slug)
      .then((result) => {
        if (!isCancelled) {
          setData(result);
          setIsLoading(false);
        }
      })
      .catch(() => {
        if (!isCancelled) {
          setData(null);
          setIsLoading(false);
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [slug, service]);

  useEffect(() => {
    if (data && !hasTrackedView) {
      setHasTrackedView(true);
      void service.recordPageView(slug);
    }
  }, [data, hasTrackedView, service, slug]);

  if (isLoading) {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#fbfbfd",
        }}
      >
        <Loader2 className="spin" size={28} color="#0071e3" />
      </div>
    );
  }

  if (!data) {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding: "24px",
          background: "#fbfbfd",
          fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Segoe UI', Roboto, sans-serif",
        }}
      >
        <div
          style={{
            maxWidth: "440px",
            textAlign: "center",
            padding: "36px",
            background: "#ffffff",
            borderRadius: "18px",
            border: "1px solid rgba(0,0,0,0.08)",
            boxShadow: "0 10px 30px rgba(0,0,0,0.04)",
          }}
        >
          <Globe size={36} color="#86868b" style={{ margin: "0 auto 16px auto" }} />
          <h1 style={{ fontSize: "20px", fontWeight: 700, margin: "0 0 8px 0", color: "#1d1d1f" }}>
            Validation page not found
          </h1>
          <p style={{ fontSize: "14px", color: "#86868b", lineHeight: 1.5, margin: "0 0 20px 0" }}>
            The validation URL <code>/v/{slug}</code> is not currently published in this workspace.
          </p>
          <button
            type="button"
            onClick={() => onNavigate("/projects")}
            style={{
              padding: "10px 20px",
              borderRadius: "980px",
              background: "#0071e3",
              color: "#ffffff",
              border: "none",
              fontWeight: 600,
              fontSize: "13.5px",
              cursor: "pointer",
            }}
          >
            Back to Workspace
          </button>
        </div>
      </div>
    );
  }

  const matchedPage = data.page;

  async function handleCtaSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim() || !data || isSubmitting) return;

    setIsSubmitting(true);
    try {
      const payload: PublicCtaSubmissionPayload = {
        email: email.trim(),
        name: name.trim() || undefined,
        action: matchedPage.cta,
      };
      await service.submitCta(slug, payload);
      setSubmitted(true);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "#ffffff",
        color: "#1d1d1f",
        fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'SF Pro Text', 'Segoe UI', Roboto, sans-serif",
        display: "flex",
        flexDirection: "column",
      }}
    >
      {/* Top Banner indicating public validation preview (rendered ONLY in preview mode) */}
      {isPreviewMode && (
        <div
          style={{
            background: "#1d1d1f",
            color: "rgba(255, 255, 255, 0.8)",
            padding: "8px 20px",
            fontSize: "12px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "10px",
          }}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
            <Sparkles size={13} color="#0071e3" />
            <strong>Analyzr Public Validation Preview</strong> · Live visitor simulation active
          </span>
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <span style={{ opacity: 0.7 }}>
              Visitors: <strong>{matchedPage.visitorCount || 1}</strong> · Signups: <strong>{matchedPage.signupCount || 0}</strong>
            </span>
            <button
              type="button"
              onClick={() => onNavigate("/projects")}
              style={{
                background: "rgba(255, 255, 255, 0.15)",
                color: "#ffffff",
                border: "none",
                padding: "3px 10px",
                borderRadius: "4px",
                fontSize: "11px",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Open in Workspace &rarr;
            </button>
          </div>
        </div>
      )}

      {/* Hero Section */}
      <main style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "64px 24px 80px 24px" }}>
        <div style={{ maxWidth: "720px", width: "100%", textAlign: "center" }}>
          {/* Audience Pill */}
          <div style={{ marginBottom: "20px" }}>
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                padding: "4px 14px",
                borderRadius: "980px",
                background: "rgba(0, 113, 227, 0.08)",
                color: "#0071e3",
                fontSize: "12.5px",
                fontWeight: 600,
                letterSpacing: "0.2px",
              }}
            >
              <UserCheck size={13} /> {matchedPage.audience || data.targetCustomer}
            </span>
          </div>

          {/* Main Headline */}
          <h1
            style={{
              fontSize: "clamp(32px, 5vw, 48px)",
              fontWeight: 800,
              lineHeight: 1.15,
              letterSpacing: "-0.8px",
              margin: "0 0 16px 0",
              color: "#1d1d1f",
            }}
          >
            {matchedPage.headline}
          </h1>

          {/* Subheadline */}
          <p
            style={{
              fontSize: "clamp(16px, 2.5vw, 20px)",
              lineHeight: 1.45,
              color: "#6e6e73",
              margin: "0 0 28px 0",
              fontWeight: 400,
            }}
          >
            {matchedPage.subheadline}
          </p>

          {/* Value Proposition Card */}
          <div
            style={{
              background: "#f5f5f7",
              borderRadius: "16px",
              padding: "20px 24px",
              marginBottom: "32px",
              textAlign: "left",
              border: "1px solid rgba(0,0,0,0.06)",
            }}
          >
            <strong style={{ fontSize: "14px", color: "#1d1d1f", display: "block", marginBottom: "6px" }}>
              Core Value Proposition
            </strong>
            <p style={{ fontSize: "14px", color: "#424245", margin: "0 0 12px 0", lineHeight: 1.5 }}>
              {matchedPage.valueProposition}
            </p>
            {matchedPage.valuePropBullets && matchedPage.valuePropBullets.length > 0 && (
              <ul style={{ margin: 0, paddingLeft: "20px", fontSize: "13.5px", color: "#424245", lineHeight: 1.6 }}>
                {matchedPage.valuePropBullets.map((bullet, idx) => (
                  <li key={idx}>{bullet}</li>
                ))}
              </ul>
            )}
          </div>

          {/* Pricing Signal (if provided) */}
          {matchedPage.pricingSignal && (
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                background: "rgba(52, 199, 89, 0.1)",
                color: "#248a3d",
                padding: "6px 16px",
                borderRadius: "980px",
                fontSize: "13px",
                fontWeight: 700,
                marginBottom: "28px",
              }}
            >
              <span>{matchedPage.pricingSignal}</span>
            </div>
          )}

          {/* Main CTA Section */}
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "12px" }}>
            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "8px",
                padding: "16px 36px",
                borderRadius: "980px",
                background: "#0071e3",
                color: "#ffffff",
                fontSize: "17px",
                fontWeight: 700,
                border: "none",
                cursor: "pointer",
                boxShadow: "0 4px 18px rgba(0, 113, 227, 0.3)",
                transition: "transform 0.15s ease",
              }}
            >
              {matchedPage.cta} <ArrowRight size={18} />
            </button>

            {/* Trust Elements */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "16px",
                flexWrap: "wrap",
                fontSize: "12px",
                color: "#86868b",
                marginTop: "12px",
              }}
            >
              {matchedPage.trustElements.map((trust, idx) => (
                <span key={idx} style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                  <CheckCircle2 size={13} color="#34c759" /> {trust}
                </span>
              ))}
            </div>

            {/* Trust Disclaimer Text */}
            {matchedPage.trustDisclaimerText && (
              <p style={{ fontSize: "11.5px", color: "#a1a1a6", margin: "16px 0 0 0", maxWidth: "480px" }}>
                {matchedPage.trustDisclaimerText}
              </p>
            )}
          </div>
        </div>
      </main>

      {/* Submission Modal */}
      {isModalOpen && (
        <Modal
          isOpen={isModalOpen}
          onClose={() => {
            setIsModalOpen(false);
            setSubmitted(false);
          }}
          maxWidth="460px"
          hideHeader
          ariaLabel="Waitlist and CTA submission dialog"
        >
          {submitted ? (
            <div style={{ textAlign: "center", padding: "16px 4px" }}>
              <div
                style={{
                  width: "48px",
                  height: "48px",
                  borderRadius: "50%",
                  background: "rgba(52, 199, 89, 0.15)",
                  color: "#34c759",
                  display: "grid",
                  placeItems: "center",
                  margin: "0 auto 16px auto",
                }}
              >
                <ShieldCheck size={26} />
              </div>
              <h2 style={{ fontSize: "20px", fontWeight: 800, margin: "0 0 8px 0" }}>
                You're on the list!
              </h2>
              <p style={{ fontSize: "13.5px", color: "#6e6e73", lineHeight: 1.5, margin: "0 0 20px 0" }}>
                Thank you for helping validate <strong>{data.projectName}</strong>. We've recorded your signal and will follow up with early access.
              </p>
              <button
                type="button"
                className="primary-action"
                onClick={() => {
                  setIsModalOpen(false);
                  setSubmitted(false);
                }}
                style={{
                  width: "100%",
                  padding: "11px",
                  fontSize: "14px",
                }}
              >
                Done
              </button>
            </div>
          ) : (
            <div>
              <h2 style={{ fontSize: "19px", fontWeight: 800, margin: "0 0 6px 0", color: "#1d1d1f" }}>
                {matchedPage.cta}
              </h2>
              <p style={{ fontSize: "13px", color: "#86868b", margin: "0 0 20px 0", lineHeight: 1.45 }}>
                Leave your details to get early updates and participate in the private release.
              </p>

              <form onSubmit={handleCtaSubmit} style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", fontWeight: 600 }}>
                  <span>Name (Optional)</span>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Jane Doe"
                    style={{
                      padding: "10px 12px",
                      borderRadius: "8px",
                      border: "1px solid rgba(0,0,0,0.12)",
                      fontSize: "13.5px",
                    }}
                  />
                </label>

                <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", fontWeight: 600 }}>
                  <span>Work Email</span>
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="jane@company.com"
                    style={{
                      padding: "10px 12px",
                      borderRadius: "8px",
                      border: "1px solid rgba(0,0,0,0.12)",
                      fontSize: "13.5px",
                    }}
                  />
                </label>

                <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", marginTop: "10px" }}>
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    style={{
                      padding: "9px 16px",
                      borderRadius: "8px",
                      background: "#f5f5f7",
                      color: "#1d1d1f",
                      border: "none",
                      fontWeight: 600,
                      fontSize: "13px",
                      cursor: "pointer",
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="primary-action"
                    disabled={isSubmitting || !email.trim()}
                    style={{
                      padding: "9px 20px",
                      fontSize: "13px",
                    }}
                  >
                    {isSubmitting ? "Submitting..." : "Confirm"}
                  </button>
                </div>
              </form>
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}

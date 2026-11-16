import React, { useState } from "react";
import { Sparkles } from "lucide-react";
import { Modal } from "../../../components/ui/Modal";

interface PublicFooterProps {
  onNavigate: (path: string) => void;
}

type LegalDocType = "privacy" | "terms" | "isolation" | "boundary" | null;

export const PublicFooter: React.FC<PublicFooterProps> = ({ onNavigate }) => {
  const [activeLegalModal, setActiveLegalModal] = useState<LegalDocType>(null);

  function scrollToSection(id: string) {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth" });
    }
  }

  const legalDocs: Record<NonNullable<LegalDocType>, { title: string; subtitle: string; content: React.ReactNode }> = {
    privacy: {
      title: "Privacy Policy",
      subtitle: "Tenant isolation & customer privacy commitments",
      content: (
        <div style={{ display: "flex", flexDirection: "column", gap: "14px", lineHeight: 1.6, color: "#1d1d1f" }}>
          <p>
            Anlyzr is built from the ground up for high-stakes enterprise and startup hypothesis validation. Your venture ideas, validation experiments, and business plans remain strictly confidential.
          </p>
          <div>
            <strong>1. Tenant Isolation</strong>
            <p style={{ margin: "4px 0 0", color: "#6e6e73" }}>
              Every workspace operates within an isolated tenant partition. Customer evidence records, customer interview quotes, and validation scores are accessible only to authorized workspace members.
            </p>
          </div>
          <div>
            <strong>2. AI Privacy & Model Firewall</strong>
            <p style={{ margin: "4px 0 0", color: "#6e6e73" }}>
              Your private hypotheses, financial metrics, and customer transcripts are never used to train public or proprietary foundation models. External research calls strictly search public web signals without exposing private venture identifiers.
            </p>
          </div>
          <div>
            <strong>3. Public Page Telemetry</strong>
            <p style={{ margin: "4px 0 0", color: "#6e6e73" }}>
              Public validation pages (/v/:slug) track aggregated visitor views, CTA clicks, and waitlist opt-ins. All telemetry is anonymized and aggregated into statistical conversion rates.
            </p>
          </div>
        </div>
      ),
    },
    terms: {
      title: "Terms of Service",
      subtitle: "Workspace licensing, service levels, and data ownership",
      content: (
        <div style={{ display: "flex", flexDirection: "column", gap: "14px", lineHeight: 1.6, color: "#1d1d1f" }}>
          <p>
            Welcome to Anlyzr. By using our validation OS, you agree to these clear and transparent operating terms.
          </p>
          <div>
            <strong>1. Validation Decision Support</strong>
            <p style={{ margin: "4px 0 0", color: "#6e6e73" }}>
              Anlyzr provides empirical decision guidance (Build, Pivot, or Stop recommendations) grounded in logged evidence and Bayesian statistical models. Recommendations are probabilistic decision aids.
            </p>
          </div>
          <div>
            <strong>2. Data Ownership & Full Export</strong>
            <p style={{ margin: "4px 0 0", color: "#6e6e73" }}>
              Founders and teams retain 100% ownership of all created hypotheses, evidence records, interview transcripts, and investor dossiers. You can export complete dossiers at any time via markdown, CSV, or MCP JSON-RPC.
            </p>
          </div>
          <div>
            <strong>3. Billing & Flexible Cancellation</strong>
            <p style={{ margin: "4px 0 0", color: "#6e6e73" }}>
              Paid tiers (Builder, Pro, Team) are billed monthly or annually. You can upgrade, downgrade, or cancel at any moment through the self-serve billing portal with immediate confirmation.
            </p>
          </div>
        </div>
      ),
    },
    isolation: {
      title: "Customer Isolation Guarantee",
      subtitle: "Architectural boundaries and cryptographic integrity",
      content: (
        <div style={{ display: "flex", flexDirection: "column", gap: "14px", lineHeight: 1.6, color: "#1d1d1f" }}>
          <p>
            We enforce defense-in-depth isolation across all layers of the Anlyzr architecture:
          </p>
          <div>
            <strong>1. Row-Level & Tenant Guardrails</strong>
            <p style={{ margin: "4px 0 0", color: "#6e6e73" }}>
              Every persistent entity (projects, hypotheses, evidence, audit logs) carries authenticated tenant identifiers enforced by backend service layer authorization before query execution.
            </p>
          </div>
          <div>
            <strong>2. Cloud MCP Scoped Tokens</strong>
            <p style={{ margin: "4px 0 0", color: "#6e6e73" }}>
              Remote agent connections via Cloud MCP SSE/HTTP use SHA-256 hashed, revocable tokens scoped strictly to your projects. API keys are never logged in cleartext or query parameters.
            </p>
          </div>
          <div>
            <strong>3. Immutable Audit Trails</strong>
            <p style={{ margin: "4px 0 0", color: "#6e6e73" }}>
              Every evidence addition, hypothesis status transition, and pivot branch creation writes an immutable audit record with user provenance and timestamp.
            </p>
          </div>
        </div>
      ),
    },
    boundary: {
      title: "Strict Unauthenticated Boundary",
      subtitle: "Zero server storage until account creation",
      content: (
        <div style={{ display: "flex", flexDirection: "column", gap: "14px", lineHeight: 1.6, color: "#1d1d1f" }}>
          <p>
            Anlyzr lets founders test idea hypotheses on the public landing page before creating an account.
          </p>
          <div>
            <strong>1. Pure Client-Side Draft Storage</strong>
            <p style={{ margin: "4px 0 0", color: "#6e6e73" }}>
              Unauthenticated draft ideas typed into the hero teaser or project creator form live strictly in browser localStorage and sessionStorage. No backend records or drafts are persisted without authentication.
            </p>
          </div>
          <div>
            <strong>2. Fail-Closed Mutation Protection</strong>
            <p style={{ margin: "4px 0 0", color: "#6e6e73" }}>
              Any attempt to mutate protected workspace entities, trigger external research, or publish validation pages without an active authenticated session fails closed immediately.
            </p>
          </div>
          <div>
            <strong>3. Seamless Draft Migration</strong>
            <p style={{ margin: "4px 0 0", color: "#6e6e73" }}>
              Upon registration, your browser draft is securely transferred into your freshly created tenant workspace, seamlessly converting your sandbox hypothesis into a permanent project.
            </p>
          </div>
        </div>
      ),
    },
  };

  return (
    <footer
      style={{
        borderTop: "1px solid rgba(0, 0, 0, 0.08)",
        background: "rgba(255, 255, 255, 0.8)",
        padding: "clamp(40px, 6vw, 56px) clamp(14px, 3.5vw, 24px) max(36px, env(safe-area-inset-bottom))",
        fontSize: "13px",
        color: "#6e6e73",
      }}
      role="contentinfo"
    >
      <div style={{ maxWidth: "1200px", margin: "0 auto" }}>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 160px), 1fr))",
            gap: "clamp(24px, 4vw, 36px)",
            marginBottom: "48px",
          }}
        >
          {/* Brand & Thesis */}
          <div style={{ maxWidth: "280px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "12px" }}>
              <div
                style={{
                  width: "26px",
                  height: "26px",
                  borderRadius: "7px",
                  background: "linear-gradient(135deg, #0071e3 0%, #af52de 100%)",
                  color: "#ffffff",
                  display: "grid",
                  placeItems: "center",
                  fontWeight: 700,
                  fontSize: "13px",
                }}
              >
                A
              </div>
              <strong style={{ fontSize: "16px", color: "#1d1d1f", letterSpacing: "-0.02em" }}>
                Anlyzr
              </strong>
            </div>
            <p style={{ margin: 0, fontSize: "12.5px", lineHeight: 1.55 }}>
              The evidence-first operating system designed to validate business hypotheses before
              founders spend capital writing code.
            </p>
          </div>

          {/* Methodology */}
          <div>
            <h4
              style={{
                fontSize: "12px",
                fontWeight: 700,
                textTransform: "uppercase",
                letterSpacing: "0.06em",
                color: "#1d1d1f",
                margin: "0 0 14px 0",
              }}
            >
              Methodology
            </h4>
            <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: "8px" }}>
              <li>
                <button
                  type="button"
                  onClick={() => scrollToSection("problem-framing")}
                  className="apple-btn-text"
                  style={{ padding: 0, fontSize: "12.5px" }}
                >
                  The Builder's Trap
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => scrollToSection("operating-loop")}
                  className="apple-btn-text"
                  style={{ padding: 0, fontSize: "12.5px" }}
                >
                  5-Step Operating Loop
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => scrollToSection("evidence-vs-ai")}
                  className="apple-btn-text"
                  style={{ padding: 0, fontSize: "12.5px" }}
                >
                  Evidence vs. AI Opinions
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => scrollToSection("operating-loop")}
                  className="apple-btn-text"
                  style={{ padding: 0, fontSize: "12.5px" }}
                >
                  Hypothesis Falsification
                </button>
              </li>
            </ul>
          </div>

          {/* Product */}
          <div>
            <h4
              style={{
                fontSize: "12px",
                fontWeight: 700,
                textTransform: "uppercase",
                letterSpacing: "0.06em",
                color: "#1d1d1f",
                margin: "0 0 14px 0",
              }}
            >
              Product
            </h4>
            <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: "8px" }}>
              <li>
                <button
                  type="button"
                  onClick={() => scrollToSection("product-preview")}
                  className="apple-btn-text"
                  style={{ padding: 0, fontSize: "12.5px" }}
                >
                  Interactive Workspace Demo
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => scrollToSection("methods")}
                  className="apple-btn-text"
                  style={{ padding: 0, fontSize: "12.5px" }}
                >
                  Validation Channels
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => scrollToSection("pricing")}
                  className="apple-btn-text"
                  style={{ padding: 0, fontSize: "12.5px" }}
                >
                  Plans & Pricing
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate("/projects")}
                  className="apple-btn-text"
                  style={{ padding: 0, fontSize: "12.5px" }}
                >
                  New Venture Setup
                </button>
              </li>
            </ul>
          </div>

          {/* Legal & Trust */}
          <div>
            <h4
              style={{
                fontSize: "12px",
                fontWeight: 700,
                textTransform: "uppercase",
                letterSpacing: "0.06em",
                color: "#1d1d1f",
                margin: "0 0 14px 0",
              }}
            >
              Security & Legal
            </h4>
            <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: "8px" }}>
              <li>
                <button
                  type="button"
                  onClick={() => setActiveLegalModal("privacy")}
                  className="apple-btn-text"
                  style={{ padding: 0, fontSize: "12.5px", textAlign: "left" }}
                >
                  Privacy Policy
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setActiveLegalModal("terms")}
                  className="apple-btn-text"
                  style={{ padding: 0, fontSize: "12.5px", textAlign: "left" }}
                >
                  Terms of Service
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setActiveLegalModal("isolation")}
                  className="apple-btn-text"
                  style={{ padding: 0, fontSize: "12.5px", textAlign: "left" }}
                >
                  Customer Isolation Guarantee
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setActiveLegalModal("boundary")}
                  className="apple-btn-text"
                  style={{ padding: 0, fontSize: "12.5px", textAlign: "left" }}
                >
                  Strict Unauthenticated Boundary
                </button>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Strip */}
        <div
          style={{
            paddingTop: "24px",
            borderTop: "1px solid rgba(0, 0, 0, 0.06)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: "12px",
            fontSize: "12px",
            color: "#86868b",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <Sparkles size={14} color="#0071e3" />
            <span>Anlyzr — Grounded Business Validation Operating System</span>
          </div>
          <div>
            © {new Date().getFullYear()} Anlyzr Inc. All rights reserved. Crafted for founders who build with evidence.
          </div>
        </div>
      </div>

      {activeLegalModal && legalDocs[activeLegalModal] && (
        <Modal
          isOpen={true}
          title={legalDocs[activeLegalModal].title}
          subtitle={legalDocs[activeLegalModal].subtitle}
          onClose={() => setActiveLegalModal(null)}
          maxWidth="560px"
        >
          <div style={{ padding: "8px 0 16px" }}>
            {legalDocs[activeLegalModal].content}
            <div style={{ marginTop: "24px", display: "flex", justifyContent: "flex-end" }}>
              <button
                type="button"
                className="apple-btn-primary"
                onClick={() => setActiveLegalModal(null)}
                style={{ padding: "8px 20px", fontSize: "14px" }}
              >
                Close
              </button>
            </div>
          </div>
        </Modal>
      )}
    </footer>
  );
};

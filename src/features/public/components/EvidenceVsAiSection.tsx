import { Bot, CheckCircle2, Database, Sparkles, XCircle } from "lucide-react";

export const EvidenceVsAiSection: React.FC = () => {
  return (
    <section
      id="evidence-vs-ai"
      style={{
        padding: "clamp(48px, 7vw, 80px) clamp(14px, 3.5vw, 24px)",
        background: "rgba(255, 255, 255, 0.6)",
        borderTop: "1px solid rgba(0, 0, 0, 0.06)",
        borderBottom: "1px solid rgba(0, 0, 0, 0.06)",
      }}
      aria-labelledby="evidence-vs-ai-heading"
    >
      <div style={{ maxWidth: "1200px", margin: "0 auto" }}>
        <div style={{ textAlign: "center", marginBottom: "48px" }}>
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
            Critical Architectural Principle
          </span>
          <h2
            id="evidence-vs-ai-heading"
            style={{
              fontSize: "clamp(26px, 4vw, 40px)",
              fontWeight: 800,
              color: "#1d1d1f",
              letterSpacing: "-0.02em",
              margin: "0 0 14px 0",
            }}
          >
            Real Market Evidence Outranks AI Opinions
          </h2>
          <p
            style={{
              fontSize: "clamp(15px, 2vw, 16.5px)",
              color: "#6e6e73",
              maxWidth: "680px",
              margin: "0 auto",
              lineHeight: 1.5,
            }}
          >
            Large Language Models are sycophantic by design. Asking an AI "Is my idea good?" produces
            polite encouragement, not customer demand.
          </p>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))",
            gap: "24px",
          }}
        >
          {/* AI Hallucination Flaw */}
          <div
            className="apple-glass-card"
            style={{
              padding: "clamp(20px, 4vw, 32px)",
              background: "rgba(255, 255, 255, 0.8)",
              border: "1px solid rgba(255, 59, 48, 0.18)",
              display: "flex",
              flexDirection: "column",
              gap: "18px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <div
                style={{
                  width: "36px",
                  height: "36px",
                  borderRadius: "10px",
                  background: "rgba(255, 59, 48, 0.1)",
                  color: "#ff3b30",
                  display: "grid",
                  placeItems: "center",
                }}
              >
                <Bot size={20} />
              </div>
              <div>
                <span
                  style={{
                    fontSize: "11px",
                    fontWeight: 700,
                    textTransform: "uppercase",
                    color: "#ff3b30",
                    display: "block",
                  }}
                >
                  Dangerous Shortcut
                </span>
                <h3 style={{ fontSize: "19px", fontWeight: 700, margin: 0, color: "#1d1d1f" }}>
                  Chatbot Validation Illusions
                </h3>
              </div>
            </div>

            <p style={{ fontSize: "13.5px", color: "#6e6e73", margin: 0, lineHeight: 1.5 }}>
              Generative chat prompts optimize for plausible rhetoric. They lack skin in the game,
              never buy products, and cannot replace buyer behavior.
            </p>

            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              {[
                "Sycophancy bias: LLMs instinctively praise founder concepts when asked.",
                "Fabricated market metrics: Hallucinates TAM numbers without citations.",
                "Zero purchasing authority: An AI cannot write a check or commit budget.",
                "False sense of security: Founders code for 6 months backed by chat output.",
              ].map((text, idx) => (
                <div key={idx} style={{ display: "flex", gap: "10px", alignItems: "flex-start" }}>
                  <XCircle size={15} color="#ff3b30" style={{ flexShrink: 0, marginTop: "2px" }} />
                  <span style={{ fontSize: "13px", color: "#1d1d1f", lineHeight: 1.45 }}>{text}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Anlyzr Ground Truth Enforcement */}
          <div
            className="apple-glass-card"
            style={{
              padding: "clamp(20px, 4vw, 32px)",
              background: "rgba(255, 255, 255, 0.88)",
              border: "1.5px solid rgba(0, 113, 227, 0.28)",
              boxShadow: "0 16px 40px rgba(0, 113, 227, 0.08)",
              display: "flex",
              flexDirection: "column",
              gap: "18px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <div
                style={{
                  width: "36px",
                  height: "36px",
                  borderRadius: "10px",
                  background: "rgba(0, 113, 227, 0.1)",
                  color: "#0071e3",
                  display: "grid",
                  placeItems: "center",
                }}
              >
                <Database size={20} />
              </div>
              <div>
                <span
                  style={{
                    fontSize: "11px",
                    fontWeight: 700,
                    textTransform: "uppercase",
                    color: "#0071e3",
                    display: "block",
                  }}
                >
                  The Anlyzr Firewall
                </span>
                <h3 style={{ fontSize: "19px", fontWeight: 700, margin: 0, color: "#1d1d1f" }}>
                  Auditable Evidence Enforcement
                </h3>
              </div>
            </div>

            <p style={{ fontSize: "13.5px", color: "#6e6e73", margin: 0, lineHeight: 1.5 }}>
              Anlyzr restricts AI to hypothesis structuring and interview transcript synthesis.
              Only real market signals can move the confidence needle.
            </p>

            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              {[
                "Strict isolation: AI synthesis is labeled synthetic and capped at baseline confidence.",
                "Verifiable signals required: Interview quotes, waitlist signups, and pricing tests.",
                "Falsification focus: Proactively challenges founder optimism with contradictory data.",
                "Audit trail: Every verdict links to actual prospect transcripts and conversion telemetry.",
              ].map((text, idx) => (
                <div key={idx} style={{ display: "flex", gap: "10px", alignItems: "flex-start" }}>
                  <CheckCircle2 size={15} color="#0071e3" style={{ flexShrink: 0, marginTop: "2px" }} />
                  <span style={{ fontSize: "13px", color: "#1d1d1f", lineHeight: 1.45 }}>{text}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Bottom Banner Callout */}
        <div
          style={{
            marginTop: "32px",
            background: "rgba(0, 113, 227, 0.05)",
            border: "1px solid rgba(0, 113, 227, 0.16)",
            borderRadius: "14px",
            padding: "16px 20px",
            display: "flex",
            alignItems: "center",
            gap: "14px",
          }}
        >
          <Sparkles size={20} color="#0071e3" style={{ flexShrink: 0 }} />
          <div style={{ fontSize: "13.5px", color: "#1d1d1f", lineHeight: 1.5 }}>
            <strong>The Anlyzr Guarantee:</strong> In Anlyzr, an AI can help formulate hypotheses and draft outreach, but <em>only verifiable human market actions</em> are permitted into the evidence ledger.
          </div>
        </div>
      </div>
    </section>
  );
};

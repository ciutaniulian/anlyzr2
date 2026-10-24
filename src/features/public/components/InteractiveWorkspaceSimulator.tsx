import { useState } from "react";
import type React from "react";
import {
  ArrowRight,
  CheckCircle2,
  FileCheck2,
  Layers,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";

interface EvidenceToggle {
  id: string;
  title: string;
  type: "interview" | "outreach" | "landing" | "pricing" | "contradiction";
  impact: number;
  source: string;
  defaultChecked: boolean;
}

const AVAILABLE_EVIDENCE: EvidenceToggle[] = [
  {
    id: "ev-1",
    title: "3 In-Depth AP Director Problem Interviews",
    type: "interview",
    impact: 18,
    source: "Recorded verbatim transcripts & quote ledger",
    defaultChecked: true,
  },
  {
    id: "ev-2",
    title: "25 Cold B2B ICP Outreach Messages (44% reply rate)",
    type: "outreach",
    impact: 16,
    source: "Targeted LinkedIn & email outreach campaign",
    defaultChecked: true,
  },
  {
    id: "ev-3",
    title: "Signed Letter of Intent / Pilot Deposit ($1,500/mo)",
    type: "pricing",
    impact: 22,
    source: "Verified customer contract intent document",
    defaultChecked: false,
  },
  {
    id: "ev-4",
    title: "Hosted Validation Page (/v/logimatch) 12% Conversion",
    type: "landing",
    impact: 12,
    source: "Live traffic test with pricing threshold revealed",
    defaultChecked: false,
  },
  {
    id: "ev-5",
    title: "Contradictory Signal: Legacy ERP API blocks webhooks",
    type: "contradiction",
    impact: -24,
    source: "CTO architectural feasibility review",
    defaultChecked: false,
  },
];

interface InteractiveWorkspaceSimulatorProps {
  onLaunchWorkspace: () => void;
}

export const InteractiveWorkspaceSimulator: React.FC<InteractiveWorkspaceSimulatorProps> = ({
  onLaunchWorkspace,
}) => {
  const [activeTab, setActiveTab] = useState<"evidence" | "hypothesis" | "decision">("evidence");
  const [selectedEvidenceIds, setSelectedEvidenceIds] = useState<string[]>(() =>
    AVAILABLE_EVIDENCE.filter((e) => e.defaultChecked).map((e) => e.id)
  );
  const [decisionFeedback, setDecisionFeedback] = useState<string | null>(null);

  // Compute live confidence
  const baseConfidence = 34;
  const activeImpact = selectedEvidenceIds.reduce((sum, id) => {
    const item = AVAILABLE_EVIDENCE.find((e) => e.id === id);
    return sum + (item ? item.impact : 0);
  }, 0);
  const totalConfidence = Math.max(12, Math.min(98, baseConfidence + activeImpact));

  const hasSevereContradiction = selectedEvidenceIds.includes("ev-5");

  function toggleEvidence(id: string) {
    setDecisionFeedback(null);
    setSelectedEvidenceIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function resetToBaseline() {
    setSelectedEvidenceIds(AVAILABLE_EVIDENCE.filter((e) => e.defaultChecked).map((e) => e.id));
    setDecisionFeedback(null);
  }

  // Determine system verdict based on score & contradictions
  let verdictLabel = "TEST DEMAND (Willingness to Pay)";
  let verdictColor = "#0071e3";
  let verdictBg = "rgba(0, 113, 227, 0.08)";
  let verdictBorder = "rgba(0, 113, 227, 0.22)";
  let verdictAdvice =
    "Strong initial qualitative validation. Next step: deploy pricing smoke test on /v/logimatch to confirm budget.";

  if (hasSevereContradiction) {
    verdictLabel = "PIVOT RECOMMENDED (Critical Blocker)";
    verdictColor = "#ff3b30";
    verdictBg = "rgba(255, 59, 48, 0.08)";
    verdictBorder = "rgba(255, 59, 48, 0.24)";
    verdictAdvice =
      "Feasibility risk detected: ERP API constraints prevent automated write-backs. Pivot toward human-in-the-loop exception review.";
  } else if (totalConfidence >= 78) {
    verdictLabel = "BUILD VERDICT RECOMMENDED";
    verdictColor = "#248a3d";
    verdictBg = "rgba(52, 199, 89, 0.1)";
    verdictBorder = "rgba(52, 199, 89, 0.26)";
    verdictAdvice =
      "Evidence threshold cleared! Direct customer commitment and paid pilot intent verified. Proceed to engineering sprint.";
  } else if (totalConfidence < 45) {
    verdictLabel = "INSUFFICIENT PROOF (Falsification Risk)";
    verdictColor = "#d97706";
    verdictBg = "rgba(255, 149, 0, 0.08)";
    verdictBorder = "rgba(255, 149, 0, 0.22)";
    verdictAdvice =
      "Confidence is below minimum bar. Do not start coding. Run 5 problem discovery interviews first.";
  }

  return (
    <section
      id="product-preview"
      style={{
        padding: "clamp(48px, 7vw, 80px) clamp(14px, 3.5vw, 24px)",
        maxWidth: "1200px",
        margin: "0 auto",
      }}
      aria-labelledby="preview-heading"
    >
      <div style={{ textAlign: "center", marginBottom: "40px" }}>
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
          Interactive Experience
        </span>
        <h2
          id="preview-heading"
          style={{
            fontSize: "clamp(26px, 4vw, 40px)",
            fontWeight: 800,
            color: "#1d1d1f",
            letterSpacing: "-0.02em",
            margin: "0 0 14px 0",
          }}
        >
          See How Anlyzr Evaluates Real Proof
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
          Try toggling real evidence signals below. Watch the confidence score and decision verdict
          dynamically adjust in real time.
        </p>
      </div>

      {/* Simulator Workspace Window */}
      <div
        className="apple-glass-card"
        style={{
          border: "1px solid rgba(0, 0, 0, 0.12)",
          borderRadius: "20px",
          overflow: "hidden",
          boxShadow: "0 24px 64px rgba(0, 0, 0, 0.08), inset 0 1px 1px rgba(255, 255, 255, 0.9)",
          background: "#ffffff",
        }}
      >
        {/* Window Chrome Top Header */}
        <div
          style={{
            background: "rgba(245, 245, 247, 0.9)",
            borderBottom: "1px solid rgba(0, 0, 0, 0.08)",
            padding: "12px clamp(12px, 2.5vw, 20px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: "10px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
            <div style={{ display: "flex", gap: "6px", flexShrink: 0 }}>
              <div style={{ width: "11px", height: "11px", borderRadius: "50%", background: "#ff5f56" }} />
              <div style={{ width: "11px", height: "11px", borderRadius: "50%", background: "#ffbd2e" }} />
              <div style={{ width: "11px", height: "11px", borderRadius: "50%", background: "#27c93f" }} />
            </div>
            <div style={{ height: "16px", width: "1px", background: "rgba(0,0,0,0.1)", margin: "0 4px", flexShrink: 0 }} />
            <div style={{ minWidth: 0 }}>
              <strong style={{ fontSize: "13.5px", color: "#1d1d1f", display: "inline-block", marginRight: "8px" }}>
                LogiMatch AI — Freight Audit Engine
              </strong>
              <span style={{ fontSize: "12px", color: "#86868b", display: "inline-block" }}>
                Target: VP Accounting & Freight Audit Directors
              </span>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <button
              type="button"
              onClick={resetToBaseline}
              className="apple-btn-secondary"
              style={{ minHeight: "28px", padding: "0 10px", fontSize: "11.5px" }}
              title="Reset evidence to default"
            >
              <RotateCcw size={12} /> Reset Demo
            </button>
            <span
              style={{
                fontSize: "11px",
                fontWeight: 700,
                background: "rgba(0, 113, 227, 0.1)",
                color: "#0071e3",
                padding: "3px 8px",
                borderRadius: "6px",
              }}
            >
              LIVE SIMULATION
            </span>
          </div>
        </div>

        {/* Project Context & Tabs */}
        <div style={{ padding: "clamp(16px, 3vw, 24px) clamp(14px, 3vw, 24px) 0 clamp(14px, 3vw, 24px)" }}>
          {/* Top Score Banner */}
          <div
            style={{
              background: verdictBg,
              border: `1px solid ${verdictBorder}`,
              borderRadius: "14px",
              padding: "clamp(14px, 2.5vw, 18px) clamp(14px, 3vw, 20px)",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "14px",
              marginBottom: "20px",
              transition: "all 200ms ease",
            }}
          >
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
                <span
                  style={{
                    fontSize: "11.5px",
                    fontWeight: 800,
                    textTransform: "uppercase",
                    letterSpacing: "0.06em",
                    color: verdictColor,
                  }}
                >
                  System Verdict: {verdictLabel}
                </span>
              </div>
              <p style={{ margin: 0, fontSize: "13.5px", color: "#1d1d1f", lineHeight: 1.45, maxWidth: "600px" }}>
                {verdictAdvice}
              </p>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
              <div style={{ textAlign: "right" }}>
                <span style={{ fontSize: "11px", color: "#86868b", fontWeight: 600, display: "block" }}>
                  Evidence Confidence
                </span>
                <div
                  style={{
                    fontSize: "28px",
                    fontWeight: 800,
                    color: verdictColor,
                    lineHeight: 1,
                  }}
                  className="num-tabular"
                >
                  {totalConfidence}%
                </div>
              </div>
            </div>
          </div>

          {/* Navigation Subtabs */}
          <div
            className="simulator-subtabs-rail"
            style={{
              display: "flex",
              gap: "6px",
              borderBottom: "1px solid rgba(0,0,0,0.08)",
              paddingBottom: "12px",
            }}
          >
            {[
              { id: "evidence", label: "Evidence Ledger (Interactive Toggles)", icon: Layers },
              { id: "hypothesis", label: "Hypothesis Breakdown", icon: FileCheck2 },
              { id: "decision", label: "Decision Provenance", icon: ShieldCheck },
            ].map((tab) => {
              const TabIcon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id as typeof activeTab)}
                  style={{
                    background: isActive ? "rgba(0, 0, 0, 0.06)" : "transparent",
                    border: "none",
                    borderRadius: "8px",
                    padding: "8px 14px",
                    fontSize: "13px",
                    fontWeight: isActive ? 600 : 500,
                    color: isActive ? "#1d1d1f" : "#6e6e73",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    cursor: "pointer",
                    transition: "all 120ms ease",
                    flexShrink: 0,
                    whiteSpace: "nowrap",
                  }}
                >
                  <TabIcon size={14} color={isActive ? "#0071e3" : "inherit"} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Tab Content Body */}
        <div style={{ padding: "clamp(16px, 3vw, 24px)" }}>
          {activeTab === "evidence" && (
            <div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: "14px",
                }}
              >
                <span style={{ fontSize: "13px", fontWeight: 600, color: "#1d1d1f" }}>
                  Toggle signals below to simulate how incoming market data alters project status:
                </span>
                <span style={{ fontSize: "12px", color: "#86868b" }}>
                  {selectedEvidenceIds.length} of {AVAILABLE_EVIDENCE.length} signals active
                </span>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                {AVAILABLE_EVIDENCE.map((item) => {
                  const isChecked = selectedEvidenceIds.includes(item.id);
                  const isPositive = item.impact > 0;
                  const inputId = `evidence-toggle-${item.id}`;
                  return (
                    <div
                      key={item.id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        background: isChecked
                          ? isPositive
                            ? "rgba(0, 113, 227, 0.04)"
                            : "rgba(255, 59, 48, 0.04)"
                          : "rgba(0, 0, 0, 0.02)",
                        border: isChecked
                          ? isPositive
                            ? "1px solid rgba(0, 113, 227, 0.2)"
                            : "1px solid rgba(255, 59, 48, 0.2)"
                          : "1px solid rgba(0, 0, 0, 0.06)",
                        borderRadius: "12px",
                        padding: "12px 16px",
                        transition: "all 140ms ease",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                        <input
                          id={inputId}
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleEvidence(item.id)}
                          aria-label={item.title}
                          style={{
                            width: "18px",
                            height: "18px",
                            accentColor: isPositive ? "#0071e3" : "#ff3b30",
                            cursor: "pointer",
                          }}
                        />
                        <label htmlFor={inputId} style={{ cursor: "pointer" }}>
                          <strong style={{ fontSize: "13.5px", color: "#1d1d1f", display: "block" }}>
                            {item.title}
                          </strong>
                          <span style={{ fontSize: "12px", color: "#86868b" }}>{item.source}</span>
                        </label>
                      </div>

                      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                        <span
                          style={{
                            fontSize: "12.5px",
                            fontWeight: 700,
                            padding: "3px 10px",
                            borderRadius: "980px",
                            background: isChecked
                              ? isPositive
                                ? "rgba(52, 199, 89, 0.15)"
                                : "rgba(255, 59, 48, 0.15)"
                              : "rgba(0, 0, 0, 0.06)",
                            color: isChecked ? (isPositive ? "#248a3d" : "#ff3b30") : "#86868b",
                          }}
                          className="num-tabular"
                        >
                          {item.impact > 0 ? `+${item.impact}%` : `${item.impact}%`}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === "hypothesis" && (
            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              <div
                style={{
                  background: "rgba(0, 0, 0, 0.02)",
                  padding: "16px",
                  borderRadius: "12px",
                  border: "1px solid rgba(0,0,0,0.06)",
                }}
              >
                <span
                  style={{
                    fontSize: "11px",
                    fontWeight: 700,
                    textTransform: "uppercase",
                    color: "#0071e3",
                    letterSpacing: "0.04em",
                  }}
                >
                  Active Falsifiable Thesis
                </span>
                <p style={{ margin: "4px 0 0 0", fontSize: "14px", fontWeight: 600, color: "#1d1d1f" }}>
                  "Freight accounting directors will pay $499/mo to automate carrier dispute resolution and exception reconciliation."
                </p>
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))",
                  gap: "12px",
                }}
              >
                <div
                  style={{
                    padding: "14px",
                    borderRadius: "10px",
                    background: "rgba(0,0,0,0.02)",
                    border: "1px solid rgba(0,0,0,0.06)",
                  }}
                >
                  <span style={{ fontSize: "11px", color: "#86868b", fontWeight: 700, textTransform: "uppercase" }}>
                    Category
                  </span>
                  <div style={{ fontSize: "13.5px", fontWeight: 600, marginTop: "2px" }}>
                    Willingness to Pay & Demand
                  </div>
                </div>

                <div
                  style={{
                    padding: "14px",
                    borderRadius: "10px",
                    background: "rgba(0,0,0,0.02)",
                    border: "1px solid rgba(0,0,0,0.06)",
                  }}
                >
                  <span style={{ fontSize: "11px", color: "#86868b", fontWeight: 700, textTransform: "uppercase" }}>
                    Success Criteria
                  </span>
                  <div style={{ fontSize: "13.5px", fontWeight: 600, marginTop: "2px" }}>
                    &gt; 2 Signed LOIs or &gt; 15% /v/ waitlist signup
                  </div>
                </div>

                <div
                  style={{
                    padding: "14px",
                    borderRadius: "10px",
                    background: "rgba(0,0,0,0.02)",
                    border: "1px solid rgba(0,0,0,0.06)",
                  }}
                >
                  <span style={{ fontSize: "11px", color: "#86868b", fontWeight: 700, textTransform: "uppercase" }}>
                    Falsification Trigger
                  </span>
                  <div style={{ fontSize: "13.5px", fontWeight: 600, marginTop: "2px", color: "#ff3b30" }}>
                    &lt; 5% reply rate or zero paid pilot willingness
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === "decision" && (
            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              <div style={{ fontSize: "13.5px", color: "#6e6e73" }}>
                Anlyzr generates an immutable decision trail. Below are the actions available to the
                founder based on the accumulated evidence ledger:
              </div>

              <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                <button
                  type="button"
                  onClick={() =>
                    setDecisionFeedback(
                      totalConfidence >= 75
                        ? "Validated! Your evidence ledger supports moving to the engineering phase with high confidence."
                        : "Caution: Total confidence is below 75%. We strongly recommend testing pricing signals before building."
                    )
                  }
                  className="apple-btn-secondary"
                  style={{
                    background: totalConfidence >= 75 ? "rgba(52, 199, 89, 0.15)" : undefined,
                    color: totalConfidence >= 75 ? "#248a3d" : undefined,
                  }}
                >
                  <CheckCircle2 size={15} /> Confirm Build Verdict
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setDecisionFeedback(
                      "Pivot recorded: Value proposition shifted toward manual reconciliation assist while ERP APIs mature."
                    )
                  }
                  className="apple-btn-secondary"
                >
                  <RotateCcw size={15} /> Pivot Value Proposition
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setDecisionFeedback(
                      "Stop recorded: Project archived. Founder capital preserved for next hypothesis."
                    )
                  }
                  className="apple-btn-secondary"
                  style={{ color: "#ff3b30" }}
                >
                  <ShieldAlert size={15} /> Stop / Archive Project
                </button>
              </div>

              {decisionFeedback && (
                <div
                  style={{
                    background: "rgba(0, 113, 227, 0.06)",
                    border: "1px solid rgba(0, 113, 227, 0.2)",
                    borderRadius: "10px",
                    padding: "12px 16px",
                    fontSize: "13px",
                    color: "#1d1d1f",
                  }}
                >
                  <strong>Simulated Action Outcome:</strong> {decisionFeedback}
                </div>
              )}
            </div>
          )}

          {/* Bottom Bar: Action to Launch Real Workspace */}
          <div
            style={{
              marginTop: "24px",
              paddingTop: "20px",
              borderTop: "1px solid rgba(0,0,0,0.06)",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "14px",
            }}
          >
            <div>
              <strong style={{ fontSize: "14px", color: "#1d1d1f", display: "block" }}>
                Ready to track your own venture's evidence?
              </strong>
              <span style={{ fontSize: "12.5px", color: "#6e6e73" }}>
                Deploy public landing pages, run B2B outreach, and log interview transcripts.
              </span>
            </div>

            <button
              type="button"
              onClick={onLaunchWorkspace}
              className="apple-btn-primary"
              style={{ padding: "0 22px", minHeight: "40px" }}
            >
              <span>Launch Your Free Workspace</span>
              <ArrowRight size={15} />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};

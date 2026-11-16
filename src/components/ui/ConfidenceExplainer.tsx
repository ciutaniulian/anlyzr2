import { AlertTriangle, CheckCircle2, ChevronDown, Zap } from "lucide-react";
import { useState } from "react";
import type { BusinessProject } from "../../domain/project";
import { ProvenanceBadge } from "./ProvenanceBadge";

interface ConfidenceExplainerProps {
  project: BusinessProject;
  defaultExpanded?: boolean;
}

export function ConfidenceExplainer({ project, defaultExpanded = false }: ConfidenceExplainerProps) {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);

  const supportingCount = (project.evidence ?? []).filter((e) => e.status !== "contradictory").length;
  const contradictingCount = (project.evidence ?? []).filter((e) => e.status === "contradictory").length;
  const verifiedCount = (project.evidence ?? []).filter((e) => e.status === "verified").length;
  const criticalRiskCount = (project.risks ?? []).filter((r) => r.severity === "critical" || r.severity === "high").length;
  const completedExperiments = (project.experiments ?? []).filter((e) => e.status === "complete").length;

  const provenance = project.decisionProvenance;
  const biggestUnknown =
    provenance?.biggestUnknown ??
    project.market?.unresolvedQuestions?.[0] ??
    project.evidenceStrength[0]?.unresolvedQuestion ??
    "Willingness to pay signal unverified.";

  return (
    <div
      className="confidence-explainer-panel"
      style={{
        border: "1px solid var(--line)",
        borderRadius: "12px",
        background: "var(--surface)",
        overflow: "hidden",
        transition: "all 0.2s ease",
      }}
    >
      {/* Header bar */}
      <button
        type="button"
        onClick={() => setIsExpanded((prev) => !prev)}
        style={{
          width: "100%",
          padding: "12px 16px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          background: "transparent",
          border: "none",
          cursor: "pointer",
          textAlign: "left",
          gap: "12px",
        }}
        aria-expanded={isExpanded}
        aria-controls="confidence-breakdown-details"
      >
        <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <span className="tabular" style={{ fontSize: "15px", fontWeight: 800, color: "var(--accent)" }}>
              {project.confidence}%
            </span>
            <span style={{ fontSize: "13px", fontWeight: 600, color: "var(--ink)" }}>confidence</span>
          </div>

          <ProvenanceBadge state={project.synthetic ? "synthetic" : "unverified"}>
            {project.synthetic ? "Synthetic" : "Calculated estimate"}
          </ProvenanceBadge>

          <span style={{ fontSize: "12px", color: "var(--muted)" }}>
            • Supported by <strong className="tabular">{supportingCount}</strong> sources
            {contradictingCount > 0 && <>, <strong className="tabular">{contradictingCount}</strong> conflicting</>}
          </span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "6px", color: "var(--muted)", fontSize: "12px", fontWeight: 600 }}>
          <span>{isExpanded ? "Hide breakdown" : "Explain score"}</span>
          <ChevronDown
            size={14}
            style={{
              transform: isExpanded ? "rotate(180deg)" : "none",
              transition: "transform 0.2s ease",
            }}
          />
        </div>
      </button>

      {/* Expanded Breakdown */}
      {isExpanded && (
        <div
          id="confidence-breakdown-details"
          style={{
            padding: "0 16px 16px 16px",
            borderTop: "1px solid var(--line-subtle, rgba(0,0,0,0.06))",
            display: "grid",
            gap: "14px",
            fontSize: "12.5px",
          }}
        >
          <div style={{ paddingTop: "12px" }}>
            <p style={{ margin: 0, color: "var(--muted)", lineHeight: 1.45 }}>
              Confidence reflects verified evidence volume, experiment signals, and risk balance. Scores are explanatory approximations, not objective certainty.
            </p>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
              gap: "12px",
            }}
          >
            {/* Drivers / Positive Signals */}
            <div
              style={{
                padding: "12px",
                borderRadius: "var(--radius, 12px)",
                background: "var(--good-soft, rgba(52, 199, 89, 0.08))",
                border: "1px solid rgba(52, 199, 89, 0.2)",
              }}
            >
              <strong
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  color: "var(--good, #248a3d)",
                  fontSize: "12px",
                  textTransform: "uppercase",
                  letterSpacing: "0.5px",
                  marginBottom: "8px",
                }}
              >
                <CheckCircle2 size={14} /> Signals Increasing Confidence
              </strong>
              <ul style={{ margin: 0, paddingLeft: "16px", color: "var(--ink)", display: "grid", gap: "4px" }}>
                <li><span className="tabular">{supportingCount}</span> supporting evidence records logged</li>
                {verifiedCount > 0 && <li><span className="tabular">{verifiedCount}</span> verified first-party/market sources</li>}
                {completedExperiments > 0 && <li><span className="tabular">{completedExperiments}</span> structured experiments completed</li>}
                {provenance?.strongestSupport && (
                  <li>
                    <strong>Key proof:</strong> &ldquo;{provenance.strongestSupport}&rdquo;
                  </li>
                )}
              </ul>
            </div>

            {/* Drags / Open Unknowns */}
            <div
              style={{
                padding: "12px",
                borderRadius: "var(--radius, 12px)",
                background: "var(--warn-soft, rgba(255, 149, 0, 0.08))",
                border: "1px solid rgba(255, 149, 0, 0.2)",
              }}
            >
              <strong
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  color: "var(--warn, #b25e00)",
                  fontSize: "12px",
                  textTransform: "uppercase",
                  letterSpacing: "0.5px",
                  marginBottom: "8px",
                }}
              >
                <AlertTriangle size={14} /> Factors Limiting Confidence
              </strong>
              <ul style={{ margin: 0, paddingLeft: "16px", color: "var(--ink)", display: "grid", gap: "4px" }}>
                {contradictingCount > 0 ? (
                  <li><span className="tabular">{contradictingCount}</span> contradictory source(s) challenging assumptions</li>
                ) : (
                  <li>No contradictory evidence logged yet (may indicate bias)</li>
                )}
                {criticalRiskCount > 0 && <li><span className="tabular">{criticalRiskCount}</span> high/critical unresolved risks open</li>}
                <li>
                  <strong>Top blocker:</strong> {biggestUnknown}
                </li>
              </ul>
            </div>
          </div>

          {/* Recency & Source Provenance Footnote */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "8px",
              paddingTop: "6px",
              color: "var(--muted)",
              fontSize: "11.5px",
            }}
          >
            <span style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
              {project.synthetic ? (
                <>
                  <Zap size={12} aria-hidden="true" /> Synthetic demo model
                </>
              ) : (
                <>
                  <CheckCircle2 size={12} aria-hidden="true" /> Connected to live project ledger
                </>
              )}{" "}
              · <span className="tabular">{project.sources.length}</span> citations
            </span>
            {provenance?.verdictReason && (
              <span style={{ fontStyle: "italic", maxWidth: "420px", textAlign: "right" }}>
                &ldquo;{provenance.verdictReason}&rdquo;
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

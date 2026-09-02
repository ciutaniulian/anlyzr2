import {
  Building2,
  DollarSign,
  Loader2,
  RefreshCw,
  Sparkles,
  TrendingUp,
  Users,
} from "lucide-react";
import { useState } from "react";
import type { BusinessProject } from "../../domain/project";
import { Button } from "../../components/ui/Button";
import { ProvenanceBadge } from "../../components/ui/ProvenanceBadge";
import { AiProgressDialog, type AiProgressStage } from "../../components/ui/AiProgressDialog";

interface ResearchViewProps {
  project: BusinessProject;
  isWorking?: boolean;
  onRunResearch?: (projectId: string) => Promise<BusinessProject>;
  onNavigate?: (path: string) => void;
}

const researchStages: AiProgressStage[] = [
  { id: "questions", label: "Formulating market research questions" },
  { id: "competitors", label: "Searching competitor landscape and alternatives" },
  { id: "sources", label: "Synthesizing market signals and customer pain data" },
  { id: "evidence_map", label: "Mapping evidence to active hypothesis" },
  { id: "confidence", label: "Recalculating confidence and business verdict" },
];

export function ResearchView({ project, isWorking, onRunResearch, onNavigate }: ResearchViewProps) {
  const [isResearchRunning, setIsResearchRunning] = useState(false);
  const [currentStageIdx, setCurrentStageIdx] = useState(0);
  const [isComplete, setIsComplete] = useState(false);

  const hasResearchData = project.market.signals.length > 0 || project.competitors.length > 0;

  async function handleExecuteResearch() {
    if (!onRunResearch || isWorking || isResearchRunning) return;

    setIsResearchRunning(true);
    setIsComplete(false);
    setCurrentStageIdx(0);

    const stepInterval = window.setInterval(() => {
      setCurrentStageIdx((prev) => {
        if (prev < researchStages.length - 1) return prev + 1;
        window.clearInterval(stepInterval);
        return prev;
      });
    }, 550);

    try {
      await onRunResearch(project.id);
      window.clearInterval(stepInterval);
      setCurrentStageIdx(researchStages.length - 1);
      setIsComplete(true);
    } catch {
      window.clearInterval(stepInterval);
      setIsResearchRunning(false);
    }
  }

  return (
    <div className="workspace-stack" style={{ gap: "20px" }}>
      {/* Synthetic Provenance & Action Header */}
      <section
        className="panel"
        style={{
          padding: "16px 20px",
          background: "var(--surface)",
          borderRadius: "14px",
          border: "1px solid var(--line)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: "14px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <div
            style={{
              width: "32px",
              height: "32px",
              borderRadius: "8px",
              background: "var(--accent-soft, rgba(0, 113, 227, 0.1))",
              color: "var(--accent, #0071e3)",
              display: "grid",
              placeItems: "center",
            }}
          >
            <Sparkles size={16} />
          </div>
          <div>
            <strong style={{ fontSize: "14px", color: "var(--ink)", display: "block" }}>
              Market & Competitor Research Intelligence
            </strong>
            <span style={{ fontSize: "12px", color: "var(--muted)" }}>
              Signals mapped to hypothesis &ldquo;{project.currentHypothesis.statement}&rdquo;
            </span>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <ProvenanceBadge state={project.synthetic ? "synthetic" : "verified"} />

          {onRunResearch && (
            <Button
              type="button"
              variant="primary"
              disabled={isWorking || isResearchRunning}
              icon={isResearchRunning ? <Loader2 className="spin" size={14} /> : <RefreshCw size={14} />}
              style={{ fontSize: "12.5px", padding: "6px 14px" }}
              onClick={() => void handleExecuteResearch()}
            >
              {isResearchRunning ? "Synthesizing research..." : hasResearchData ? "Re-run market research" : "Run market research"}
            </Button>
          )}
        </div>
      </section>

      {/* Main Research Intelligence Grid */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: "20px" }}>
        {/* 1. Market Intelligence */}
        <section className="panel" style={{ borderRadius: "14px" }}>
          <header className="panel-header" style={{ padding: "16px 20px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h2 style={{ fontSize: "15px", margin: 0, display: "flex", alignItems: "center", gap: "8px" }}>
              <TrendingUp size={16} color="var(--accent)" /> Market Landscape
            </h2>
            <span style={{ fontSize: "12px", color: "var(--accent)", fontWeight: 700 }}>
              Attractiveness: {project.market.segmentAttractiveness}/100
            </span>
          </header>

          <div style={{ padding: "0 20px 20px 20px" }}>
            <p style={{ fontSize: "13.5px", lineHeight: 1.5, margin: "0 0 16px 0", color: "var(--ink)" }}>
              {project.market.description}
            </p>

            <div className="summary-grid compact" style={{ gridTemplateColumns: "1fr 1fr", gap: "10px", marginBottom: "16px" }}>
              <div className="metric">
                <span>Maturity</span>
                <strong style={{ textTransform: "capitalize" }}>{project.market.maturity}</strong>
              </div>
              <div className="metric">
                <span>Trend</span>
                <strong style={{ textTransform: "capitalize" }}>{project.market.trendDirection}</strong>
              </div>
            </div>

            <div style={{ marginBottom: "16px" }}>
              <span style={{ fontSize: "11px", fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.5px", display: "block", marginBottom: "6px" }}>
                Identified Market Signals
              </span>
              <ul style={{ margin: 0, paddingLeft: "18px", fontSize: "13px", color: "var(--ink)", display: "grid", gap: "4px" }}>
                {project.market.signals.map((signal) => (
                  <li key={signal}>{signal}</li>
                ))}
              </ul>
            </div>

            {project.market.unresolvedQuestions.length > 0 && (
              <div
                style={{
                  background: "var(--surface-subtle)",
                  padding: "12px 14px",
                  borderRadius: "10px",
                  border: "1px solid var(--line)",
                }}
              >
                <span style={{ fontSize: "11px", fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", display: "block", marginBottom: "8px" }}>
                  Unresolved Research Questions
                </span>
                <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                  {project.market.unresolvedQuestions.map((q) => (
                    <div key={q} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", fontSize: "12.5px" }}>
                      <span>• {q}</span>
                      <button
                        type="button"
                        style={{
                          background: "none",
                          border: "none",
                          padding: 0,
                          fontSize: "11.5px",
                          color: "var(--accent)",
                          fontWeight: 600,
                          cursor: "pointer",
                          whiteSpace: "nowrap",
                        }}
                        onClick={() => onNavigate?.(`/projects/${project.id}/validate`)}
                      >
                        Test next &rarr;
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* 2. Customer Pain & Persona */}
        <section className="panel" style={{ borderRadius: "14px" }}>
          <header className="panel-header" style={{ padding: "16px 20px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h2 style={{ fontSize: "15px", margin: 0, display: "flex", alignItems: "center", gap: "8px" }}>
              <Users size={16} color="var(--accent)" /> Customer & Persona
            </h2>
            <span className={`status status-${project.customer.urgency === "high" ? "strong" : "promising"}`} style={{ fontSize: "11px" }}>
              {project.customer.urgency} urgency
            </span>
          </header>

          <div style={{ padding: "0 20px 20px 20px" }}>
            <div style={{ marginBottom: "14px" }}>
              <span style={{ fontSize: "11px", fontWeight: 700, color: "var(--muted)", textTransform: "uppercase" }}>Target ICP</span>
              <p style={{ fontSize: "14px", fontWeight: 600, margin: "2px 0 0 0", color: "var(--ink)" }}>{project.customer.icp}</p>
            </div>

            <div className="summary-grid compact" style={{ gridTemplateColumns: "1fr 1fr", gap: "10px", marginBottom: "16px" }}>
              <div className="metric">
                <span>Buyer</span>
                <strong>{project.customer.buyer}</strong>
              </div>
              <div className="metric">
                <span>End User</span>
                <strong>{project.customer.user}</strong>
              </div>
            </div>

            <div style={{ marginBottom: "16px" }}>
              <span style={{ fontSize: "11px", fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.5px", display: "block", marginBottom: "6px" }}>
                Documented Pains
              </span>
              <ul style={{ margin: 0, paddingLeft: "18px", fontSize: "13px", color: "var(--ink)", display: "grid", gap: "4px" }}>
                {project.customer.pains.map((pain) => (
                  <li key={pain}>{pain}</li>
                ))}
              </ul>
            </div>

            <div style={{ padding: "10px 12px", background: "var(--surface-subtle)", borderRadius: "8px", border: "1px solid var(--line)" }}>
              <span style={{ fontSize: "11px", fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", display: "block" }}>
                Willingness to Pay Signal
              </span>
              <p style={{ fontSize: "13px", margin: "4px 0 0 0", color: "var(--ink)", fontWeight: 500 }}>
                {project.customer.willingnessToPay}
              </p>
            </div>
          </div>
        </section>
      </div>

      {/* 3. Competitor Intelligence & Economics */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: "20px" }}>
        {/* Competitors List */}
        <section className="panel" style={{ borderRadius: "14px" }}>
          <header className="panel-header" style={{ padding: "16px 20px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h2 style={{ fontSize: "15px", margin: 0, display: "flex", alignItems: "center", gap: "8px" }}>
              <Building2 size={16} color="var(--accent)" /> Competitors & Alternatives
            </h2>
            <span style={{ fontSize: "12px", color: "var(--muted)" }}>{project.competitors.length} analyzed</span>
          </header>

          <div className="card-list" style={{ padding: "0 20px 20px 20px", display: "grid", gap: "10px" }}>
            {project.competitors.length === 0 ? (
              <p className="empty-inline" style={{ padding: "16px 0" }}>
                No competitor profiles discovered. Run research to identify alternatives.
              </p>
            ) : (
              project.competitors.map((competitor) => (
                <article
                  className="data-card"
                  key={competitor.id}
                  style={{
                    padding: "12px 14px",
                    borderRadius: "10px",
                    background: "var(--surface)",
                    border: "1px solid var(--line)",
                  }}
                >
                  <div className="row-between" style={{ marginBottom: "4px" }}>
                    <strong style={{ fontSize: "14px", color: "var(--ink)" }}>{competitor.name}</strong>
                    <span className={`status status-${competitor.threatLevel === "high" ? "weak" : "promising"}`} style={{ fontSize: "10.5px" }}>
                      {competitor.threatLevel} threat
                    </span>
                  </div>
                  <p style={{ fontSize: "12.5px", margin: "4px 0 8px 0", color: "var(--muted)", lineHeight: 1.4 }}>
                    {competitor.positioning}
                  </p>
                  <div style={{ fontSize: "11.5px", color: "var(--accent)", fontWeight: 600 }}>
                    <strong>Differentiation:</strong> {competitor.differentiationOpportunities.join(" / ")}
                  </div>
                </article>
              ))
            )}
          </div>
        </section>

        {/* Economics Assumptions */}
        <section className="panel" style={{ borderRadius: "14px" }}>
          <header className="panel-header" style={{ padding: "16px 20px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h2 style={{ fontSize: "15px", margin: 0, display: "flex", alignItems: "center", gap: "8px" }}>
              <DollarSign size={16} color="var(--accent)" /> Unit Economics Model
            </h2>
            <span style={{ fontSize: "12px", color: "var(--muted)" }}>Assumptions</span>
          </header>

          <div style={{ padding: "0 20px 20px 20px" }}>
            <div className="summary-grid compact" style={{ gridTemplateColumns: "1fr 1fr 1fr", gap: "10px", marginBottom: "16px" }}>
              <div className="metric">
                <span>Est. CAC</span>
                <strong>{project.economics.estimatedCac}</strong>
              </div>
              <div className="metric">
                <span>Est. LTV</span>
                <strong>{project.economics.estimatedLtv}</strong>
              </div>
              <div className="metric">
                <span>Gross Margin</span>
                <strong>{project.economics.grossMarginAssumption}</strong>
              </div>
            </div>

            <div>
              <span style={{ fontSize: "11px", fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.5px", display: "block", marginBottom: "6px" }}>
                Pricing Model Hypotheses
              </span>
              <ul style={{ margin: 0, paddingLeft: "18px", fontSize: "13px", color: "var(--ink)", display: "grid", gap: "4px" }}>
                {project.economics.pricingHypotheses.map((h) => (
                  <li key={h}>{h}</li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      </div>

      {/* Reusable Stage-Based AI Progress Modal */}
      <AiProgressDialog
        isOpen={isResearchRunning}
        title="Synthesizing Market Intelligence"
        subtitle="Executing deep market search and competitor mapping..."
        stages={researchStages}
        currentStageIndex={currentStageIdx}
        detailMessage="Analyzing search citations and pricing signals..."
        isComplete={isComplete}
        completionSummary={{
          title: "Market research complete",
          summaryText: "Mapped signals and refreshed active hypothesis confidence.",
          metrics: [
            { label: "New Evidence", value: `+${project.evidence.length}`, delta: "+100%" },
            { label: "Competitors", value: `${project.competitors.length}`, delta: "Mapped" },
            { label: "Confidence", value: `${project.confidence}%`, delta: "Updated" },
          ],
        }}
        completeActionLabel="Inspect findings"
        onCompleteAction={() => {
          setIsResearchRunning(false);
          setIsComplete(false);
        }}
        onClose={() => {
          setIsResearchRunning(false);
          setIsComplete(false);
        }}
      />
    </div>
  );
}

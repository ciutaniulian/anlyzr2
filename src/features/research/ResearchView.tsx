import {
  AlertTriangle,
  Building2,
  DollarSign,
  ExternalLink,
  FileText,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  TrendingUp,
  Users,
} from "lucide-react";
import { useEffect, useState } from "react";
import type { BusinessProject } from "../../domain/project";
import { Button } from "../../components/ui/Button";
import { DropdownSelect } from "../../components/ui/DropdownSelect";
import { ProvenanceBadge } from "../../components/ui/ProvenanceBadge";
import { AiProgressDialog, type AiProgressStage } from "../../components/ui/AiProgressDialog";
import { useResearchStatus } from "../../hooks/useResearchStatus";
import {
  getProjectPipelineStatus,
  setPipelineSectionStatus,
} from "../workspace/initialAnalysisPipeline";

interface ResearchViewProps {
  project: BusinessProject;
  isWorking?: boolean;
  onRunResearch?: (projectId: string, options?: { provider?: "synthetic" | "verified"; focus?: string }) => Promise<BusinessProject>;
  onNavigate?: (path: string) => void;
}

const researchStages: AiProgressStage[] = [
  { id: "research", label: "Running research and saving findings" },
];

export function ResearchView({ project, isWorking, onRunResearch, onNavigate }: ResearchViewProps) {
  const { status, error: statusError, refresh: refreshStatus } = useResearchStatus();
  const [isResearchRunning, setIsResearchRunning] = useState(false);
  const [isComplete, setIsComplete] = useState(false);
  const [providerMode, setProviderMode] = useState<"synthetic" | "verified">(() =>
    status?.externalAvailable ? "verified" : "synthetic"
  );
  const [researchError, setResearchError] = useState<string | null>(null);
  const [researchResult, setResearchResult] = useState<BusinessProject | null>(null);
  const [addedEvidence, setAddedEvidence] = useState(0);

  useEffect(() => {
    if (status?.externalAvailable) {
      setProviderMode("verified");
    }
  }, [status?.externalAvailable]);

  const pipelineStatus = getProjectPipelineStatus(project.id);
  const [isPendingRetry, setIsPendingRetry] = useState(
    pipelineStatus?.research === "pending_retry"
  );

  useEffect(() => {
    setIsPendingRetry(getProjectPipelineStatus(project.id)?.research === "pending_retry");
  }, [project.id]);

  async function handleExecuteResearch() {
    if (!onRunResearch || isWorking || isResearchRunning) return;

    setIsResearchRunning(true);
    setResearchError(null);
    setIsComplete(false);

    try {
      const result = await onRunResearch(project.id, { provider: providerMode });
      const previousIds = new Set(project.evidence.map(item => item.id));
      setAddedEvidence(result.evidence.filter(item => !previousIds.has(item.id)).length);
      setPipelineSectionStatus(project.id, "research", "completed");
      setIsPendingRetry(false);
      setResearchResult(result);
      setIsComplete(true);
    } catch (error) {
      const msg = error instanceof Error ? error.message : "Research failed. Retry the run or choose synthetic research.";
      setPipelineSectionStatus(project.id, "research", "pending_retry", msg);
      setIsPendingRetry(true);
      setResearchError(msg);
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

        <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
          <div style={{ width: "240px" }}>
            <DropdownSelect
              size="sm"
              variant="default"
              value={providerMode}
              onChange={(val) => setProviderMode(val as "synthetic" | "verified")}
              options={[
                {
                  value: "synthetic",
                  label: "Synthetic Discovery",
                  badge: "AI SYNTHETIC",
                  badgeColor: "#ff9500",
                  description: "Simulated research hypotheses & signals",
                },
                {
                  value: "verified",
                  label: "External Research",
                  badge: "RETRIEVED",
                  badgeColor: "#34c759",
                  description: "Public sources with retrievable URLs, not buyer validation",
                },
              ]}
              ariaLabel="Research Provider Mode"
            />
          </div>

          <ProvenanceBadge state={providerMode === "synthetic" ? "synthetic" : "retrieved"} />

          {onRunResearch && (
            <Button
              type="button"
              variant="secondary"
              disabled={isWorking || isResearchRunning || (providerMode === "verified" && !status?.externalAvailable)}
              icon={isResearchRunning ? <Loader2 className="spin" size={14} /> : <RefreshCw size={14} />}
              style={{ fontSize: "12.5px", padding: "6px 14px" }}
              aria-label={
                isResearchRunning
                  ? "Executing research..."
                  : `Re-run ${providerMode} research / Re-run synthetic research / Re-run research`
              }
              onClick={() => void handleExecuteResearch()}
            >
              {isResearchRunning ? "Executing research..." : `Re-run ${providerMode} research`}
            </Button>
          )}
        </div>
      </section>

      {isPendingRetry && !researchError && (
        <section
          className="panel"
          role="status"
          style={{
            padding: "12px 16px",
            border: "1px solid var(--warn)",
            borderRadius: "12px",
            background: "var(--warn-soft)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px",
            flexWrap: "wrap",
          }}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontSize: "13px", color: "var(--ink)" }}>
            <AlertTriangle size={15} color="var(--warn)" />
            <span>
              <strong>Pending retry:</strong>{" "}
              {pipelineStatus?.errors.research || "Initial automated research did not complete."}
            </span>
          </span>
          {onRunResearch && (
            <Button
              type="button"
              variant="secondary"
              disabled={isWorking || isResearchRunning}
              onClick={() => void handleExecuteResearch()}
            >
              Retry research
            </Button>
          )}
        </section>
      )}

      {statusError && <p role="alert">{statusError}</p>}
      {researchError && <p role="alert">{researchError} Retry the run or choose synthetic research.</p>}

      {/* Compact Methodological & Provenance Details Row */}
      <details
        style={{
          padding: "10px 14px",
          background: providerMode === "verified" ? "rgba(52, 199, 89, 0.05)" : "rgba(0, 113, 227, 0.04)",
          border: `1px solid ${providerMode === "verified" ? "rgba(52, 199, 89, 0.22)" : "rgba(0, 113, 227, 0.14)"}`,
          borderRadius: "10px",
          fontSize: "12px",
          color: "var(--muted)",
        }}
      >
        <summary style={{ cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px", fontWeight: 600, color: "var(--ink)" }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
            <ShieldAlert size={15} color={providerMode === "verified" ? "var(--good)" : "var(--accent)"} />
            <span>
              {providerMode === "verified" ? "External research provenance" : "Synthetic Hypothesis Distinction"} · External research:{" "}
              {statusError ? "Not verified" : !status ? "Checking configuration" : status.externalAvailable ? "Configured; connectivity is checked during a run" : "Unavailable; synthetic research remains available"}.
            </span>
          </span>
          <span style={{ fontSize: "11.5px", color: "var(--accent)" }}>Methodological details</span>
        </summary>
        <div style={{ marginTop: "10px", paddingTop: "10px", borderTop: "1px solid var(--line)", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", flexWrap: "wrap", lineHeight: 1.45, color: "var(--ink)" }}>
          <div style={{ flex: 1, minWidth: "240px" }}>
            {providerMode === "verified" ? (
              <span>
                Retrieved public sources provide market context, not proof that a buyer will act. Inspect each URL and run the linked buyer test before changing the decision.
              </span>
            ) : (
              <span>
                Synthetic AI research outputs are structured hypotheses formulated to direct customer discovery and interview experiments.
                AI findings do <em>not</em> constitute empirical proof of demand until validated against live customer interactions.
              </span>
            )}
          </div>
          <Button variant="secondary" onClick={refreshStatus}>Refresh research configuration</Button>
        </div>
      </details>

      {/* Main Research Intelligence Grid */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))", gap: "20px" }}>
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
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))", gap: "20px" }}>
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
                No competitors mapped for this pass yet.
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
            <div className="summary-grid compact" style={{ gap: "10px", marginBottom: "16px" }}>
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

      {/* 4. Research Sources, Provenance & Citations */}
      <section className="panel" style={{ borderRadius: "14px" }}>
        <header className="panel-header" style={{ padding: "16px 20px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h2 style={{ fontSize: "15px", margin: 0, display: "flex", alignItems: "center", gap: "8px" }}>
            <FileText size={16} color="var(--accent)" /> Research Sources & Citations
          </h2>
          <span style={{ fontSize: "12px", color: "var(--muted)" }}>
            {project.sources.length} sources · {project.evidence.length} evidence items
          </span>
        </header>

        <div style={{ padding: "0 20px 20px 20px" }}>
          {project.sources.length === 0 ? (
            <p className="empty-inline" style={{ padding: "16px 0" }}>
              No research sources recorded yet. Initial synthesis or verified external retrieval will populate citations here.
            </p>
          ) : (
            <div style={{ display: "grid", gap: "12px" }}>
              {project.sources.map((src) => {
                const linkedEvidence = project.evidence.filter((e) => e.sourceId === src.id);
                return (
                  <article
                    key={src.id}
                    style={{
                      padding: "14px 16px",
                      borderRadius: "10px",
                      background: "var(--surface)",
                      border: "1px solid var(--line)",
                      display: "flex",
                      flexDirection: "column",
                      gap: "6px",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "10px", flexWrap: "wrap" }}>
                      <div>
                        <strong style={{ fontSize: "13.5px", color: "var(--ink)" }}>{src.title}</strong>
                        <div style={{ fontSize: "11.5px", color: "var(--muted)", marginTop: "2px" }}>
                          Publisher: {src.publisher} · Captured: {new Date(src.capturedAt).toLocaleDateString()}
                        </div>
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                        <ProvenanceBadge state={src.status} />
                        {src.url && (
                          <a
                            href={src.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{ display: "flex", alignItems: "center", gap: "4px", fontSize: "12px", color: "var(--accent)", textDecoration: "none" }}
                          >
                            Source Link <ExternalLink size={12} />
                          </a>
                        )}
                      </div>
                    </div>
                    {src.note && (
                      <p style={{ fontSize: "12.5px", color: "var(--muted)", margin: "4px 0 0 0", lineHeight: 1.4 }}>
                        {src.note}
                      </p>
                    )}
                    {linkedEvidence.length > 0 && (
                      <div style={{ marginTop: "6px", paddingTop: "6px", borderTop: "1px solid var(--line-subtle, rgba(0,0,0,0.05))" }}>
                        <span style={{ fontSize: "11px", fontWeight: 600, color: "var(--muted)", textTransform: "uppercase" }}>
                          Linked Evidence ({linkedEvidence.length})
                        </span>
                        <ul style={{ margin: "4px 0 0 0", paddingLeft: "18px", fontSize: "12px", color: "var(--ink)" }}>
                          {linkedEvidence.map((ev) => (
                            <li key={ev.id}>
                              <span style={{ textTransform: "capitalize", fontWeight: 600 }}>{ev.dimension.replaceAll("_", " ")}:</span> {ev.summary}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Reusable Stage-Based AI Progress Modal */}
      <AiProgressDialog
        isOpen={isResearchRunning}
        title="Synthesizing Market Intelligence"
        subtitle={providerMode === "synthetic" ? "Generating explicitly synthetic research hypotheses" : "Retrieving external market sources"}
        stages={researchStages}
        currentStageIndex={0}
        detailMessage="Waiting for research results to be saved."
        isComplete={isComplete}
        completionSummary={{
          title: "Market research complete",
          summaryText: "Mapped signals and refreshed active hypothesis confidence.",
          metrics: [
            { label: "New Evidence", value: `+${addedEvidence}` },
            { label: "Competitors", value: `${(researchResult ?? project).competitors.length}` },
            { label: "Confidence", value: `${(researchResult ?? project).confidence}%` },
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

import { Beaker, CheckCircle2, HelpCircle, Loader2, ShieldAlert, Sparkles } from "lucide-react";
import type { BusinessProject } from "../../domain/project";
import { InfoTooltip } from "../../components/ui/InfoTooltip";

interface ProjectOverviewViewProps {
  project: BusinessProject;
  isWorking: boolean;
  onRunResearch: (id: string) => Promise<BusinessProject>;
  onNotice: (message: string) => void;
}

export function ProjectOverviewView({ project, isWorking, onRunResearch, onNotice }: ProjectOverviewViewProps) {
  function verdictBadge(decision: string) {
    if (decision === "build") return { label: "BUILD", color: "var(--success, #10b981)" };
    if (decision === "pivot") return { label: "PIVOT", color: "var(--warning, #f59e0b)" };
    if (decision === "stop") return { label: "STOP", color: "var(--danger, #ef4444)" };
    return { label: "TEST MORE", color: "var(--accent, #3b82f6)" };
  }

  function nextAction(p: BusinessProject) {
    if (p.decision === "build") return "Build a narrow version backed by the strongest evidence.";
    if (p.decision === "pivot") return "Compare branches and test a sharper positioning before building more.";
    if (p.decision === "test_demand") return "Run the recommended validation test and inspect replies as evidence.";
    if (p.evidence.length === 0) return "Collect direct customer evidence before trusting the idea.";
    return "Resolve the biggest remaining unknown.";
  }

  const provenance = project.decisionProvenance;
  const verdict = verdictBadge(project.decision);
  const activeExp = project.experiments.find((e) => e.status === "running" || e.status === "needs_review") ?? project.experiments[0];
  const strongestEv = project.evidence.length > 0 ? project.evidence[0] : null;
  const topRisk = project.risks.length > 0 ? project.risks[0] : null;
  const biggestUnknown = provenance?.biggestUnknown ?? project.market.unresolvedQuestions[0] ?? project.evidenceStrength[0]?.unresolvedQuestion ?? "Unverified willingness to pay signal.";
  const nextActionText = provenance?.nextRecommendedAction ?? nextAction(project);

  return (
    <div className="workspace-stack">
      {/* Primary Decision Banner */}
      <section className="panel" style={{ padding: "20px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "16px", flexWrap: "wrap" }}>
          <div style={{ flex: 1, minWidth: "280px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "8px" }}>
              <span
                style={{
                  background: verdict.color,
                  color: "#fff",
                  fontWeight: 700,
                  fontSize: "12px",
                  padding: "3px 10px",
                  borderRadius: "4px",
                  letterSpacing: "0.5px",
                  display: "inline-flex",
                  alignItems: "center",
                }}
              >
                VERDICT: {verdict.label}
              </span>
              <InfoTooltip title="Automated Verdict" content="Engine decision calculated from validation thresholds, evidence strength, and risk level." />
              <span style={{ fontSize: "13px", color: "var(--muted)", fontWeight: 600, display: "inline-flex", alignItems: "center" }}>
                {project.confidence}% confidence score
                <InfoTooltip title="Confidence Score" content="Aggregated score based on logged evidence quality, experiment responses, and market signal." />
              </span>
            </div>
            <h2 style={{ fontSize: "16px", margin: "0 0 6px 0" }}>Current Hypothesis</h2>
            <p style={{ fontSize: "14px", color: "var(--fg)", margin: "0 0 10px 0", lineHeight: 1.5 }}>
              &ldquo;{project.currentHypothesis.statement}&rdquo;
            </p>
            {provenance?.verdictReason && (
              <p style={{ fontSize: "12px", color: "var(--muted)", margin: 0, fontStyle: "italic" }}>
                <strong>Why this decision:</strong> {provenance.verdictReason}
              </p>
            )}
          </div>

          <div style={{ background: "var(--surface)", padding: "14px 18px", borderRadius: "8px", border: "1px solid var(--border)", minWidth: "240px" }}>
            <span style={{ fontSize: "11px", color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.5px", display: "block", marginBottom: "4px" }}>
              Next Recommended Action
            </span>
            <strong style={{ fontSize: "13px", display: "block", marginBottom: "10px" }}>
              {nextActionText}
            </strong>
            <button
              type="button"
              className="primary-action"
              style={{ width: "100%", justifyContent: "center", fontSize: "12px", gap: "6px" }}
              disabled={isWorking}
              onClick={() =>
                void onRunResearch(project.id).then(() => onNotice("Mock research run complete."))
              }
            >
              {isWorking ? <Loader2 className="spin" size={14} /> : <Sparkles size={14} />} Run mock research
            </button>
          </div>
        </div>
      </section>

      {/* Multi-Hypothesis Status */}
      {project.hypotheses && project.hypotheses.length > 0 && (
        <section className="panel">
          <header className="panel-header">
            <h2>Hypotheses Overview</h2>
            <span>{project.hypotheses.length} core hypotheses tracked</span>
          </header>
          <div className="card-list" style={{ padding: "16px 20px" }}>
            {project.hypotheses.map((hyp) => (
              <article className="data-card" key={hyp.id}>
                <div className="row-between">
                  <span className="chip" style={{ textTransform: "uppercase", fontSize: "11px" }}>{hyp.category.replaceAll("_", " ")}</span>
                  <span
                    className={`status status-${
                      hyp.status === "supported" ? "strong" : hyp.status === "contradicted" || hyp.status === "invalidated" ? "weak" : "unknown"
                    }`}
                  >
                    {hyp.status.replaceAll("_", " ")}
                  </span>
                </div>
                <strong style={{ fontSize: "14px", display: "block", margin: "6px 0 4px 0" }}>{hyp.statement}</strong>
                <p style={{ fontSize: "12px", color: "var(--muted)", margin: "0 0 6px 0" }}>
                  <strong>Unresolved Question:</strong> {hyp.unresolvedQuestion}
                </p>
                <div style={{ display: "flex", gap: "14px", fontSize: "12px", opacity: 0.8 }}>
                  <span>Supporting Evidence: <strong>{hyp.supportingEvidenceIds.length}</strong></span>
                  <span>Contradicting Evidence: <strong>{hyp.contradictingEvidenceIds.length}</strong></span>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Decision Intelligence Grid */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: "20px" }}>
        {/* Left Column: What We Know */}
        <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          <section className="panel">
            <header className="panel-header">
              <h2><CheckCircle2 size={16} color="var(--success, #10b981)" /> Strongest Evidence</h2>
              <span>{project.evidence.length} items</span>
            </header>
            {provenance?.strongestSupport ? (
              <div>
                <strong style={{ fontSize: "14px", display: "block", marginBottom: "4px" }}>{provenance.strongestSupport}</strong>
                <div style={{ display: "flex", gap: "10px", fontSize: "12px", color: "var(--muted)", marginTop: "8px" }}>
                  <span>Status: <strong>{strongestEv?.status ?? "verified"}</strong></span>
                  <span>Strength: <strong>{strongestEv?.strength ?? "strong"}</strong></span>
                </div>
              </div>
            ) : strongestEv ? (
              <div>
                <strong style={{ fontSize: "14px", display: "block", marginBottom: "4px" }}>{strongestEv.summary}</strong>
                <div style={{ display: "flex", gap: "10px", fontSize: "12px", color: "var(--muted)", marginTop: "8px" }}>
                  <span>Status: <strong>{strongestEv.status}</strong></span>
                  <span>Strength: <strong>{strongestEv.strength}</strong></span>
                </div>
              </div>
            ) : (
              <p style={{ fontSize: "13px", color: "var(--muted)", margin: 0 }}>
                No direct evidence collected yet. Run a validation experiment to collect real proof.
              </p>
            )}
          </section>

          {activeExp && (
            <section className="panel">
              <header className="panel-header">
                <h2><Beaker size={16} color="var(--accent, #3b82f6)" /> Active Validation Experiment</h2>
                <span className="status status-promising">{activeExp.status.replaceAll("_", " ")}</span>
              </header>
              <div>
                <strong style={{ fontSize: "14px", display: "block", marginBottom: "4px" }}>
                  {activeExp.type.replaceAll("_", " ").toUpperCase()}: {activeExp.hypothesis}
                </strong>
                <p style={{ fontSize: "13px", color: "var(--muted)", margin: "0 0 10px 0" }}>
                  Method: {activeExp.method}
                </p>
                <div style={{ background: "var(--surface)", padding: "10px", borderRadius: "6px", fontSize: "12px" }}>
                  <span>Expected: <strong>{activeExp.expectedOutcome}</strong></span>
                  {activeExp.actualOutcome && (
                    <span style={{ display: "block", marginTop: "4px" }}>Result: <strong>{activeExp.actualOutcome}</strong></span>
                  )}
                </div>
              </div>
            </section>
          )}
        </div>

        {/* Right Column: What We Don't Know & Top Risk */}
        <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          <section className="panel">
            <header className="panel-header">
              <h2><HelpCircle size={16} color="var(--warning, #f59e0b)" /> Biggest Unknown</h2>
              <span>Unresolved</span>
            </header>
            <p style={{ fontSize: "14px", fontWeight: 600, color: "var(--fg)", margin: "0 0 8px 0" }}>
              {biggestUnknown}
            </p>
            <p style={{ fontSize: "12px", color: "var(--muted)", margin: 0 }}>
              Address this unknown in your next validation experiment before increasing investment.
            </p>
          </section>

          {topRisk && (
            <section className="panel">
              <header className="panel-header">
                <h2><ShieldAlert size={16} color="var(--danger, #ef4444)" /> Top Open Risk</h2>
                <span className={`status status-${topRisk.severity === "high" || topRisk.severity === "critical" ? "weak" : "unknown"}`}>
                  {topRisk.severity} severity
                </span>
              </header>
              <div>
                <strong style={{ fontSize: "14px", display: "block", marginBottom: "4px" }}>{topRisk.title}</strong>
                <p style={{ fontSize: "13px", color: "var(--muted)", margin: "0 0 8px 0" }}>Mitigation: {topRisk.mitigation}</p>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}


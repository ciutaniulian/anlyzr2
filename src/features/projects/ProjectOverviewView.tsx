import { Beaker, CheckCircle2, FileText, GitBranch, HelpCircle, Loader2, ShieldAlert, Sparkles } from "lucide-react";
import type { BusinessProject } from "../../domain/project";
import { InfoTooltip } from "../../components/ui/InfoTooltip";

interface ProjectOverviewViewProps {
  project: BusinessProject;
  isWorking: boolean;
  onNavigate?: (path: string) => void;
  onRunResearch: (id: string) => Promise<BusinessProject>;
  onNotice: (message: string) => void;
}

export function ProjectOverviewView({ project, isWorking, onNavigate, onRunResearch, onNotice }: ProjectOverviewViewProps) {
  function verdictBadge(decision: string) {
    if (decision === "build") return { label: "BUILD", color: "var(--good)" };
    if (decision === "pivot") return { label: "PIVOT", color: "var(--warn)" };
    if (decision === "stop") return { label: "STOP", color: "var(--bad)" };
    if (decision === "pause") return { label: "PAUSE", color: "var(--muted, #6b7280)" };
    if (decision === "research_more") return { label: "RESEARCH MORE", color: "var(--accent, #3b82f6)" };
    return { label: "TEST MORE", color: "var(--accent, #3b82f6)" };
  }

  function resolvePrimaryCta(p: BusinessProject) {
    if (p.decision === "research_more" || p.evidence.length === 0) {
      return {
        label: "Run research",
        action: () => void onRunResearch(p.id).then(() => onNotice("Mock research run complete.")),
        icon: Sparkles,
        isAsync: true,
      };
    }
    if (p.decision === "test_demand") {
      return {
        label: "Run demand test",
        action: () => onNavigate?.(`/projects/${p.id}/validate`),
        icon: Beaker,
        isAsync: false,
      };
    }
    if (p.decision === "pivot") {
      return {
        label: "Review branches",
        action: () => onNavigate?.(`/projects/${p.id}/branches`),
        icon: GitBranch,
        isAsync: false,
      };
    }
    if (p.decision === "build") {
      return {
        label: "Review evidence",
        action: () => onNavigate?.(`/projects/${p.id}/validate`),
        icon: CheckCircle2,
        isAsync: false,
      };
    }
    if (p.decision === "pause") {
      return {
        label: "Review missing evidence",
        action: () => onNavigate?.(`/projects/${p.id}/evidence`),
        icon: FileText,
        isAsync: false,
      };
    }
    // decision === "stop"
    return {
      label: "Review contradictions",
      action: () => onNavigate?.(`/projects/${p.id}/evidence`),
      icon: ShieldAlert,
      isAsync: false,
    };
  }

  const provenance = project.decisionProvenance;
  const verdict = verdictBadge(project.decision);
  const cta = resolvePrimaryCta(project);
  const CtaIcon = cta.icon;

  const activeExp = project.experiments.find((e) => e.status === "running" || e.status === "needs_review") ?? project.experiments[0];
  const strongestEv = project.evidence.length > 0 ? project.evidence[0] : null;
  const topRisk = project.risks.length > 0 ? project.risks[0] : null;
  const biggestUnknown = provenance?.biggestUnknown ?? project.market.unresolvedQuestions[0] ?? project.evidenceStrength[0]?.unresolvedQuestion ?? "Unverified willingness to pay signal.";
  const nextActionText = provenance?.nextRecommendedAction ?? "Resolve the biggest remaining unknown before committing resources.";

  const totalHypotheses = project.hypotheses?.length ?? 1;
  const contradictedHypothesesCount = project.hypotheses?.filter((h) => h.status === "contradicted" || h.status === "invalidated").length ?? 0;
  const verifiedEvidenceCount = project.evidence.filter((e) => e.status === "verified" || e.status === "retrieved" || e.status === "user_supplied").length;
  const syntheticEvidenceCount = project.evidence.filter((e) => e.status === "unverified" || e.status === "stale").length;
  const runningExperimentsCount = project.experiments.filter((e) => e.status === "running" || e.status === "draft").length;

  return (
    <div className="workspace-stack" style={{ gap: "20px" }}>
      {/* Compact Validation Loop Navigator */}
      <nav
        aria-label="Validation Loop Navigator"
        style={{
          background: "var(--surface)",
          border: "1px solid var(--line)",
          borderRadius: "14px",
          padding: "12px 18px",
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))",
          gap: "12px",
          alignItems: "center",
        }}
      >
        <button
          type="button"
          onClick={() => onNavigate?.(`/projects/${project.id}/research`)}
          style={{ background: "none", border: "none", textAlign: "left", cursor: "pointer", padding: "4px 8px", borderRadius: "6px" }}
        >
              <span style={{ fontSize: "10px", color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.5px", display: "block" }}>Hypothesis</span>
          <strong style={{ fontSize: "13px", color: "var(--ink)", display: "block", marginTop: "2px" }}>
            {totalHypotheses} active {contradictedHypothesesCount > 0 && <small style={{ color: "var(--bad, #ef4444)" }}>({contradictedHypothesesCount} ✗)</small>}
          </strong>
        </button>

        <div style={{ width: "1px", height: "24px", background: "var(--line)", justifySelf: "center", display: "var(--loop-sep-display, block)" }} />

        <button
          type="button"
          onClick={() => onNavigate?.(`/projects/${project.id}/evidence`)}
          style={{ background: "none", border: "none", textAlign: "left", cursor: "pointer", padding: "4px 8px", borderRadius: "6px" }}
        >
          <span style={{ fontSize: "10px", color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.5px", display: "block" }}>Evidence</span>
          <strong style={{ fontSize: "13px", color: "var(--ink)", display: "block", marginTop: "2px" }}>
            {verifiedEvidenceCount} verified · {syntheticEvidenceCount} demo
          </strong>
        </button>

        <div style={{ width: "1px", height: "24px", background: "var(--line)", justifySelf: "center" }} />

        <button
          type="button"
          onClick={() => onNavigate?.(`/projects/${project.id}/validate`)}
          style={{ background: "none", border: "none", textAlign: "left", cursor: "pointer", padding: "4px 8px", borderRadius: "6px" }}
        >
          <span style={{ fontSize: "10px", color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.5px", display: "block" }}>Experiment</span>
          <strong style={{ fontSize: "13px", color: "var(--ink)", display: "block", marginTop: "2px" }}>
            {runningExperimentsCount > 0 ? `${runningExperimentsCount} in progress` : `${project.experiments.length} logged`}
          </strong>
        </button>

        <div style={{ width: "1px", height: "24px", background: "var(--line)", justifySelf: "center" }} />

        <button
          type="button"
          onClick={() => onNavigate?.(`/projects/${project.id}/validate`)}
          style={{ background: "none", border: "none", textAlign: "left", cursor: "pointer", padding: "4px 8px", borderRadius: "6px" }}
        >
          <span style={{ fontSize: "10px", color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.5px", display: "block" }}>Result</span>
          <strong style={{ fontSize: "13px", color: "var(--ink)", display: "block", marginTop: "2px" }}>
            {project.replyInsights.length > 0 ? `${project.replyInsights.length} reply signals` : "Needs review"}
          </strong>
        </button>

        <div style={{ width: "1px", height: "24px", background: "var(--line)", justifySelf: "center" }} />

        <div style={{ padding: "4px 8px" }}>
          <span style={{ fontSize: "10px", color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.5px", display: "block" }}>Decision</span>
          <strong style={{ fontSize: "13px", color: verdict.color, display: "block", marginTop: "2px" }}>
            {verdict.label} ({project.confidence}%)
          </strong>
        </div>
      </nav>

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
                {project.confidence}% confidence
                <InfoTooltip title="Confidence Score" content="Aggregated score based on logged evidence quality, experiment responses, and market signal." />
              </span>
            </div>
            <h2 style={{ fontSize: "16px", margin: "0 0 6px 0" }}>Hypothesis</h2>
            <p style={{ fontSize: "14px", color: "var(--ink)", margin: "0 0 10px 0", lineHeight: 1.5 }}>
              &ldquo;{project.currentHypothesis.statement}&rdquo;
            </p>
            {provenance?.verdictReason && (
              <p style={{ fontSize: "12px", color: "var(--muted)", margin: 0, fontStyle: "italic" }}>
                <strong>Why:</strong> {provenance.verdictReason}
              </p>
            )}
          </div>

          <div style={{ background: "var(--surface)", padding: "14px 18px", borderRadius: "8px", border: "1px solid var(--line)", minWidth: "240px" }}>
            <span style={{ fontSize: "11px", color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.5px", display: "block", marginBottom: "4px" }}>
              Next step
            </span>
            <strong style={{ fontSize: "13px", display: "block", marginBottom: "10px" }}>
              {nextActionText}
            </strong>
            <button
              type="button"
              className="primary-action"
              style={{ width: "100%", justifyContent: "center", fontSize: "12px", gap: "6px" }}
              disabled={isWorking}
              onClick={cta.action}
            >
              {isWorking && cta.isAsync ? <Loader2 className="spin" size={14} /> : <CtaIcon size={14} />} {cta.label}
            </button>
          </div>
        </div>
      </section>

      {/* Multi-Hypothesis Status */}
      {project.hypotheses && project.hypotheses.length > 0 && (
        <section className="panel">
          <header className="panel-header">
            <h2>Hypotheses</h2>
            <span>{project.hypotheses.length} tracked</span>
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
                  <strong>Unknown:</strong> {hyp.unresolvedQuestion}
                </p>
                <div style={{ display: "flex", gap: "14px", fontSize: "12px", opacity: 0.8 }}>
                  <span>Supports: <strong>{hyp.supportingEvidenceIds.length}</strong></span>
                  <span>Contradicts: <strong>{hyp.contradictingEvidenceIds.length}</strong></span>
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
              <h2><CheckCircle2 size={16} color="var(--good)" /> Strongest evidence</h2>
              <span>{project.evidence.length} items</span>
            </header>
            <div className="panel-body">
              {provenance?.strongestSupport ? (
                <div>
                  <strong style={{ fontSize: "14px", display: "block", marginBottom: "4px", lineHeight: "1.4" }}>{provenance.strongestSupport}</strong>
                  <div style={{ display: "flex", gap: "10px", fontSize: "12px", color: "var(--muted)", marginTop: "8px" }}>
                    <span>Status: <strong>{strongestEv?.status ?? "verified"}</strong></span>
                    <span>Strength: <strong>{strongestEv?.strength ?? "strong"}</strong></span>
                  </div>
                </div>
              ) : strongestEv ? (
                <div>
                  <strong style={{ fontSize: "14px", display: "block", marginBottom: "4px", lineHeight: "1.4" }}>{strongestEv.summary}</strong>
                  <div style={{ display: "flex", gap: "10px", fontSize: "12px", color: "var(--muted)", marginTop: "8px" }}>
                    <span>Status: <strong>{strongestEv.status}</strong></span>
                    <span>Strength: <strong>{strongestEv.strength}</strong></span>
                  </div>
                </div>
              ) : (
                <p style={{ fontSize: "13px", color: "var(--muted)", margin: 0 }}>
                  No direct evidence yet. Run a test to collect proof.
                </p>
              )}
            </div>
          </section>

          {activeExp && (
            <section className="panel">
              <header className="panel-header">
                <h2><Beaker size={16} color="var(--accent, #0071e3)" /> Active experiment</h2>
                <span className="status status-promising">{activeExp.status.replaceAll("_", " ")}</span>
              </header>
              <div className="panel-body">
                <strong style={{ fontSize: "14px", display: "block", marginBottom: "6px", lineHeight: "1.4" }}>
                  {activeExp.type.replaceAll("_", " ").toUpperCase()}: {activeExp.hypothesis}
                </strong>
                <p style={{ fontSize: "13px", color: "var(--muted)", margin: "0 0 10px 0", lineHeight: "1.45" }}>
                  Method: {activeExp.method}
                </p>
                <div style={{ background: "rgba(255, 255, 255, 0.7)", border: "1px solid var(--line)", padding: "12px 14px", borderRadius: "10px", fontSize: "12.5px" }}>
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
              <h2><HelpCircle size={16} color="var(--warn)" /> Biggest unknown</h2>
              <span>Unresolved</span>
            </header>
            <div className="panel-body">
              <p style={{ fontSize: "14px", fontWeight: 600, color: "var(--ink)", margin: 0, lineHeight: "1.45" }}>
                {biggestUnknown}
              </p>
              <p style={{ fontSize: "12.5px", color: "var(--muted)", margin: 0 }}>
                Test this before increasing investment.
              </p>
            </div>
          </section>

          {topRisk && (
            <section className="panel">
              <header className="panel-header">
                <h2><ShieldAlert size={16} color="var(--bad)" /> Top risk</h2>
                <span className={`status status-${topRisk.severity === "high" || topRisk.severity === "critical" ? "weak" : "unknown"}`}>
                  {topRisk.severity} severity
                </span>
              </header>
              <div className="panel-body">
                <strong style={{ fontSize: "14px", display: "block", marginBottom: "4px", lineHeight: "1.4" }}>{topRisk.title}</strong>
                <p style={{ fontSize: "13px", color: "var(--muted)", margin: 0, lineHeight: "1.45" }}>Mitigation: {topRisk.mitigation}</p>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

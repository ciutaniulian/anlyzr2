import {
  ArrowRight,
  Beaker,
  CheckCircle2,
  Edit2,
  FileText,
  GitBranch,
  HelpCircle,
  Loader2,
  PlayCircle,
  Plus,
  Settings,
  ShieldAlert,
  Sparkles,
  Star,
} from "lucide-react";
import { useState } from "react";
import type {
  AutonomousValidationGoal,
  BusinessHypothesis,
  BusinessProject,
  HypothesisStatus,
} from "../../domain/project";
import type { Evidence, Source } from "../../domain/evidence";
import { Modal } from "../../components/ui/Modal";
import { ProvenanceBadge } from "../../components/ui/ProvenanceBadge";
import { Button } from "../../components/ui/Button";
import { ConfidenceExplainer } from "../../components/ui/ConfidenceExplainer";
import { EvidenceSourceDrawer } from "../../components/ui/EvidenceSourceDrawer";
import { AiProgressDialog, type AiProgressStage } from "../../components/ui/AiProgressDialog";
import type {
  CreateHypothesisPayload,
  RecordDecisionPayload,
  StartAutonomousValidationPayload,
  UpdateHypothesisPayload,
  UpdateProjectPayload,
} from "../../services/contracts";
import { HypothesisModal } from "./components/HypothesisModal";
import { DecisionRecordModal } from "./components/DecisionRecordModal";
import { ProjectSettingsModal } from "./components/ProjectSettingsModal";

interface ProjectOverviewViewProps {
  project: BusinessProject;
  isWorking: boolean;
  onNavigate?: (path: string) => void;
  onRunResearch: (id: string) => Promise<BusinessProject>;
  onCreateHypothesis?: (projectId: string, payload: CreateHypothesisPayload) => Promise<BusinessProject>;
  onUpdateHypothesis?: (projectId: string, hypothesisId: string, payload: UpdateHypothesisPayload) => Promise<BusinessProject>;
  onSetCurrentHypothesis?: (projectId: string, hypothesisId: string) => Promise<BusinessProject>;
  onUpdateHypothesisStatus?: (projectId: string, hypothesisId: string, status: HypothesisStatus) => Promise<BusinessProject>;
  onRecordDecision?: (projectId: string, payload: RecordDecisionPayload) => Promise<BusinessProject>;
  onUpdateProject?: (projectId: string, payload: UpdateProjectPayload) => Promise<BusinessProject>;
  onArchiveProject?: (projectId: string) => Promise<BusinessProject>;
  onRestoreProject?: (projectId: string) => Promise<BusinessProject>;
  onDeleteProject?: (projectId: string) => Promise<void>;
  onStartAutonomousValidation?: (projectId: string, payload: StartAutonomousValidationPayload) => Promise<BusinessProject>;
  onNotice: (message: string) => void;
}

const autonomousStages: AiProgressStage[] = [
  { id: "decompose", label: "Decomposing concept and value proposition" },
  { id: "risks", label: "Isolating critical unvalidated assumptions" },
  { id: "stress", label: "Stress-testing hypothesis against market signals" },
  { id: "branch", label: "Exploring adaptation and positioning branches" },
  { id: "recommend", label: "Synthesizing next recommended experiment" },
];

const goalLabels: Record<AutonomousValidationGoal, string> = {
  validate_current_idea: "Validate current idea",
  find_strongest_positioning: "Find strongest positioning",
  stress_test_business_model: "Stress-test business model",
  explore_pivot_options: "Explore pivot options",
};

export function ProjectOverviewView({
  project,
  isWorking,
  onNavigate,
  onRunResearch,
  onCreateHypothesis,
  onUpdateHypothesis,
  onSetCurrentHypothesis,
  onUpdateHypothesisStatus,
  onRecordDecision,
  onUpdateProject,
  onArchiveProject,
  onRestoreProject,
  onDeleteProject,
  onStartAutonomousValidation,
  onNotice,
}: ProjectOverviewViewProps) {
  // Autonomous workflow state
  const [isAutonomousOpen, setIsAutonomousOpen] = useState(false);
  const [isAutonomousRunning, setIsAutonomousRunning] = useState(false);
  const [autonomousStageIdx, setAutonomousStageIdx] = useState(0);
  const [autonomousGoal, setAutonomousGoal] = useState<AutonomousValidationGoal>("validate_current_idea");
  const [maxIterations, setMaxIterations] = useState<1 | 3 | 5>(3);
  const [constraints, setConstraints] = useState("");

  // Modals & Drawers state
  const [isHypothesisModalOpen, setIsHypothesisModalOpen] = useState(false);
  const [editingHypothesis, setEditingHypothesis] = useState<BusinessHypothesis | undefined>(undefined);
  const [isDecisionModalOpen, setIsDecisionModalOpen] = useState(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [selectedDrawerEvidence, setSelectedDrawerEvidence] = useState<Evidence | null>(null);
  const [selectedDrawerSource, setSelectedDrawerSource] = useState<Source | null>(null);

  function verdictBadge(decision: string) {
    if (decision === "build") return { label: "BUILD", color: "var(--good, #34c759)", tone: "strong" as const };
    if (decision === "pivot") return { label: "PIVOT", color: "var(--warn, #ff9500)", tone: "promising" as const };
    if (decision === "stop") return { label: "STOP", color: "var(--bad, #ff3b30)", tone: "weak" as const };
    if (decision === "pause") return { label: "PAUSE", color: "var(--muted, #6e6e73)", tone: "unknown" as const };
    if (decision === "research_more") return { label: "RESEARCH MORE", color: "var(--accent, #0071e3)", tone: "promising" as const };
    return { label: "TEST DEMAND", color: "var(--accent, #0071e3)", tone: "promising" as const };
  }

  function resolvePrimaryCta(p: BusinessProject) {
    if (p.decision === "research_more" || p.evidence.length === 0) {
      return {
        label: "Start market research",
        headline: "Gather initial market and competitor proof",
        action: () => void onRunResearch(p.id).then(() => onNotice("Market research run completed.")),
        icon: Sparkles,
        isAsync: true,
      };
    }
    if (p.decision === "test_demand") {
      return {
        label: "Launch validation test",
        headline: `Validate ${p.currentHypothesis.category.replaceAll("_", " ")} assumption`,
        action: () => onNavigate?.(`/projects/${p.id}/validate`),
        icon: Beaker,
        isAsync: false,
      };
    }
    if (p.decision === "pivot") {
      return {
        label: "Review alternative branches",
        headline: "Explore alternative target customer or positioning",
        action: () => onNavigate?.(`/projects/${p.id}/branches`),
        icon: GitBranch,
        isAsync: false,
      };
    }
    if (p.decision === "build") {
      return {
        label: "Review evidence ledger",
        headline: "Proceed to product commitment with verified demand",
        action: () => onNavigate?.(`/projects/${p.id}/evidence`),
        icon: CheckCircle2,
        isAsync: false,
      };
    }
    if (p.decision === "pause") {
      return {
        label: "Review missing evidence",
        headline: "Unresolved blocker requires additional validation",
        action: () => onNavigate?.(`/projects/${p.id}/evidence`),
        icon: FileText,
        isAsync: false,
      };
    }
    return {
      label: "Review risk contradictions",
      headline: "Address conflicting evidence signals",
      action: () => onNavigate?.(`/projects/${p.id}/evidence`),
      icon: ShieldAlert,
      isAsync: false,
    };
  }

  const provenance = project.decisionProvenance;
  const recommendedVerdict = verdictBadge(project.recommendedDecision ?? project.decision);
  const activeVerdict = verdictBadge(project.decision);
  const hasExplicitUserDecision = Boolean(project.userDecision);
  const cta = resolvePrimaryCta(project);
  const CtaIcon = cta.icon;

  const activeExp = project.experiments.find((e) => e.status === "running" || e.status === "needs_review") ?? project.experiments[0];
  const topRisks = project.risks.slice(0, 3);
  const biggestUnknown =
    provenance?.biggestUnknown ??
    project.market.unresolvedQuestions[0] ??
    project.evidenceStrength[0]?.unresolvedQuestion ??
    "Willingness to pay remains unvalidated.";
  const nextActionText = provenance?.nextRecommendedAction ?? "Run 5 customer discovery interviews to test pricing and urgency.";

  // Top supporting evidence items (up to 3)
  const topSupportingEvidence = project.evidence
    .filter((e) => e.status !== "contradictory")
    .slice(0, 3);

  function handleOpenEvidenceDetail(ev: Evidence) {
    const src = project.sources.find((s) => s.id === ev.sourceId) ?? null;
    setSelectedDrawerEvidence(ev);
    setSelectedDrawerSource(src);
  }

  async function handleExecuteAutonomousWorkflow(e: React.FormEvent) {
    e.preventDefault();
    if (!onStartAutonomousValidation) return;

    setIsAutonomousOpen(false);
    setIsAutonomousRunning(true);
    setAutonomousStageIdx(0);

    const stepInterval = window.setInterval(() => {
      setAutonomousStageIdx((prev) => {
        if (prev < autonomousStages.length - 1) return prev + 1;
        window.clearInterval(stepInterval);
        return prev;
      });
    }, 600);

    try {
      await onStartAutonomousValidation(project.id, {
        goal: autonomousGoal,
        maxIterations,
        constraints: constraints.trim() || undefined,
      });
      window.clearInterval(stepInterval);
      setAutonomousStageIdx(autonomousStages.length - 1);
      onNotice("Autonomous validation pass complete. Branch and recommendations saved.");
    } catch {
      window.clearInterval(stepInterval);
    } finally {
      setIsAutonomousRunning(false);
    }
  }

  return (
    <div className="workspace-stack" style={{ gap: "20px" }}>
      {/* 1. PRIMARY DECISION DASHBOARD (Where am I & What do we know) */}
      <section
        className="panel decision-hero-panel"
        style={{
          padding: "24px",
          borderRadius: "16px",
          border: "1px solid var(--line)",
          background: "var(--surface)",
        }}
      >
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.6fr) minmax(300px, 1fr)", gap: "24px", alignItems: "stretch" }}>
          {/* Left Column: Context & Verdict */}
          <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: "16px" }}>
            <div>
              {/* Verdict & Provenance Tag Header */}
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "10px", marginBottom: "14px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                  <span
                    style={{
                      background: activeVerdict.color,
                      color: "#ffffff",
                      fontWeight: 800,
                      fontSize: "12px",
                      padding: "4px 10px",
                      borderRadius: "980px",
                      letterSpacing: "0.5px",
                      textTransform: "uppercase",
                      boxShadow: "0 2px 8px rgba(0,0,0,0.08)",
                    }}
                  >
                    {hasExplicitUserDecision ? `Verdict: ${activeVerdict.label} (Confirmed)` : `Verdict: ${recommendedVerdict.label}`}
                  </span>

                  <span className={`status status-${project.health}`} style={{ fontSize: "11.5px", padding: "3px 10px", borderRadius: "980px" }}>
                    {project.stage.replaceAll("_", " ").toUpperCase()}
                  </span>

                  <ProvenanceBadge state={project.synthetic ? "synthetic" : "verified"} />
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                  {hasExplicitUserDecision && (
                    <span style={{ fontSize: "12px", color: "var(--muted)" }}>
                      AI Signal: <strong style={{ color: "var(--ink)" }}>{recommendedVerdict.label}</strong>
                    </span>
                  )}

                  {onUpdateProject && (
                    <Button
                      type="button"
                      variant="ghost"
                      icon={<Settings size={13} />}
                      style={{ fontSize: "12px", padding: "4px 8px" }}
                      onClick={() => setIsSettingsModalOpen(true)}
                      title="Project settings"
                    >
                      Settings
                    </Button>
                  )}
                </div>
              </div>

              {/* Active Hypothesis Heading */}
              <div style={{ marginBottom: "12px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
                  <span style={{ fontSize: "11px", fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.5px" }}>
                    Active Hypothesis ({project.currentHypothesis.category.replaceAll("_", " ")})
                  </span>
                </div>
                <h2 style={{ fontSize: "18px", fontWeight: 700, margin: "0 0 6px 0", color: "var(--ink)", lineHeight: 1.4 }}>
                  &ldquo;{project.currentHypothesis.statement}&rdquo;
                </h2>
                {provenance?.verdictReason && (
                  <p style={{ fontSize: "13px", color: "var(--muted)", margin: 0, lineHeight: 1.45 }}>
                    <strong>Verdict Rationale:</strong> {provenance.verdictReason}
                  </p>
                )}
              </div>
            </div>

            {/* Decision Confirmation Controls */}
            {onRecordDecision && (
              <div style={{ display: "flex", alignItems: "center", gap: "10px", paddingTop: "10px", borderTop: "1px solid var(--line-subtle, rgba(0,0,0,0.06))" }}>
                <Button
                  type="button"
                  variant="secondary"
                  icon={<CheckCircle2 size={13} color="var(--accent)" />}
                  style={{ fontSize: "12px", padding: "6px 12px" }}
                  onClick={() => setIsDecisionModalOpen(true)}
                >
                  Record / confirm decision
                </Button>
                <span style={{ fontSize: "11.5px", color: "var(--muted)" }}>
                  {hasExplicitUserDecision ? "Manual decision override is active." : "Engine verdict is automatically calculated."}
                </span>
              </div>
            )}
          </div>

          {/* Right Column: RECOMMENDED NEXT BEST ACTION (Most Prominent UI Element) */}
          <div
            style={{
              background: "linear-gradient(145deg, rgba(0, 113, 227, 0.08) 0%, rgba(175, 82, 222, 0.05) 100%)",
              padding: "20px",
              borderRadius: "14px",
              border: "1.5px solid var(--accent, #0071e3)",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              boxShadow: "0 8px 24px rgba(0, 113, 227, 0.08)",
            }}
          >
            <div>
              <div
                style={{
                  fontSize: "11px",
                  fontWeight: 800,
                  letterSpacing: "1px",
                  textTransform: "uppercase",
                  color: "var(--accent)",
                  marginBottom: "8px",
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                }}
              >
                <Sparkles size={13} /> RECOMMENDED NEXT ACTION
              </div>

              <strong style={{ fontSize: "15px", fontWeight: 700, color: "var(--ink)", display: "block", marginBottom: "8px", lineHeight: 1.35 }}>
                {cta.headline}
              </strong>

              <p style={{ fontSize: "13px", color: "var(--muted)", margin: "0 0 16px 0", lineHeight: 1.5 }}>
                {nextActionText}
              </p>
            </div>

            <Button
              type="button"
              variant="primary"
              icon={isWorking && cta.isAsync ? <Loader2 className="spin" size={15} /> : <CtaIcon size={15} />}
              style={{ width: "100%", justifyContent: "center", fontSize: "13.5px", padding: "10px 16px", borderRadius: "10px" }}
              disabled={isWorking}
              onClick={cta.action}
            >
              {cta.label} <ArrowRight size={14} />
            </Button>
          </div>
        </div>
      </section>

      {/* 2. CONFIDENCE EXPLAINABILITY BAR */}
      <ConfidenceExplainer project={project} defaultExpanded={false} />

      {/* 3. DECISION INTELLIGENCE GRID (What we know & What we don't know) */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: "20px" }}>
        {/* Left: Strongest Evidence Proof Points */}
        <section className="panel" style={{ borderRadius: "14px" }}>
          <header className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px" }}>
            <div>
              <h2 style={{ fontSize: "15px", margin: 0, display: "flex", alignItems: "center", gap: "8px" }}>
                <CheckCircle2 size={16} color="var(--good, #34c759)" /> Strongest Evidence
              </h2>
              <span style={{ fontSize: "12px", color: "var(--muted)" }}>{project.evidence.length} total signals</span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate?.(`/projects/${project.id}/evidence`)}
              style={{ background: "none", border: "none", color: "var(--accent)", fontSize: "12px", fontWeight: 600, cursor: "pointer" }}
            >
              View ledger &rarr;
            </button>
          </header>

          <div className="card-list" style={{ padding: "0 20px 20px 20px", display: "grid", gap: "10px" }}>
            {topSupportingEvidence.length === 0 ? (
              <p className="empty-inline" style={{ padding: "16px 0" }}>
                No verified evidence logged yet. Start market research or add customer interview notes.
              </p>
            ) : (
              topSupportingEvidence.map((ev, idx) => {
                const src = project.sources.find((s) => s.id === ev.sourceId);
                return (
                  <button
                    type="button"
                    key={ev.id}
                    onClick={() => handleOpenEvidenceDetail(ev)}
                    style={{
                      width: "100%",
                      textAlign: "left",
                      padding: "12px 14px",
                      borderRadius: "10px",
                      background: "var(--surface)",
                      border: "1px solid var(--line)",
                      cursor: "pointer",
                      display: "flex",
                      flexDirection: "column",
                      gap: "6px",
                      transition: "all 0.15s ease",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
                      <span style={{ fontSize: "11px", fontWeight: 700, color: "var(--accent)" }}>
                        [{idx + 1}] {src?.title ?? "Customer Signal"}
                      </span>
                      <ProvenanceBadge state={ev.status} />
                    </div>
                    <strong style={{ fontSize: "13px", color: "var(--ink)", lineHeight: 1.4 }}>
                      {ev.summary}
                    </strong>
                    <span style={{ fontSize: "11.5px", color: "var(--muted)" }}>
                      {src?.publisher ?? "Direct"} · Strength: <strong>{ev.strength}</strong>
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* Right: Open Risks & Top Unknowns */}
        <section className="panel" style={{ borderRadius: "14px" }}>
          <header className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px" }}>
            <div>
              <h2 style={{ fontSize: "15px", margin: 0, display: "flex", alignItems: "center", gap: "8px" }}>
                <HelpCircle size={16} color="var(--warn, #ff9500)" /> Biggest Unknown & Risks
              </h2>
              <span style={{ fontSize: "12px", color: "var(--muted)" }}>{project.risks.length} tracked risks</span>
            </div>
          </header>

          <div style={{ padding: "0 20px 20px 20px", display: "grid", gap: "12px" }}>
            {/* Primary Blocker Card */}
            <div
              style={{
                padding: "12px 14px",
                borderRadius: "10px",
                background: "var(--warn-soft, rgba(255, 149, 0, 0.08))",
                border: "1px solid rgba(255, 149, 0, 0.25)",
              }}
            >
              <span style={{ fontSize: "11px", fontWeight: 700, color: "var(--warn, #b25e00)", textTransform: "uppercase", display: "block", marginBottom: "4px" }}>
                Primary Validation Blocker
              </span>
              <strong style={{ fontSize: "13.5px", color: "var(--ink)", display: "block", lineHeight: 1.4 }}>
                {biggestUnknown}
              </strong>
            </div>

            {/* Top Risks */}
            {topRisks.map((risk) => (
              <div
                key={risk.id}
                style={{
                  padding: "12px 14px",
                  borderRadius: "10px",
                  background: "var(--surface)",
                  border: "1px solid var(--line)",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" }}>
                  <strong style={{ fontSize: "13px", color: "var(--ink)" }}>{risk.title}</strong>
                  <span className={`status status-${risk.severity === "critical" || risk.severity === "high" ? "weak" : "unknown"}`} style={{ fontSize: "10.5px" }}>
                    {risk.severity}
                  </span>
                </div>
                <p style={{ margin: 0, fontSize: "12px", color: "var(--muted)", lineHeight: 1.4 }}>
                  Mitigation: {risk.mitigation}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* 4. ACTIVE EXPERIMENT SNAPSHOT */}
      {activeExp && (
        <section className="panel" style={{ borderRadius: "14px" }}>
          <header className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px" }}>
            <div>
              <h2 style={{ fontSize: "15px", margin: 0, display: "flex", alignItems: "center", gap: "8px" }}>
                <Beaker size={16} color="var(--accent)" /> Active Validation Experiment
              </h2>
              <span style={{ fontSize: "12px", color: "var(--muted)" }}>Method: {activeExp.method}</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <span className="status status-promising">{activeExp.status.replaceAll("_", " ")}</span>
              <button
                type="button"
                onClick={() => onNavigate?.(`/projects/${project.id}/validate`)}
                style={{ background: "none", border: "none", color: "var(--accent)", fontSize: "12px", fontWeight: 600, cursor: "pointer" }}
              >
                Open experiments &rarr;
              </button>
            </div>
          </header>

          <div style={{ padding: "0 20px 20px 20px" }}>
            <strong style={{ fontSize: "14px", display: "block", marginBottom: "6px" }}>
              {activeExp.type.replaceAll("_", " ")}: {activeExp.hypothesis}
            </strong>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px", marginTop: "10px" }}>
              <div style={{ padding: "10px 12px", background: "var(--surface-subtle)", borderRadius: "8px", fontSize: "12.5px" }}>
                <span style={{ fontSize: "11px", color: "var(--muted)", textTransform: "uppercase", display: "block" }}>Expected Outcome</span>
                <strong style={{ color: "var(--ink)" }}>{activeExp.expectedOutcome}</strong>
              </div>
              <div style={{ padding: "10px 12px", background: "var(--surface-subtle)", borderRadius: "8px", fontSize: "12.5px" }}>
                <span style={{ fontSize: "11px", color: "var(--muted)", textTransform: "uppercase", display: "block" }}>Target Audience</span>
                <strong style={{ color: "var(--ink)" }}>{activeExp.audience}</strong>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 5. MULTI-HYPOTHESIS MANAGEMENT SECTION */}
      <section className="panel" style={{ borderRadius: "14px" }}>
        <header className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px" }}>
          <div>
            <h2 style={{ fontSize: "15px", margin: 0 }}>Hypotheses & Assumptions</h2>
            <span style={{ fontSize: "12px", color: "var(--muted)" }}>{project.hypotheses?.length ?? 0} tracked assumptions</span>
          </div>
          {onCreateHypothesis && (
            <Button
              type="button"
              variant="primary"
              icon={<Plus size={14} />}
              style={{ fontSize: "12px", padding: "4px 10px" }}
              onClick={() => {
                setEditingHypothesis(undefined);
                setIsHypothesisModalOpen(true);
              }}
            >
              New hypothesis
            </Button>
          )}
        </header>

        <div className="card-list" style={{ padding: "0 20px 20px 20px", display: "grid", gap: "10px" }}>
          {project.hypotheses?.map((hyp) => {
            const isCurrent = hyp.id === project.currentHypothesis.id;

            return (
              <article
                className="data-card"
                key={hyp.id}
                style={{
                  border: isCurrent ? "1.5px solid var(--accent)" : "1px solid var(--line)",
                  background: isCurrent ? "var(--surface-subtle)" : "var(--surface)",
                  borderRadius: "10px",
                  padding: "14px 16px",
                }}
              >
                <div className="row-between" style={{ marginBottom: "6px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    <span className="chip" style={{ fontSize: "11px" }}>{hyp.category.replaceAll("_", " ")}</span>
                    {isCurrent && (
                      <span className="chip" style={{ background: "var(--accent-soft)", color: "var(--accent)", fontWeight: 700, fontSize: "10.5px" }}>
                        <Star size={10} style={{ fill: "currentColor" }} /> CURRENT
                      </span>
                    )}
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    {onUpdateHypothesisStatus ? (
                      <select
                        value={hyp.status}
                        onChange={(e) => void onUpdateHypothesisStatus(project.id, hyp.id, e.target.value as HypothesisStatus)}
                        style={{
                          fontSize: "11px",
                          padding: "2px 6px",
                          borderRadius: "4px",
                          border: "1px solid var(--line)",
                          background: "var(--surface)",
                          fontWeight: 600,
                        }}
                      >
                        <option value="untested">Untested</option>
                        <option value="weak">Weak</option>
                        <option value="supported">Supported</option>
                        <option value="contradicted">Contradicted</option>
                        <option value="invalidated">Invalidated</option>
                      </select>
                    ) : (
                      <span
                        className={`status status-${
                          hyp.status === "supported" ? "strong" : hyp.status === "contradicted" || hyp.status === "invalidated" ? "weak" : "unknown"
                        }`}
                      >
                        {hyp.status.replaceAll("_", " ")}
                      </span>
                    )}

                    {onUpdateHypothesis && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingHypothesis(hyp);
                          setIsHypothesisModalOpen(true);
                        }}
                        style={{ background: "none", border: "none", padding: "2px", color: "var(--muted)", cursor: "pointer" }}
                        title="Edit hypothesis"
                      >
                        <Edit2 size={13} />
                      </button>
                    )}
                  </div>
                </div>

                <strong style={{ fontSize: "14px", display: "block", margin: "4px 0" }}>{hyp.statement}</strong>
                <p style={{ fontSize: "12px", color: "var(--muted)", margin: "0 0 6px 0" }}>
                  <strong>Target:</strong> {hyp.targetCustomer} · <strong>Unknown:</strong> {hyp.unresolvedQuestion}
                </p>

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "8px", flexWrap: "wrap", gap: "10px" }}>
                  <div style={{ display: "flex", gap: "14px", fontSize: "11.5px", color: "var(--muted)" }}>
                    <span>Supports: <strong>{hyp.supportingEvidenceIds.length}</strong></span>
                    <span>Contradicts: <strong>{hyp.contradictingEvidenceIds.length}</strong></span>
                    <span>Experiments: <strong>{hyp.relatedExperimentIds.length}</strong></span>
                  </div>

                  {!isCurrent && onSetCurrentHypothesis && (
                    <button
                      type="button"
                      onClick={() => void onSetCurrentHypothesis(project.id, hyp.id).then(() => onNotice("Active hypothesis updated."))}
                      style={{
                        background: "none",
                        border: "1px solid var(--line)",
                        borderRadius: "4px",
                        padding: "2px 8px",
                        fontSize: "11px",
                        fontWeight: 600,
                        cursor: "pointer",
                      }}
                    >
                      Set as current
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* 6. AUTONOMOUS VALIDATION TRIGGER */}
      <section className="panel" style={{ borderRadius: "14px" }}>
        <header className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px" }}>
          <div>
            <h2 style={{ fontSize: "15px", margin: 0, display: "flex", alignItems: "center", gap: "8px" }}>
              <PlayCircle size={16} color="var(--accent)" /> Autonomous Validation Pass
            </h2>
            <span style={{ fontSize: "12px", color: "var(--muted)" }}>Iterate through candidate branches and experiments</span>
          </div>
          {onStartAutonomousValidation && (
            <Button
              type="button"
              variant="secondary"
              icon={<PlayCircle size={14} />}
              style={{ fontSize: "12px", padding: "6px 12px" }}
              disabled={isWorking || isAutonomousRunning}
              onClick={() => setIsAutonomousOpen(true)}
            >
              Configure mock pass
            </Button>
          )}
        </header>

        <div style={{ padding: "0 20px 20px 20px" }}>
          <p style={{ fontSize: "13px", color: "var(--muted)", margin: "0 0 12px 0", lineHeight: 1.5 }}>
            Automated passes stress-test the concept, isolate risky assumptions, and create candidate branches. All steps are logged transparently in history.
          </p>
        </div>
      </section>

      {/* MODALS & DRAWERS */}
      {isHypothesisModalOpen && (
        <HypothesisModal
          isOpen={isHypothesisModalOpen}
          hypothesis={editingHypothesis}
          defaultTargetCustomer={project.targetCustomer}
          isWorking={isWorking}
          onClose={() => setIsHypothesisModalOpen(false)}
          onSubmit={async (payload) => {
            if (editingHypothesis && onUpdateHypothesis) {
              await onUpdateHypothesis(project.id, editingHypothesis.id, payload as UpdateHypothesisPayload);
              onNotice("Hypothesis updated.");
            } else if (onCreateHypothesis) {
              await onCreateHypothesis(project.id, payload as CreateHypothesisPayload);
              onNotice("New hypothesis created.");
            }
            setIsHypothesisModalOpen(false);
          }}
        />
      )}

      {isDecisionModalOpen && onRecordDecision && (
        <DecisionRecordModal
          isOpen={isDecisionModalOpen}
          project={project}
          isWorking={isWorking}
          onClose={() => setIsDecisionModalOpen(false)}
          onSubmit={async (payload) => {
            await onRecordDecision(project.id, payload);
            setIsDecisionModalOpen(false);
            onNotice(`Recorded decision: ${payload.decision.toUpperCase().replaceAll("_", " ")}`);
          }}
        />
      )}

      {isSettingsModalOpen && onUpdateProject && onArchiveProject && onRestoreProject && onDeleteProject && (
        <ProjectSettingsModal
          isOpen={isSettingsModalOpen}
          project={project}
          isWorking={isWorking}
          onClose={() => setIsSettingsModalOpen(false)}
          onUpdate={async (payload) => {
            await onUpdateProject(project.id, payload);
          }}
          onArchive={async () => {
            await onArchiveProject(project.id);
          }}
          onRestore={async () => {
            await onRestoreProject(project.id);
          }}
          onDelete={async () => {
            await onDeleteProject(project.id);
            onNavigate?.("/projects");
          }}
          onNotice={onNotice}
        />
      )}

      {/* Autonomous Pass Configuration Modal */}
      {isAutonomousOpen && (
        <Modal
          isOpen={isAutonomousOpen}
          title="Configure autonomous validation pass"
          subtitle="Select goals and constraints for the automated decomposition pass."
          onClose={() => setIsAutonomousOpen(false)}
          maxWidth="640px"
        >
          <form onSubmit={handleExecuteAutonomousWorkflow} className="form-grid">
            <label>
              <span>Goal</span>
              <select value={autonomousGoal} onChange={(e) => setAutonomousGoal(e.target.value as AutonomousValidationGoal)}>
                {(Object.keys(goalLabels) as AutonomousValidationGoal[]).map((goal) => (
                  <option key={goal} value={goal}>{goalLabels[goal]}</option>
                ))}
              </select>
            </label>

            <label>
              <span>Maximum iterations</span>
              <select value={maxIterations} onChange={(e) => setMaxIterations(Number(e.target.value) as 1 | 3 | 5)}>
                <option value={1}>1 iteration</option>
                <option value={3}>3 iterations</option>
                <option value={5}>5 iterations</option>
              </select>
            </label>

            <label>
              <span>Constraints (optional)</span>
              <textarea
                rows={2}
                value={constraints}
                onChange={(e) => setConstraints(e.target.value)}
                placeholder="e.g. B2B only; SMB focus; low upfront CAC required"
              />
            </label>

            <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", marginTop: "12px" }}>
              <Button type="button" variant="secondary" onClick={() => setIsAutonomousOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" icon={<Sparkles size={14} />}>
                Start autonomous pass
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Live Semantic AI Progress Dialog */}
      <AiProgressDialog
        isOpen={isAutonomousRunning}
        title="Running Autonomous Validation Pass"
        subtitle={`Goal: ${goalLabels[autonomousGoal]}`}
        stages={autonomousStages}
        currentStageIndex={autonomousStageIdx}
        detailMessage="Analyzing assumption sensitivity and market signal strength..."
        isComplete={false}
      />

      {/* Evidence Source Detail Drawer */}
      <EvidenceSourceDrawer
        isOpen={Boolean(selectedDrawerEvidence || selectedDrawerSource)}
        evidence={selectedDrawerEvidence}
        source={selectedDrawerSource}
        onClose={() => {
          setSelectedDrawerEvidence(null);
          setSelectedDrawerSource(null);
        }}
      />
    </div>
  );
}

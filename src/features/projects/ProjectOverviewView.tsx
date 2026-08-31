import {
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
import { InfoTooltip } from "../../components/ui/InfoTooltip";
import { Modal } from "../../components/ui/Modal";
import { ProvenanceBadge } from "../../components/ui/ProvenanceBadge";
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

const autonomousStages = [
  "Decompose concept",
  "Identify risky assumptions",
  "Stress-test current hypothesis",
  "Explore adaptation",
  "Recommend next experiment",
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
  const [isAutonomousOpen, setIsAutonomousOpen] = useState(false);
  const [autonomousGoal, setAutonomousGoal] = useState<AutonomousValidationGoal>("validate_current_idea");
  const [maxIterations, setMaxIterations] = useState<1 | 3 | 5>(3);
  const [constraints, setConstraints] = useState("");

  // Modals state
  const [isHypothesisModalOpen, setIsHypothesisModalOpen] = useState(false);
  const [editingHypothesis, setEditingHypothesis] = useState<BusinessHypothesis | undefined>(undefined);
  const [isDecisionModalOpen, setIsDecisionModalOpen] = useState(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);

  function verdictBadge(decision: string) {
    if (decision === "build") return { label: "BUILD", color: "var(--good)" };
    if (decision === "pivot") return { label: "PIVOT", color: "var(--warn)" };
    if (decision === "stop") return { label: "STOP", color: "var(--bad)" };
    if (decision === "pause") return { label: "PAUSE", color: "var(--muted)" };
    if (decision === "research_more") return { label: "RESEARCH MORE", color: "var(--accent)" };
    return { label: "TEST DEMAND", color: "var(--accent)" };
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
        action: () => onNavigate?.(`/projects/${p.id}/evidence`),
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
    return {
      label: "Review contradictions",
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
  const strongestEv = project.evidence.length > 0 ? project.evidence[0] : null;
  const topRisk = project.risks.length > 0 ? project.risks[0] : null;
  const biggestUnknown =
    provenance?.biggestUnknown ??
    project.market.unresolvedQuestions[0] ??
    project.evidenceStrength[0]?.unresolvedQuestion ??
    "Unverified willingness to pay signal.";
  const nextActionText = provenance?.nextRecommendedAction ?? "Resolve the biggest remaining unknown before committing resources.";

  const latestAutonomousRun = project.autonomousRuns?.[0];
  const latestAutonomousBranch = latestAutonomousRun?.branchIds[0]
    ? project.branches.find((branch) => branch.id === latestAutonomousRun.branchIds[0])
    : undefined;

  const matchedSupportEv = provenance?.strongestSupport
    ? project.evidence.find(
        (e) =>
          e.summary.toLowerCase().includes(provenance.strongestSupport.toLowerCase()) ||
          provenance.strongestSupport.toLowerCase().includes(e.summary.toLowerCase())
      ) ?? strongestEv
    : strongestEv;

  return (
    <div className="workspace-stack" style={{ gap: "20px" }}>
      {/* Primary Decision Banner */}
      <section className="panel" style={{ padding: "20px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "16px", flexWrap: "wrap" }}>
          <div style={{ flex: 1, minWidth: "280px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "8px", flexWrap: "wrap" }}>
              {/* Confirmed Decision or Recommended Badge */}
              <span
                style={{
                  background: activeVerdict.color,
                  color: "var(--ink-inverted, #ffffff)",
                  fontWeight: 700,
                  fontSize: "12px",
                  padding: "3px 10px",
                  borderRadius: "4px",
                  letterSpacing: "0.5px",
                  display: "inline-flex",
                  alignItems: "center",
                }}
              >
                {hasExplicitUserDecision ? `Verdict: ${activeVerdict.label} (Confirmed)` : `Verdict: ${recommendedVerdict.label}`}
              </span>

              {hasExplicitUserDecision && (
                <span
                  style={{
                    fontSize: "11px",
                    background: "var(--surface-subtle)",
                    border: "1px solid var(--line)",
                    padding: "2px 8px",
                    borderRadius: "4px",
                    color: "var(--muted)",
                  }}
                >
                  Engine Recommendation: {recommendedVerdict.label}
                </span>
              )}

              <InfoTooltip
                title="Automated Recommendation vs User Decision"
                content="The engine calculates an automated verdict recommendation from logged evidence and experiment data. Builders can explicitly confirm or override this with a recorded decision."
              />

              <span style={{ fontSize: "13px", color: "var(--muted)", fontWeight: 600, display: "inline-flex", alignItems: "center" }}>
                {project.confidence}% confidence
                <InfoTooltip title="Confidence Score" content="Aggregated score based on logged evidence quality, experiment responses, and market signal." />
              </span>
              <ProvenanceBadge state={project.synthetic ? "synthetic" : "verified"} />

              {onUpdateProject && (
                <button
                  type="button"
                  onClick={() => setIsSettingsModalOpen(true)}
                  style={{
                    background: "none",
                    border: "none",
                    padding: "2px 6px",
                    color: "var(--muted)",
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "4px",
                    fontSize: "11.5px",
                  }}
                  title="Project settings & lifecycle"
                >
                  <Settings size={13} /> Settings
                </button>
              )}
            </div>

            <div style={{ display: "flex", alignItems: "baseline", gap: "8px", margin: "0 0 6px 0" }}>
              <h2 style={{ fontSize: "16px", margin: 0 }}>Active Hypothesis</h2>
              <span className="chip" style={{ fontSize: "10px" }}>{project.currentHypothesis.category.replaceAll("_", " ")}</span>
            </div>
            <p style={{ fontSize: "14px", color: "var(--ink)", margin: "0 0 10px 0", lineHeight: 1.5 }}>
              &ldquo;{project.currentHypothesis.statement}&rdquo;
            </p>
            {provenance?.verdictReason && (
              <p style={{ fontSize: "12px", color: "var(--muted)", margin: 0, fontStyle: "italic" }}>
                <strong>Rationale:</strong> {provenance.verdictReason}
              </p>
            )}

            {/* Record Decision Action Link */}
            {onRecordDecision && (
              <div style={{ marginTop: "12px" }}>
                <button
                  type="button"
                  onClick={() => setIsDecisionModalOpen(true)}
                  style={{
                    background: "var(--surface-subtle)",
                    border: "1px solid var(--line)",
                    padding: "4px 10px",
                    borderRadius: "6px",
                    fontSize: "12px",
                    fontWeight: 600,
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                  }}
                >
                  <CheckCircle2 size={13} color="var(--accent)" />
                  {hasExplicitUserDecision ? "Update recorded decision" : "Record / confirm decision"}
                </button>
              </div>
            )}
          </div>

          <div style={{ background: "var(--surface)", padding: "14px 18px", borderRadius: "8px", border: "1px solid var(--line)", minWidth: "240px" }}>
            <span style={{ fontSize: "11.5px", color: "var(--muted)", letterSpacing: "0.3px", display: "block", marginBottom: "4px" }}>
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

      {/* Multi-Hypothesis Management Section */}
      <section className="panel">
        <header className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <h2>Hypotheses</h2>
            <span>{project.hypotheses?.length ?? 0} tracked assumptions</span>
          </div>
          {onCreateHypothesis && (
            <button
              type="button"
              className="primary-action"
              style={{ fontSize: "12px", padding: "4px 10px", gap: "4px" }}
              onClick={() => {
                setEditingHypothesis(undefined);
                setIsHypothesisModalOpen(true);
              }}
            >
              <Plus size={14} /> New hypothesis
            </button>
          )}
        </header>

        <div className="card-list" style={{ padding: "16px 20px" }}>
          {project.hypotheses && project.hypotheses.length === 0 && (
            <p className="empty-inline">No hypotheses defined yet. Create your first hypothesis.</p>
          )}

          {project.hypotheses?.map((hyp) => {
            const isCurrent = hyp.id === project.currentHypothesis.id;

            return (
              <article
                className="data-card"
                key={hyp.id}
                style={{
                  border: isCurrent ? "1.5px solid var(--accent)" : "1px solid var(--line)",
                  background: isCurrent ? "var(--surface-subtle)" : "var(--surface)",
                }}
              >
                <div className="row-between">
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

                <strong style={{ fontSize: "14px", display: "block", margin: "8px 0 4px 0" }}>{hyp.statement}</strong>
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

      {/* Autonomous Validation Preview */}
      <section className="panel">
        <header className="panel-header">
          <div>
            <h2><PlayCircle size={16} color="var(--accent)" /> Autonomous Validation Preview</h2>
            <span>Frontend-only mock workflow</span>
          </div>
          {onStartAutonomousValidation && (
            <button
              type="button"
              onClick={() => setIsAutonomousOpen(true)}
              disabled={isWorking}
              style={{ fontSize: "12px", padding: "6px 12px" }}
            >
              <PlayCircle size={14} style={{ marginRight: "4px" }} /> Run autonomous validation
            </button>
          )}
        </header>
        <div className="panel-body">
          <p style={{ fontSize: "13px", color: "var(--muted)", margin: 0 }}>
            Mock validation passes can adapt the concept through branches, assumptions, and recommended experiments. They do not perform external research, create verified evidence, or change the project decision.
          </p>
          {latestAutonomousRun ? (
            <div className="data-card" aria-label="Latest autonomous run">
              <div className="row-between">
                <strong>Latest mock run</strong>
                <span className="status status-promising">Mock analysis</span>
              </div>
              <p><strong>Recommended direction:</strong> {latestAutonomousRun.summary}</p>
              <p><strong>Biggest unresolved risk:</strong> {latestAutonomousRun.unresolvedRisk}</p>
              <p><strong>Next experiment:</strong> {latestAutonomousRun.recommendedNextExperiment}</p>
              <div className="chip-row">
                <span>Decision recommendation: {latestAutonomousRun.recommendedDecision?.replaceAll("_", " ").toUpperCase()}</span>
                <span>Evidence status: unverified mock analysis</span>
                {latestAutonomousBranch && <span>Suggested branch: {latestAutonomousBranch.name}</span>}
              </div>
              {latestAutonomousBranch && (
                <button
                  type="button"
                  className="primary-action"
                  style={{ width: "fit-content", fontSize: "12px" }}
                  onClick={() => onNavigate?.(`/projects/${project.id}/branches`)}
                >
                  <GitBranch size={14} /> Inspect suggested branch
                </button>
              )}
            </div>
          ) : (
            <div className="summary-grid compact">
              {autonomousStages.map((stage, index) => (
                <div className="metric" key={stage}>
                  <span>Step {index + 1}</span>
                  <strong>{stage}</strong>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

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
                    <span>Status: <ProvenanceBadge state={matchedSupportEv?.status ?? "verified"} /></span>
                    <span>Strength: <strong>{matchedSupportEv?.strength ?? "strong"}</strong></span>
                  </div>
                </div>
              ) : strongestEv ? (
                <div>
                  <strong style={{ fontSize: "14px", display: "block", marginBottom: "4px", lineHeight: "1.4" }}>{strongestEv.summary}</strong>
                  <div style={{ display: "flex", gap: "10px", fontSize: "12px", color: "var(--muted)", marginTop: "8px" }}>
                    <span>Status: <ProvenanceBadge state={strongestEv.status} /></span>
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
                <h2><Beaker size={16} color="var(--accent)" /> Active experiment</h2>
                <span className="status status-promising">{activeExp.status.replaceAll("_", " ")}</span>
              </header>
              <div className="panel-body">
                <strong style={{ fontSize: "14px", display: "block", marginBottom: "6px", lineHeight: "1.4" }}>
                  {activeExp.type.replaceAll("_", " ")}: {activeExp.hypothesis}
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

      {/* Modals */}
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
            onNotice(`Recorded final decision: ${payload.decision.toUpperCase().replaceAll("_", " ")}`);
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

      {isAutonomousOpen && onStartAutonomousValidation && (
        <Modal
          isOpen={isAutonomousOpen}
          title="Autonomous validation preview"
          subtitle="Deterministic mock run. No external research or AI backend is active."
          onClose={() => setIsAutonomousOpen(false)}
          maxWidth="760px"
        >
          <form
            className="form-grid"
            style={{ padding: 0 }}
            onSubmit={async (event) => {
              event.preventDefault();
              await onStartAutonomousValidation(project.id, {
                goal: autonomousGoal,
                maxIterations,
                constraints: constraints.trim() || undefined,
              });
              setIsAutonomousOpen(false);
              onNotice("Mock autonomous validation completed. Suggested branch and run history were saved.");
            }}
          >
            <p style={{ fontSize: "13px", color: "var(--muted)", margin: 0, lineHeight: 1.5 }}>
              Analyzr can iterate on this business concept through structured validation passes while preserving evidence, assumptions, branches, and decisions. In this preview, confidence cannot increase from synthetic analysis alone.
            </p>
            <label>
              <span>Goal</span>
              <select value={autonomousGoal} onChange={(event) => setAutonomousGoal(event.target.value as AutonomousValidationGoal)}>
                {(Object.keys(goalLabels) as AutonomousValidationGoal[]).map((goal) => (
                  <option key={goal} value={goal}>{goalLabels[goal]}</option>
                ))}
              </select>
            </label>
            <label>
              <span>Maximum iterations</span>
              <select value={maxIterations} onChange={(event) => setMaxIterations(Number(event.target.value) as 1 | 3 | 5)}>
                <option value={1}>1</option>
                <option value={3}>3</option>
                <option value={5}>5</option>
              </select>
            </label>
            <label>
              <span>Constraints</span>
              <textarea
                rows={3}
                value={constraints}
                onChange={(event) => setConstraints(event.target.value)}
                placeholder="Europe first; B2B only; MVP must be buildable by a small team"
              />
            </label>
            <div className="data-card">
              <div className="row-between">
                <strong>Mock run timeline</strong>
                <span className="status status-unknown">Preview</span>
              </div>
              {autonomousStages.map((stage, index) => (
                <p key={stage}>{index + 1}. {stage}</p>
              ))}
              <p><strong>Mock analysis:</strong> Weakest assumption identified: willingness to pay.</p>
              <p><strong>Mock analysis:</strong> Candidate branch created: narrower ICP.</p>
              <p><strong>Mock analysis:</strong> Next required evidence: demand test.</p>
            </div>
            <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", flexWrap: "wrap" }}>
              <button type="button" onClick={() => setIsAutonomousOpen(false)}>Cancel</button>
              <button type="submit" className="primary-action" disabled={isWorking}>
                {isWorking ? "Saving mock run..." : "Start mock run"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

import {
  AlertTriangle,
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
  XCircle,
  Zap,
} from "lucide-react";
import { useState } from "react";
import type {
  AutonomousValidationGoal,
  BusinessHypothesis,
  BusinessProject,
  HypothesisStatus,
} from "../../domain/project";
import type { Evidence, EvidenceDimension, Source } from "../../domain/evidence";
import { ProvenanceBadge } from "../../components/ui/ProvenanceBadge";
import { computePreservationMetrics, decisionLabel } from "./projectCopy";
import { Button } from "../../components/ui/Button";
import { ConfidenceExplainer } from "../../components/ui/ConfidenceExplainer";
import { EvidenceSourceDrawer } from "../../components/ui/EvidenceSourceDrawer";
import { AiProgressDialog, type AiProgressStage } from "../../components/ui/AiProgressDialog";
import type {
  AddEvidencePayload,
  CreateHypothesisPayload,
  RecordDecisionPayload,
  StartAutonomousValidationPayload,
  UpdateHypothesisPayload,
  UpdateProjectPayload,
} from "../../services/contracts";
import { HypothesisModal } from "./components/HypothesisModal";
import { DecisionRecordModal } from "./components/DecisionRecordModal";
import { ProjectSettingsModal } from "./components/ProjectSettingsModal";
import { usesMockServices } from "../../services/serviceFactory";
import { startValidationBoard } from "../../services/mock/validationBoardService";
import { buildEightDimensionCertaintyBaseline } from "../../domain/certainty";
import { ensureInitialSwotEntries } from "../../services/swotService";
import {
  getProjectPipelineStatus,
  hasPendingRetry,
  runInitialAnalysisPipeline,
} from "../workspace/initialAnalysisPipeline";

interface ProjectOverviewViewProps {
  project: BusinessProject;
  isWorking: boolean;
  onNavigate?: (path: string) => void;
  onAddEvidence?: (projectId: string, payload: AddEvidencePayload) => Promise<BusinessProject>;
  onCreatePivotBranch?: () => Promise<void>;
  onRunResearch?: (id: string) => Promise<BusinessProject>;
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
  isDemoMode?: boolean;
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
  onAddEvidence,
  onCreatePivotBranch,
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
  isDemoMode = usesMockServices,
}: ProjectOverviewViewProps) {
  // Autonomous workflow state
  const [isAutonomousOpen, setIsAutonomousOpen] = useState(false);
  const [isAutonomousRunning, setIsAutonomousRunning] = useState(false);
  const [autonomousStageIdx, setAutonomousStageIdx] = useState(0);
  const [autonomousGoal, setAutonomousGoal] = useState<AutonomousValidationGoal>("validate_current_idea");
  const [maxIterations, setMaxIterations] = useState<1 | 3 | 5>(3);
  const [constraints, setConstraints] = useState("");

  // Quick Evidence Capture state (F-04)
  const [quickSummary, setQuickSummary] = useState("");
  const [quickDimension, setQuickDimension] = useState<EvidenceDimension>("customer_problem");
  const [quickRelationship, setQuickRelationship] = useState<"supports" | "contradicts">("supports");
  const [quickSourceTitle, setQuickSourceTitle] = useState("");
  const [isQuickLogging, setIsQuickLogging] = useState(false);

  // Modals & Drawers state
  const [isHypothesisModalOpen, setIsHypothesisModalOpen] = useState(false);
  const [editingHypothesis, setEditingHypothesis] = useState<BusinessHypothesis | undefined>(undefined);
  const [isDecisionModalOpen, setIsDecisionModalOpen] = useState(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [selectedDrawerEvidence, setSelectedDrawerEvidence] = useState<Evidence | null>(null);
  const [selectedDrawerSource, setSelectedDrawerSource] = useState<Source | null>(null);
  const [isRetryingPipeline, setIsRetryingPipeline] = useState(false);
  const [, setPipelineRefreshTick] = useState(0);

  const pipelineStatus = getProjectPipelineStatus(project.id);
  const showPendingRetryBanner = hasPendingRetry(pipelineStatus);

  async function handleRetryPendingPipeline() {
    if (isRetryingPipeline) return;
    setIsRetryingPipeline(true);
    try {
      await runInitialAnalysisPipeline(project, {
        runResearch: onRunResearch ? (id) => onRunResearch(id) : undefined,
        startValidationBoard: (id) => startValidationBoard(id),
        startAutonomousValidation: onStartAutonomousValidation
          ? (id) =>
              onStartAutonomousValidation(id, {
                goal: "validate_current_idea",
                maxIterations: 3,
              })
          : undefined,
        synthesizeDiagnosis: async (target) => {
          buildEightDimensionCertaintyBaseline(target);
          await ensureInitialSwotEntries(target);
        },
      });
      setPipelineRefreshTick((n) => n + 1);
      onNotice("Retried initial validation pipeline.");
    } finally {
      setIsRetryingPipeline(false);
    }
  }

  function verdictBadge(decision: string) {
    if (decision === "build") return { label: "BUILD", color: "var(--good, #34c759)", tone: "strong" as const };
    if (decision === "pivot") return { label: "PIVOT", color: "var(--warn, #ff9500)", tone: "promising" as const };
    if (decision === "stop") return { label: "STOP", color: "var(--bad, #ff3b30)", tone: "weak" as const };
    if (decision === "pause") return { label: "PAUSE", color: "var(--muted, #6e6e73)", tone: "unknown" as const };
    if (decision === "research_more") return { label: "RESEARCH MORE", color: "var(--accent, #0071e3)", tone: "promising" as const };
    return { label: "TEST MORE", color: "var(--accent, #0071e3)", tone: "promising" as const };
  }

  function resolvePrimaryCta(p: BusinessProject) {
    const linkedTest = (p.experiments ?? []).find(
      (experiment) => Boolean(p.currentHypothesis?.id) && experiment.hypothesisId === p.currentHypothesis?.id && experiment.status !== "complete"
    );
    if (linkedTest) {
      return {
        label: "Run the smallest test",
        headline: linkedTest.method,
        action: () => onNavigate?.(`/projects/${p.id}/validate`),
        icon: Beaker,
        isAsync: false,
      };
    }
    if (p.decision === "research_more" || p.evidence.length === 0) {
      return {
        label: "Explore sourced context",
        headline: "Research can refine the assumption; buyer action tests it.",
        action: () =>
          void onRunResearch?.(p.id)
            .then(() => onNotice("Market research run completed."))
            .catch((error: unknown) =>
              onNotice(error instanceof Error ? error.message : "Could not run market research.")
            ),
        icon: Sparkles,
        isAsync: true,
      };
    }
    if (p.decision === "test_demand") {
      return {
        label: "Launch validation test",
        headline: `Validate ${(p.currentHypothesis?.category ?? "demand").replaceAll("_", " ")} assumption`,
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
        headline: "Review the linked buyer-action result before building",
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
    if (p.decision === "stop") {
      return {
        label: "Review stop decision",
        headline: "Stop work on this idea and preserve the test record",
        action: () => onNavigate?.(`/projects/${p.id}/dossier`),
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
  const unsupportedHistoricalBuild = project.userDecision === "build" && project.recommendedDecision !== "build";
  const recommendedVerdict = verdictBadge(project.recommendedDecision ?? (unsupportedHistoricalBuild ? "test_demand" : project.decision));
  const activeVerdict = verdictBadge(project.decision);
  const hasExplicitUserDecision = Boolean(project.userDecision) && !unsupportedHistoricalBuild;
  const cta = resolvePrimaryCta(project);
  const CtaIcon = cta.icon;

  const activeExp = (project.experiments ?? []).find((e) => e.status === "running" || e.status === "needs_review") ?? project.experiments?.[0];
  const riskiestHypothesis = (project.hypotheses ?? []).find((hypothesis) => hypothesis.riskiest) ?? project.currentHypothesis;
  const linkedExperiments = (project.experiments ?? []).filter((experiment) => experiment.hypothesisId === riskiestHypothesis?.id);
  const nextExperiment = linkedExperiments.find((experiment) => experiment.status !== "complete") ?? linkedExperiments[0];
  const resultExperiment = linkedExperiments.find((experiment) => experiment.status === "complete" && experiment.resultOutcome);
  const evidenceLanes = {
    assumptions: (project.evidence ?? []).filter((evidence) => evidence.kind === "assumption" || (!evidence.kind && ["synthetic", "inferred", "discovered"].includes(evidence.status))).length,
    research: (project.evidence ?? []).filter((evidence) => evidence.kind === "external_research" || (!evidence.kind && evidence.status === "retrieved")).length,
    statements: (project.evidence ?? []).filter((evidence) => evidence.kind === "customer_statement" || (!evidence.kind && evidence.status === "user_supplied")).length,
    behavior: (project.evidence ?? []).filter((evidence) => evidence.kind === "observed_behavior" || evidence.kind === "committed_value").length,
  };
  const topRisks = (project.risks ?? []).slice(0, 3);
  const biggestUnknown =
    provenance?.biggestUnknown ??
    project.market?.unresolvedQuestions?.[0] ??
    project.evidenceStrength[0]?.unresolvedQuestion ??
    "Willingness to pay remains unvalidated.";
  const nextActionText = provenance?.nextRecommendedAction ?? "Run 5 customer discovery interviews to test pricing and urgency.";

  const latestAutonomousRun = project.autonomousRuns?.[0];
  const latestAutonomousBranch = latestAutonomousRun?.branchIds?.[0]
    ? (project.branches ?? []).find((b) => b.id === latestAutonomousRun.branchIds[0])
    : undefined;

  // Top supporting evidence items (up to 3)
  const topSupportingEvidence = (project.evidence ?? [])
    .filter((e) => e.status !== "contradictory")
    .slice(0, 3);

  function handleOpenEvidenceDetail(ev: Evidence) {
    const src = (project.sources ?? []).find((s) => s.id === ev.sourceId) ?? null;
    setSelectedDrawerEvidence(ev);
    setSelectedDrawerSource(src);
  }

  async function executeAutonomousWorkflow() {
    if (!onStartAutonomousValidation || isAutonomousRunning) return;

    setIsAutonomousOpen(true);
    setIsAutonomousRunning(true);
    setAutonomousStageIdx(0);

    const stepInterval = isDemoMode ? window.setInterval(() => {
      setAutonomousStageIdx((prev) => {
        if (prev < autonomousStages.length - 1) return prev + 1;
        if (stepInterval !== null) window.clearInterval(stepInterval);
        return prev;
      });
    }, 600) : null;

    try {
      const updatedProject = await onStartAutonomousValidation(project.id, {
        goal: autonomousGoal,
        maxIterations,
        constraints: constraints.trim() || undefined,
      });
      if (stepInterval !== null) window.clearInterval(stepInterval);
      if (isDemoMode) {
        setAutonomousStageIdx(autonomousStages.length - 1);
        onNotice("Mock validation pass complete. Review its synthetic recommendations.");
      } else {
        const status = updatedProject.autonomousRuns?.[0]?.status;
        onNotice(status === "running"
          ? "Validation board is running. Follow progress on the Board tab."
          : status === "completed"
            ? "Validation board completed. Review the recorded results on the Board tab."
            : status === "failed"
              ? "The latest validation board run failed. Review task errors on the Board tab."
            : "Validation board queued. Follow progress on the Board tab.");
        onNavigate?.(`/projects/${project.id}/board`);
      }
    } catch (error) {
      if (stepInterval !== null) window.clearInterval(stepInterval);
      onNotice(`Could not start validation: ${error instanceof Error ? error.message : "Try again."}`);
    } finally {
      setIsAutonomousRunning(false);
    }
  }

  async function handleExecuteAutonomousWorkflow(e: React.FormEvent) {
    e.preventDefault();
    await executeAutonomousWorkflow();
  }

  function inferQuickRelationship(text: string): "supports" | "contradicts" {
    const lower = text.toLowerCase();
    if (/(?:\bwon't\b|\bwont\b|\bexpensive\b|\balready use\b|\bno budget\b|\bnot interested\b)/.test(lower)) {
      return "contradicts";
    }
    return "supports";
  }

  function resolveQuickHypothesisId(p: BusinessProject, dimension: EvidenceDimension): string {
    const categoryMap: Record<EvidenceDimension, string> = {
      customer_problem: "problem",
      demand: "demand",
      willingness_to_pay: "willingness_to_pay",
      differentiation: "positioning",
      acquisition: "acquisition",
      economics: "willingness_to_pay",
      market: "demand",
    };
    const targetCategory = categoryMap[dimension];
    const matched = (p.hypotheses ?? []).find(
      (h) => h.category === targetCategory || (h.category as string) === dimension
    );
    return matched?.id ?? p.currentHypothesis?.id ?? "";
  }

  async function handleQuickCapture(e: React.FormEvent) {
    e.preventDefault();
    if (!quickSummary.trim() || !onAddEvidence || isQuickLogging) return;

    const targetHypothesisId = resolveQuickHypothesisId(project, quickDimension);
    try {
      setIsQuickLogging(true);
      await onAddEvidence(project.id, {
        claimText: quickSummary.trim(),
        dimension: quickDimension,
        summary: quickSummary.trim(),
        sourceTitle: quickSourceTitle.trim() || "Discovery Note",
        sourceType: "interview",
        status: quickRelationship === "contradicts" ? "contradictory" : "user_supplied",
        evidenceKind: "customer_statement",
        strength: "strong",
        hypothesisId: targetHypothesisId,
        relationship: quickRelationship,
      });
      setQuickSummary("");
      onNotice("Quick evidence captured and linked to active hypothesis.");
    } catch (err) {
      onNotice(err instanceof Error ? err.message : "Failed to capture quick evidence. Please try again.");
    } finally {
      setIsQuickLogging(false);
    }
  }

  // Grounded founder preservation metrics (empirically derived from project state, never fabricated hardcoded dollars)
  const { invalidatedAssumptionsCount, sprintsPreserved } = computePreservationMetrics(project);

  return (
    <div className="workspace-stack" style={{ gap: "20px" }}>
      {showPendingRetryBanner && pipelineStatus && (
        <section
          className="panel"
          role="status"
          aria-label="Automated pipeline status"
          style={{
            padding: "14px 18px",
            borderRadius: "14px",
            border: "1px solid var(--warn)",
            background: "var(--warn-soft)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px",
            flexWrap: "wrap",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px", fontSize: "13px", color: "var(--ink)" }}>
            <AlertTriangle size={16} color="var(--warn)" />
            <div>
              <strong>Pending retry:</strong>{" "}
              {[
                pipelineStatus.research === "pending_retry" ? "Market Research" : null,
                pipelineStatus.board === "pending_retry" ? "Validation Board" : null,
                pipelineStatus.diagnosis === "pending_retry" ? "Strategic Diagnosis & SWOT" : null,
              ]
                .filter(Boolean)
                .join(", ")}{" "}
              did not finish cleanly during initial setup. You can continue exploring or retry now.
            </div>
          </div>
          <Button
            type="button"
            variant="secondary"
            disabled={isWorking || isRetryingPipeline}
            onClick={() => void handleRetryPendingPipeline()}
          >
            {isRetryingPipeline ? "Retrying..." : "Retry pending steps"}
          </Button>
        </section>
      )}

      {/* 1. EXECUTIVE DECISION HERO (Consolidated Executive Decision, Stepper & Prioritized Actions) */}
      <section
        className="panel decision-hero-panel"
        aria-label="Next decision"
        style={{
          padding: "24px",
          borderRadius: "var(--radius-lg, 18px)",
          border: "1px solid var(--line)",
          background: "var(--surface)",
          display: "flex",
          flexDirection: "column",
          gap: "20px",
        }}
      >
        {/* Top Row: Unified Hero Status Bar (F-10) */}
        <div
          className="hero-status-bar"
          data-testid="hero-status-bar"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: "12px",
            padding: "8px 14px",
            background: "var(--surface-subtle, rgba(0, 0, 0, 0.02))",
            borderRadius: "12px",
            border: "1px solid var(--line)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
            <span
              style={{
                color: (hasExplicitUserDecision ? activeVerdict : recommendedVerdict).color,
                fontWeight: 800,
                fontSize: "12px",
                padding: "4px 12px",
                borderRadius: "var(--radius)",


                display: "inline-flex",
                alignItems: "center",
              }}
            >
              {hasExplicitUserDecision ? `Verdict: ${activeVerdict.label} (Confirmed)` : `Verdict: ${recommendedVerdict.label}`}
            </span>

            <span
              className={`status status-${project.health || "unknown"}`}
              style={{
                fontSize: "11.5px",
                padding: "3px 10px",
                borderRadius: "var(--radius)",
                display: "inline-flex",
                alignItems: "center",
              }}
            >
              {project.stage.replaceAll("_", " ").toUpperCase()}
            </span>

            <ProvenanceBadge state={(project.evidence ?? []).some((evidence) => evidence.status === "verified") ? "verified" : "unverified"} />
            {unsupportedHistoricalBuild && (
              <small style={{ color: "var(--warn)", fontSize: "12px" }}>
                Earlier BUILD choice is not supported by the current linked test.
              </small>
            )}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            {hasExplicitUserDecision && (
              <span style={{ fontSize: "12px", color: "var(--muted)", display: "inline-flex", alignItems: "center", gap: "4px" }}>
                <span>AI Signal:</span>
                <strong style={{ color: "var(--ink)" }}>{recommendedVerdict.label}</strong>
              </span>
            )}

            {onUpdateProject && (
              <Button
                type="button"
                variant="ghost"
                icon={<Settings size={13} />}
                style={{ fontSize: "12px", padding: "4px 10px", borderRadius: "var(--radius)" }}
                onClick={() => setIsSettingsModalOpen(true)}
                title="Project settings"
              >
                Settings
              </Button>
            )}
          </div>
        </div>

        {/* Active Hypothesis Heading & Rationale */}
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
            <h2 style={{ fontSize: "14px", fontWeight: 600, color: "var(--muted)", margin: 0 }}>
              Active Hypothesis ({project.currentHypothesis?.category ? project.currentHypothesis.category.replaceAll("_", " ") : "Core"})
            </h2>
          </div>
          <div style={{ fontSize: "18px", fontWeight: 700, margin: "0 0 6px 0", color: "var(--ink)", lineHeight: 1.4 }}>
            &ldquo;{project.currentHypothesis?.statement ?? project.originalIdea}&rdquo;
          </div>
          {provenance?.verdictReason && (
            <p style={{ fontSize: "13px", color: "var(--muted)", margin: 0, lineHeight: 1.45 }}>
              <strong>Verdict Rationale:</strong> {provenance.verdictReason}
            </p>
          )}
        </div>

        {/* Integrated Founder Preservation Banner (STOP) */}
        {project.decision === "stop" && (
          <div
            style={{
              padding: "16px 20px",
              borderRadius: "var(--radius, 12px)",
              border: "1px solid var(--line)",
              background: "var(--bad-soft)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "6px" }}>
              <span
                style={{
                  fontSize: "11px",
                  fontWeight: 750,


                  padding: "2px 8px",
                  borderRadius: "var(--radius)",
                  background: "var(--surface-solid)",
                  color: "var(--bad)",
                }}
              >
                Decision: Stop
              </span>
              <span style={{ fontSize: "12px", color: "var(--muted)" }}>Capital & Runway Protected</span>
            </div>
            <h3 style={{ fontSize: "16px", fontWeight: 700, margin: "0 0 4px 0", color: "var(--ink)" }}>
              Do not invest further in this version of the idea
            </h3>
            <p style={{ fontSize: "13px", color: "var(--muted)", margin: "0 0 10px 0", lineHeight: 1.5 }}>
              The recorded result and rationale support stopping this path. Review the dossier before deciding whether a separate hypothesis is worth testing.
            </p>
            <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "center" }}>
              <span
                className="tabular"
                style={{
                  fontSize: "12px",
                  padding: "3px 8px",
                  borderRadius: "6px",
                  background: "var(--surface-solid)",
                  color: "var(--bad)",
                  fontWeight: 650,
                }}
              >
                {invalidatedAssumptionsCount} fatal assumption{invalidatedAssumptionsCount === 1 ? "" : "s"} resolved pre-code
              </span>
              <span
                className="tabular"
                style={{
                  fontSize: "12px",
                  padding: "3px 8px",
                  borderRadius: "6px",
                  background: "rgba(0, 113, 227, 0.08)",
                  color: "var(--accent)",
                  fontWeight: 650,
                }}
              >
                ~{sprintsPreserved} engineering sprint{sprintsPreserved === 1 ? "" : "s"} runway preserved
              </span>
            </div>
          </div>
        )}

        {/* Integrated Founder Preservation Banner (PIVOT) */}
        {project.decision === "pivot" && (
          <div
            style={{
              padding: "16px 20px",
              borderRadius: "var(--radius, 12px)",
              border: "1px solid var(--line)",
              background: "var(--warn-soft)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "6px" }}>
              <span
                style={{
                  fontSize: "11px",
                  fontWeight: 750,


                  padding: "2px 8px",
                  borderRadius: "var(--radius)",
                  background: "rgba(255, 149, 0, 0.15)",
                  color: "var(--warn)",
                }}
              >
                Opportunity Repositioning
              </span>
              <span style={{ fontSize: "12px", color: "var(--muted)" }}>Iterative Pivot Readiness</span>
            </div>
            <h3 style={{ fontSize: "16px", fontWeight: 700, margin: "0 0 4px 0", color: "var(--ink)" }}>
              Consider a narrower buyer or problem
            </h3>
            <p style={{ fontSize: "13px", color: "var(--muted)", margin: "0 0 10px 0", lineHeight: 1.5 }}>
              The current test did not establish enough buyer commitment. Save a draft branch now, then define an alternative buyer or offer before testing.
            </p>
            <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "center" }}>
              <span
                className="tabular"
                style={{
                  fontSize: "12px",
                  padding: "3px 8px",
                  borderRadius: "6px",
                  background: "rgba(255, 149, 0, 0.12)",
                  color: "var(--warn)",
                  fontWeight: 650,
                }}
              >
                {invalidatedAssumptionsCount} fatal assumption{invalidatedAssumptionsCount === 1 ? "" : "s"} resolved pre-code
              </span>
              <span
                className="tabular"
                style={{
                  fontSize: "12px",
                  padding: "3px 8px",
                  borderRadius: "6px",
                  background: "rgba(0, 113, 227, 0.08)",
                  color: "var(--accent)",
                  fontWeight: 650,
                }}
              >
                ~{sprintsPreserved} engineering sprint{sprintsPreserved === 1 ? "" : "s"} runway preserved
              </span>
            </div>
          </div>
        )}

        {/* Embedded 3-Step Progress Stepper (Assumption -> Test -> Verdict) */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))",
            gap: "12px",
            background: "var(--surface-subtle, rgba(0,0,0,0.025))",
            padding: "14px",
            borderRadius: "var(--radius, 12px)",
            border: "1px solid var(--line)",
          }}
        >
          <div>
            <span style={{ color: "var(--muted)", fontSize: "11px", fontWeight: 650, textTransform: "uppercase", letterSpacing: "0.4px" }}>
              1 · Assumption
            </span>
            <p style={{ fontWeight: 650, fontSize: "12.5px", margin: "4px 0", color: "var(--ink)" }}>
              {riskiestHypothesis?.statement ?? "No active hypothesis"}
            </p>
            <small style={{ color: "var(--muted)", fontSize: "11.5px", display: "block" }}>
              {riskiestHypothesis?.riskRationale || riskiestHypothesis?.unresolvedQuestion || "Riskiest customer assumption."}
            </small>
          </div>

          <div>
            <span style={{ color: "var(--muted)", fontSize: "11px", fontWeight: 650, textTransform: "uppercase", letterSpacing: "0.4px" }}>
              2 · Test
            </span>
            <p style={{ fontWeight: 650, fontSize: "12.5px", margin: "4px 0", color: "var(--ink)" }}>
              {nextExperiment?.method || "Define one buyer test linked to this hypothesis."}
            </p>
            {nextExperiment?.decisionRule ? (
              <small style={{ color: "var(--muted)", fontSize: "11.5px", display: "block" }} className="tabular">
                Success: ≥{nextExperiment.decisionRule.successThreshold} · Failure: ≤{nextExperiment.decisionRule.failureThreshold} · Min: {nextExperiment.decisionRule.minimumSampleSize} buyers
              </small>
            ) : (
              <small style={{ color: "var(--muted)", fontSize: "11.5px", display: "block" }}>
                Set thresholds before running.
              </small>
            )}
          </div>

          <div>
            <span style={{ color: "var(--muted)", fontSize: "11px", fontWeight: 650, textTransform: "uppercase", letterSpacing: "0.4px" }}>
              3 · Verdict
            </span>
            <p style={{ margin: "4px 0", fontWeight: 650, fontSize: "12.5px", color: "var(--ink)" }}>
              {resultExperiment ? `${resultExperiment.resultOutcome}: ${resultExperiment.decision?.replaceAll("_", " ") || project.recommendedDecision?.replaceAll("_", " ") || "test more"}` : "Awaiting a measured result"}
            </p>
            <small style={{ color: "var(--muted)", fontSize: "11.5px", display: "block" }}>
              {resultExperiment?.decisionReason || "Public research and customer statements give context; buyer behavior changes the build decision."}
            </small>
          </div>
        </div>

        {/* Next Best Action Context (shown in active/in-flight/build states) */}
        {project.decision !== "stop" && project.decision !== "pivot" && (
          <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12px", color: "var(--accent)" }}>
              <Sparkles size={13} /> <span style={{ fontWeight: 800, letterSpacing: "0.8px", textTransform: "uppercase", fontSize: "11px" }}>NEXT BEST ACTION:</span> <span style={{ color: "var(--ink)", fontWeight: 700 }}>{cta.headline}</span>
            </div>
            <p style={{ fontSize: "13px", color: "var(--muted)", margin: 0, lineHeight: 1.45 }}>
              {nextActionText}
            </p>
          </div>
        )}

        {/* Executive Action Bar (<=3 Actions complying with Miller's law) */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "12px", borderTop: "1px solid var(--line)", paddingTop: "16px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
            {/* Action 1: Primary Action Pill */}
            {project.decision === "stop" ? (
              <Button
                type="button"
                variant="primary"
                icon={<FileText size={14} />}
                style={{ borderRadius: "var(--radius)", padding: "10px 20px", fontSize: "13.5px" }}
                onClick={() => onNavigate?.(`/projects/${project.id}/dossier`)}
              >
                Review decision dossier <ArrowRight size={14} />
              </Button>
            ) : project.decision === "pivot" ? (
              <Button
                type="button"
                variant="primary"
                icon={<GitBranch size={14} />}
                style={{ borderRadius: "var(--radius)", padding: "10px 20px", fontSize: "13.5px" }}
                disabled={isWorking}
                onClick={() => {
                  if (onCreatePivotBranch) void onCreatePivotBranch();
                  else onNavigate?.(`/projects/${project.id}/branches`);
                }}
              >
                Create draft pivot branch <ArrowRight size={14} />
              </Button>
            ) : (
              <Button
                type="button"
                variant="primary"
                icon={isWorking && cta.isAsync ? <Loader2 className="spin" size={15} /> : <CtaIcon size={15} />}
                style={{ borderRadius: "var(--radius)", padding: "10px 20px", fontSize: "13.5px" }}
                disabled={isWorking || cta.isAsync && !onRunResearch}
                onClick={cta.action}
              >
                {cta.label} <ArrowRight size={14} />
              </Button>
            )}

            {/* Action 2: Secondary Strategic Action */}
            {project.decision === "stop" ? (
              <Button
                type="button"
                variant="secondary"
                icon={<GitBranch size={14} />}
                style={{ borderRadius: "var(--radius)", padding: "10px 18px", fontSize: "13px" }}
                disabled={isWorking}
                onClick={() => {
                  if (onCreatePivotBranch) void onCreatePivotBranch();
                  else onNavigate?.(`/projects/${project.id}/branches`);
                }}
              >
                Create separate draft hypothesis
              </Button>
            ) : project.decision === "pivot" ? (
              <Button
                type="button"
                variant="secondary"
                icon={<GitBranch size={14} />}
                style={{ borderRadius: "var(--radius)", padding: "10px 18px", fontSize: "13px" }}
                onClick={() => onNavigate?.(`/projects/${project.id}/branches`)}
              >
                Review alternative branches
              </Button>
            ) : project.decision === "build" ? (
              <Button
                type="button"
                variant="secondary"
                icon={<FileText size={14} />}
                style={{ borderRadius: "var(--radius)", padding: "10px 18px", fontSize: "13px" }}
                onClick={() => onNavigate?.(`/projects/${project.id}/dossier`)}
              >
                Review decision dossier
              </Button>
            ) : (
              <Button
                type="button"
                variant="secondary"
                icon={<GitBranch size={14} />}
                style={{ borderRadius: "var(--radius)", padding: "10px 18px", fontSize: "13px" }}
                onClick={() => onNavigate?.(`/projects/${project.id}/branches`)}
              >
                Review alternative branches
              </Button>
            )}
          </div>

          {/* Action 3: Progressive Disclosure / Decision Override */}
          {onRecordDecision && (
            <Button
              type="button"
              variant="ghost"
              style={{ fontSize: "12.5px", padding: "8px 14px", borderRadius: "var(--radius)" }}
              onClick={() => setIsDecisionModalOpen(true)}
            >
              Record / confirm decision
            </Button>
          )}
        </div>

        {/* Footer Evidence Lanes with Tabular Numbers */}
        <div style={{ display: "flex", gap: "16px", flexWrap: "wrap", borderTop: "1px solid var(--line-subtle, rgba(0,0,0,0.05))", paddingTop: "12px", fontSize: "12px" }}>
          <button type="button" onClick={() => onNavigate?.(`/projects/${project.id}/evidence`)} style={{ background: "none", border: 0, color: "var(--muted)", cursor: "pointer", padding: 0 }}>
            Assumptions <strong className="tabular" style={{ color: "var(--ink)" }}>{evidenceLanes.assumptions}</strong>
          </button>
          <button type="button" onClick={() => onNavigate?.(`/projects/${project.id}/research`)} style={{ background: "none", border: 0, color: "var(--muted)", cursor: "pointer", padding: 0 }}>
            Sourced research <strong className="tabular" style={{ color: "var(--ink)" }}>{evidenceLanes.research}</strong>
          </button>
          <button type="button" onClick={() => onNavigate?.(`/projects/${project.id}/evidence`)} style={{ background: "none", border: 0, color: "var(--muted)", cursor: "pointer", padding: 0 }}>
            Customer statements <strong className="tabular" style={{ color: "var(--ink)" }}>{evidenceLanes.statements}</strong>
          </button>
          <button type="button" onClick={() => onNavigate?.(`/projects/${project.id}/evidence`)} style={{ background: "none", border: 0, color: "var(--muted)", cursor: "pointer", padding: 0 }}>
            Observed behavior <strong className="tabular" style={{ color: "var(--ink)" }}>{evidenceLanes.behavior}</strong>
          </button>
        </div>
      </section>

      {/* 2. CONFIDENCE EXPLAINABILITY BAR */}
      <ConfidenceExplainer project={project} defaultExpanded={false} />

      {/* 2.5 QUICK EVIDENCE CAPTURE BAR (F-04) */}
      {onAddEvidence && (
        <section
          className="panel quick-evidence-panel"
          data-testid="quick-evidence-panel"
          style={{
            borderRadius: "var(--radius-lg, 16px)",
            padding: "16px 20px",
            background: "var(--surface-subtle)",
            border: "1px solid var(--line)",
          }}
        >
          <form onSubmit={handleQuickCapture} style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "4px",
                    fontSize: "11px",
                    fontWeight: 750,


                    color: "var(--accent)",
                    background: "var(--accent-soft)",
                    padding: "2px 8px",
                    borderRadius: "var(--radius)",
                  }}
                >
                  <Zap size={12} /> Quick Evidence Capture
                </span>
                <span style={{ fontSize: "12px", color: "var(--muted)" }}>
                  Log customer quote or observation directly in 1 step
                </span>
              </div>
              <button
                type="button"
                onClick={() => onNavigate?.(`/projects/${project.id}/evidence`)}
                style={{
                  background: "none",
                  border: "none",
                  color: "var(--accent)",
                  fontSize: "12px",
                  fontWeight: 600,
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "4px",
                }}
              >
                Open Full Evidence Ledger &rarr;
              </button>
            </div>

            <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
              <div style={{ flex: "1 1 320px", minWidth: "240px" }}>
                <input
                  type="text"
                  required
                  value={quickSummary}
                  onChange={(e) => {
                    const val = e.target.value;
                    setQuickSummary(val);
                    setQuickRelationship(inferQuickRelationship(val));
                  }}
                  placeholder='Quote or observation, e.g. "Buyer unwilling to switch without SSO integration"'
                  aria-label="Quick evidence summary"
                  style={{
                    width: "100%",
                    padding: "10px 14px",
                    fontSize: "13.5px",
                    borderRadius: "10px",
                    border: "1px solid var(--line)",
                    background: "var(--surface-solid, #ffffff)",
                    color: "var(--ink)",
                  }}
                />
              </div>

              <select
                aria-label="Quick evidence dimension"
                value={quickDimension}
                onChange={(e) => setQuickDimension(e.target.value as EvidenceDimension)}
                style={{
                  padding: "10px 12px",
                  fontSize: "12.5px",
                  fontWeight: 600,
                  borderRadius: "10px",
                  border: "1px solid var(--line)",
                  background: "var(--surface-solid, #ffffff)",
                  color: "var(--ink)",
                  cursor: "pointer",
                }}
              >
                <option value="customer_problem">Problem Urgency</option>
                <option value="demand">Demand Signal</option>
                <option value="willingness_to_pay">Willingness to Pay</option>
                <option value="differentiation">Differentiation</option>
                <option value="acquisition">Acquisition</option>
                <option value="economics">Unit Economics</option>
                <option value="market">Market Size</option>
              </select>

              <input
                type="text"
                aria-label="Quick evidence source"
                value={quickSourceTitle}
                onChange={(e) => setQuickSourceTitle(e.target.value)}
                placeholder="Discovery Note (default)"
                style={{
                  width: "160px",
                  padding: "10px 12px",
                  fontSize: "12.5px",
                  borderRadius: "10px",
                  border: "1px solid var(--line)",
                  background: "var(--surface-solid, #ffffff)",
                  color: "var(--ink)",
                }}
              />

              <button
                type="button"
                aria-label={`Toggle evidence relationship, currently ${quickRelationship}`}
                aria-pressed={quickRelationship === "supports"}
                onClick={() => setQuickRelationship((prev) => (prev === "supports" ? "contradicts" : "supports"))}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "9px 14px",
                  borderRadius: "10px",
                  border: `1px solid ${quickRelationship === "supports" ? "rgba(52, 199, 89, 0.4)" : "rgba(255, 59, 48, 0.4)"}`,
                  background: quickRelationship === "supports" ? "var(--good-soft)" : "var(--bad-soft)",
                  color: quickRelationship === "supports" ? "var(--good)" : "var(--bad)",
                  fontSize: "12.5px",
                  fontWeight: 700,
                  cursor: "pointer",
                  transition: "all 0.15s ease",
                }}
              >
                {quickRelationship === "supports" ? <CheckCircle2 size={13} /> : <XCircle size={13} />}
                {quickRelationship === "supports" ? "Supports" : "Contradicts"}
              </button>

              <Button
                type="submit"
                variant="primary"
                disabled={!quickSummary.trim() || isQuickLogging || isWorking}
                style={{ padding: "10px 18px", fontSize: "13px", borderRadius: "10px" }}
              >
                {isQuickLogging ? "Logging..." : "Quick Log"}
              </Button>
            </div>
          </form>
        </section>
      )}

      {/* 3. DECISION INTELLIGENCE GRID (What we know & What we don't know) */}
      <div className="project-overview-columns">
        {/* Left: Strongest Evidence Proof Points */}
        <section className="panel" style={{ borderRadius: "var(--radius-lg, 18px)" }}>
          <header className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px" }}>
            <div>
              <h2 style={{ fontSize: "15px", margin: 0, display: "flex", alignItems: "center", gap: "8px" }}>
                <CheckCircle2 size={16} color="var(--good, #34c759)" /> Strongest Evidence
              </h2>
              <span style={{ fontSize: "12px", color: "var(--muted)" }}><strong className="tabular">{project.evidence?.length ?? 0}</strong> total signals</span>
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
                No supporting records logged yet. Public research adds context; buyer actions require a linked test.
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
                      borderRadius: "var(--radius, 12px)",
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
        <section className="panel" style={{ borderRadius: "var(--radius-lg, 18px)" }}>
          <header className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px" }}>
            <div>
              <h2 style={{ fontSize: "15px", margin: 0, display: "flex", alignItems: "center", gap: "8px" }}>
                <HelpCircle size={16} color="var(--warn, #ff9500)" /> Biggest Unknown & Risks
              </h2>
              <span style={{ fontSize: "12px", color: "var(--muted)" }}><strong className="tabular">{project.risks?.length ?? 0}</strong> tracked risks</span>
            </div>
          </header>

          <div style={{ padding: "0 20px 20px 20px", display: "grid", gap: "12px" }}>
            {/* Primary Blocker Card */}
            <div
              style={{
                padding: "12px 14px",
                borderRadius: "var(--radius, 12px)",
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
            {topRisks.length === 0 && (
              <p style={{ margin: 0, fontSize: "12px", color: "var(--muted)" }}>
                No open validation risks are linked to this project’s hypotheses.
              </p>
            )}
            {topRisks.map((risk) => (
              <div
                key={risk.id}
                style={{
                  padding: "12px 14px",
                  borderRadius: "var(--radius, 12px)",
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
        <section className="panel" style={{ borderRadius: "var(--radius-lg, 18px)" }}>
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
      <section className="panel" style={{ borderRadius: "var(--radius-lg, 18px)" }}>
        <header className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px" }}>
          <div>
            <h2 style={{ fontSize: "15px", margin: 0 }}>Hypotheses & Assumptions</h2>
            <span style={{ fontSize: "12px", color: "var(--muted)" }}><strong className="tabular">{project.hypotheses?.length ?? 0}</strong> tracked assumptions</span>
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
            const isCurrent = hyp.id === project.currentHypothesis?.id;

            return (
              <article
                className="data-card"
                key={hyp.id}
                style={{
                  border: isCurrent ? "1px solid var(--accent)" : "1px solid var(--line)",
                  boxShadow: isCurrent ? "0 0 0 1px var(--accent)" : "none",
                  background: isCurrent ? "var(--surface-subtle)" : "var(--surface)",
                  borderRadius: "var(--radius, 12px)",
                  padding: "14px 16px",
                }}
              >
                <div className="row-between" style={{ marginBottom: "6px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    <span className="chip" style={{ fontSize: "11px" }}>{(hyp.category ?? "problem").replaceAll("_", " ")}</span>
                    {isCurrent && (
                      <span className="chip" style={{ background: "var(--accent-soft)", color: "var(--accent)", fontWeight: 700, fontSize: "11px" }}>
                        <Star size={10} style={{ fill: "currentColor" }} /> CURRENT
                      </span>
                    )}
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    {onUpdateHypothesisStatus ? (
                      <select
                        value={hyp.status ?? "untested"}
                        onChange={(e) =>
                          void onUpdateHypothesisStatus(project.id, hyp.id, e.target.value as HypothesisStatus).catch(
                            (error: unknown) =>
                              onNotice(error instanceof Error ? error.message : "Could not update hypothesis status.")
                          )
                        }
                        className="select-sm"
                        style={{
                          fontSize: "11px",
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
                        {(hyp.status ?? "untested").replaceAll("_", " ")}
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
                    <span>Supports: <strong className="tabular">{(hyp.supportingEvidenceIds ?? []).length}</strong></span>
                    <span>Contradicts: <strong className="tabular">{(hyp.contradictingEvidenceIds ?? []).length}</strong></span>
                    <span>Experiments: <strong className="tabular">{(hyp.relatedExperimentIds ?? []).length}</strong></span>
                  </div>

                  {!isCurrent && onSetCurrentHypothesis && (
                    <button
                      type="button"
                      onClick={() =>
                        void onSetCurrentHypothesis(project.id, hyp.id)
                          .then(() => onNotice("Active hypothesis updated."))
                          .catch((error: unknown) =>
                            onNotice(error instanceof Error ? error.message : "Could not update active hypothesis.")
                          )
                      }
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

      {/* 6. AI VALIDATION BOARD STRESS-TEST */}
      <section className="panel" style={{ borderRadius: "var(--radius-lg, 18px)" }}>
        <header className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", gap: "12px", flexWrap: "wrap" }}>
          <div>
            <h2 style={{ fontSize: "15px", margin: 0, display: "flex", alignItems: "center", gap: "8px" }}>
              <PlayCircle size={16} color="var(--accent)" /> AI Validation Board Stress-Test
            </h2>
            <span style={{ fontSize: "12px", color: "var(--muted)" }}>{isDemoMode ? "Pre-flight adversarial debate (Prosecutor, Defender, Advocate, Judge) before testing real buyers" : "Queue a multi-agent courtroom stress-test run"}</span>
          </div>
          <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
            <Button
              type="button"
              variant="secondary"
              style={{ fontSize: "12px", padding: "6px 12px" }}
              onClick={() => onNavigate?.(`/projects/${project.id}/board`)}
            >
              Open Board &rarr;
            </Button>
            {onStartAutonomousValidation && (
              <Button
                type="button"
                variant="secondary"
                icon={<PlayCircle size={14} />}
                aria-label="Run autonomous validation — Re-run AI Validation Board"
                style={{ fontSize: "12px", padding: "6px 12px" }}
                disabled={isWorking || isAutonomousRunning}
                onClick={() => void executeAutonomousWorkflow()}
              >
                {isAutonomousRunning ? "Running board stress-test..." : "Re-run AI Validation Board"}
              </Button>
            )}
          </div>
        </header>

        <div style={{ padding: "0 20px 20px 20px" }}>
          <p style={{ fontSize: "13px", color: "var(--muted)", margin: "0 0 10px 0", lineHeight: 1.5 }}>
            {isDemoMode
              ? "A mock pass stress-tests the concept and suggests candidate branches. Its evidence is synthetic."
              : "This starts a durable board run. Open the Board tab to follow queued, running, completed, or failed tasks and review recorded results."}
          </p>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "10px",
              flexWrap: "wrap",
              padding: "8px 12px",
              borderRadius: "8px",
              background: "var(--surface-subtle)",
              border: "1px solid var(--line)",
              fontSize: "12px",
              color: "var(--muted)",
              marginBottom: "10px",
            }}
          >
            <span>
              <strong style={{ color: "var(--ink)" }}>Smart defaults:</strong> Riskiest hypothesis (&ldquo;{riskiestHypothesis?.statement ?? "No active hypothesis"}&rdquo;) · <strong className="tabular">{maxIterations}</strong> iterations ({goalLabels[autonomousGoal]})
            </span>
          </div>

          {onStartAutonomousValidation && (
            <details
              open={isAutonomousOpen}
              onToggle={(e) => setIsAutonomousOpen((e.currentTarget as HTMLDetailsElement).open)}
              style={{
                border: "1px solid var(--line)",
                borderRadius: "10px",
                padding: "10px 14px",
                background: "var(--surface-subtle)",
              }}
            >
              <summary
                style={{
                  cursor: "pointer",
                  fontSize: "12.5px",
                  fontWeight: 600,
                  color: "var(--ink)",
                  userSelect: "none",
                }}
              >
                Configure Autonomous Parameters
              </summary>

              <form onSubmit={handleExecuteAutonomousWorkflow} className="form-grid" style={{ marginTop: "12px" }}>
                <label style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                  <span style={{ fontSize: "12px", fontWeight: 600, color: "var(--muted)" }}>
                    Goal
                  </span>
                  <select
                    aria-label="Goal"
                    value={autonomousGoal}
                    onChange={(e) => setAutonomousGoal(e.target.value as AutonomousValidationGoal)}
                    style={{
                      width: "100%",
                      padding: "10px 12px",
                      borderRadius: "8px",
                      border: "1px solid var(--line)",
                      background: "var(--surface)",
                      color: "var(--ink)",
                      fontSize: "13.5px",
                    }}
                  >
                    {(Object.keys(goalLabels) as AutonomousValidationGoal[]).map((goal) => (
                      <option key={goal} value={goal}>
                        {goalLabels[goal]}
                      </option>
                    ))}
                  </select>
                </label>

                <label style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                  <span style={{ fontSize: "12px", fontWeight: 600, color: "var(--muted)" }}>
                    Maximum iterations
                  </span>
                  <select
                    aria-label="Maximum iterations"
                    value={String(maxIterations)}
                    onChange={(e) => setMaxIterations(Number(e.target.value) as 1 | 3 | 5)}
                    style={{
                      width: "100%",
                      padding: "10px 12px",
                      borderRadius: "8px",
                      border: "1px solid var(--line)",
                      background: "var(--surface)",
                      color: "var(--ink)",
                      fontSize: "13.5px",
                    }}
                  >
                    <option value="1">1 iteration (Fast single verification pass)</option>
                    <option value="3">3 iterations (Standard comprehensive pass)</option>
                    <option value="5">5 iterations (Deep multi-stage decomposition)</option>
                  </select>
                </label>

                <label>
                  <span>Constraints (optional)</span>
                  <textarea
                    rows={2}
                    value={constraints}
                    onChange={(e) => setConstraints(e.target.value)}
                    placeholder={`Default focus: ${riskiestHypothesis?.statement ?? ""}`}
                  />
                </label>

                <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", marginTop: "6px" }}>
                  <Button type="submit" variant="primary" icon={<Sparkles size={14} />} disabled={isWorking}>
                    {isDemoMode ? "Start mock run" : "Queue validation board"}
                  </Button>
                </div>
              </form>
            </details>
          )}

          {latestAutonomousRun && (
            <div
              className="data-card"
              aria-label="Latest autonomous run"
              style={{ marginTop: "12px", padding: "14px", borderRadius: "var(--radius, 12px)", border: "1px solid var(--line)" }}
            >
              <div className="row-between" style={{ display: "flex", justifyContent: "space-between", marginBottom: "8px" }}>
                <strong>{isDemoMode ? "Latest mock run" : "Latest validation run"}</strong>
                <span className="status status-promising">{isDemoMode ? "Mock analysis" : latestAutonomousRun.status}</span>
              </div>
              {latestAutonomousRun.status === "completed" && latestAutonomousRun.summary && <p style={{ margin: "4px 0", fontSize: "13px" }}>
                <strong>Board conclusion:</strong> {latestAutonomousRun.summary}
              </p>}
              {latestAutonomousRun.status === "completed" && latestAutonomousRun.unresolvedRisk && <p style={{ margin: "4px 0", fontSize: "13px" }}>
                <strong>Critical assumption:</strong> {latestAutonomousRun.unresolvedRisk}
              </p>}
              {latestAutonomousRun.status === "completed" && latestAutonomousRun.recommendedNextExperiment && <p style={{ margin: "4px 0", fontSize: "13px" }}>
                <strong>Next experiment:</strong> {latestAutonomousRun.recommendedNextExperiment}
              </p>}
              <div className="chip-row" style={{ display: "flex", gap: "8px", flexWrap: "wrap", margin: "8px 0" }}>
                <span className="status status-unknown" style={{ fontSize: "11px" }}>
                  Evidence status: {latestAutonomousRun.evidenceStatus === "mock_unverified" ? "unverified mock analysis" : "unverified analysis"}
                </span>
                {isDemoMode && latestAutonomousBranch && (
                  <span style={{ fontSize: "11px" }}>Suggested branch: {latestAutonomousBranch.name}</span>
                )}
              </div>
              {latestAutonomousBranch && (
                <Button
                  type="button"
                  variant="primary"
                  icon={<GitBranch size={14} />}
                  style={{ width: "fit-content", fontSize: "12px", marginTop: "8px" }}
                  onClick={() => onNavigate?.(`/projects/${project.id}/branches`)}
                >
                  Inspect suggested branch
                </Button>
              )}
            </div>
          )}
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
            onNotice(`Recorded decision: ${decisionLabel(payload.decision)}`);
          }}
        />
      )}

      {isSettingsModalOpen && onUpdateProject && (
        <ProjectSettingsModal
          isOpen={isSettingsModalOpen}
          project={project}
          isWorking={isWorking}
          onClose={() => setIsSettingsModalOpen(false)}
          onUpdate={async (payload) => {
            await onUpdateProject(project.id, payload);
          }}
          onArchive={onArchiveProject ? async () => { await onArchiveProject(project.id); } : undefined}
          onRestore={onRestoreProject ? async () => { await onRestoreProject(project.id); } : undefined}
          onDelete={onDeleteProject ? async () => { await onDeleteProject(project.id); onNavigate?.("/projects"); } : undefined}
          onNotice={onNotice}
        />
      )}

      {/* Live Semantic AI Progress Dialog */}
      {isDemoMode && <AiProgressDialog
        isOpen={isAutonomousRunning}
        title="Running Autonomous Validation Pass"
        subtitle={`Goal: ${goalLabels[autonomousGoal]}`}
        stages={autonomousStages}
        currentStageIndex={autonomousStageIdx}
        detailMessage="Analyzing assumption sensitivity and market signal strength..."
        isComplete={false}
      />}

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

import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import type {
  BusinessMetric,
  BusinessProject,
  HypothesisStatus,
} from "../../domain/project";
import type { BusinessCategory, IcpProfile, OutreachMessageReviewState, ProspectState } from "../../domain/demand";
import type { ExperimentStatus, ValidationLandingPage } from "../../domain/experiment";
import type {
  AddEvidencePayload,
  BulkUpdateProspectsPayload,
  CreateBranchPayload,
  CreateExperimentPayload,
  CreateHypothesisPayload,
  CreateMarketingIterationPayload,
  LandingMetricsPayload,
  RecordDecisionPayload,
  RecordExperimentPayload,
  ReplyPayload,
  SaveOutreachMessagePayload,
  StartAutonomousValidationPayload,
  UpdateBranchPayload,
  UpdateExperimentPayload,
  UpdateHypothesisPayload,
  UpdateProjectPayload,
} from "../../services/contracts";
import { projectTabs, type ProjectTab } from "../../app/routes";
import { DecisionLoopRail } from "../../components/ui/DecisionLoopRail";
import { ProjectOverviewView } from "./ProjectOverviewView";
import { ResearchView } from "../research/ResearchView";
import { EvidenceLedgerView } from "../evidence/EvidenceLedgerView";
import { ValidationView } from "../validation/ValidationView";
import { BranchesView } from "../branches/BranchesView";
import { DiagnosisView } from "../diagnosis/DiagnosisView";
import { HistoryView } from "../history/HistoryView";

interface ProjectPageProps {
  project: BusinessProject;
  tab: ProjectTab;
  isWorking: boolean;
  onNavigate: (path: string) => void;

  // Project lifecycle
  onUpdateProject?: (projectId: string, payload: UpdateProjectPayload) => Promise<BusinessProject>;
  onArchiveProject?: (projectId: string) => Promise<BusinessProject>;
  onRestoreProject?: (projectId: string) => Promise<BusinessProject>;
  onDeleteProject?: (projectId: string) => Promise<void>;

  // Hypotheses
  onCreateHypothesis?: (projectId: string, payload: CreateHypothesisPayload) => Promise<BusinessProject>;
  onUpdateHypothesis?: (projectId: string, hypothesisId: string, payload: UpdateHypothesisPayload) => Promise<BusinessProject>;
  onSetCurrentHypothesis?: (projectId: string, hypothesisId: string) => Promise<BusinessProject>;
  onUpdateHypothesisStatus?: (projectId: string, hypothesisId: string, status: HypothesisStatus) => Promise<BusinessProject>;

  // Decision
  onRecordDecision?: (projectId: string, payload: RecordDecisionPayload) => Promise<BusinessProject>;

  // Research & Evidence
  onRunResearch: (projectId: string) => Promise<BusinessProject>;
  onAddEvidence?: (projectId: string, payload: AddEvidencePayload) => Promise<BusinessProject>;
  onAttachEvidenceToHypothesis?: (
    projectId: string,
    hypothesisId: string,
    evidenceId: string,
    relationship: "supports" | "contradicts"
  ) => Promise<BusinessProject>;

  // Branches
  onCreateBranch: (projectId: string, payload?: CreateBranchPayload) => Promise<BusinessProject>;
  onUpdateBranch?: (projectId: string, branchId: string, payload: UpdateBranchPayload) => Promise<BusinessProject>;
  onUpdateBranchStatus?: (
    projectId: string,
    branchId: string,
    status: "active" | "testing" | "promoted" | "rejected" | "paused"
  ) => Promise<BusinessProject>;
  onPromoteBranch?: (projectId: string, branchId: string) => Promise<BusinessProject>;

  // Prospects & Outreach
  onUpdateProspectState?: (
    projectId: string,
    prospectId: string,
    state: ProspectState,
    verificationState?: "synthetic" | "needs_review" | "verified" | "failed"
  ) => Promise<BusinessProject>;
  onBulkUpdateProspects?: (projectId: string, payload: BulkUpdateProspectsPayload) => Promise<BusinessProject>;
  onSaveOutreachMessage?: (projectId: string, payload: SaveOutreachMessagePayload) => Promise<BusinessProject>;
  onUpdateOutreachMessageState?: (
    projectId: string,
    messageId: string,
    reviewState: OutreachMessageReviewState
  ) => Promise<BusinessProject>;
  onApproveCampaign: (projectId: string, campaignId: string) => Promise<BusinessProject>;
  onRecordCampaignReplies?: (projectId: string, campaignId: string, replies: ReplyPayload[]) => Promise<BusinessProject>;

  // Experiments
  onCreateExperiment?: (projectId: string, payload: CreateExperimentPayload) => Promise<BusinessProject>;
  onUpdateExperiment?: (projectId: string, experimentId: string, updates: UpdateExperimentPayload) => Promise<BusinessProject>;
  onUpdateExperimentStatus?: (projectId: string, experimentId: string, status: ExperimentStatus) => Promise<BusinessProject>;
  onDuplicateExperiment?: (projectId: string, experimentId: string) => Promise<BusinessProject>;
  onRecordExperimentResult?: (projectId: string, experimentId: string, payload: RecordExperimentPayload) => Promise<BusinessProject>;

  // Landing pages
  onUpdateLandingPage?: (projectId: string, pageId: string, updates: Partial<ValidationLandingPage>) => Promise<BusinessProject>;
  onPublishLandingPage?: (projectId: string, pageId: string) => Promise<BusinessProject>;
  onRecordLandingPageMetrics?: (projectId: string, pageId: string, metrics: LandingMetricsPayload) => Promise<BusinessProject>;

  // ICP & Category
  onUpdateIcp?: (projectId: string, updates: Partial<IcpProfile>) => Promise<BusinessProject>;
  onUpdateValidationCategory?: (projectId: string, category: BusinessCategory) => Promise<BusinessProject>;

  // Metrics & Marketing
  onRecordMetric?: (projectId: string, metric: BusinessMetric) => Promise<BusinessProject>;
  onDeleteMetric?: (projectId: string, metricLabel: string) => Promise<BusinessProject>;
  onLaunchMarketingExperiment: (projectId: string, payload?: CreateMarketingIterationPayload) => Promise<BusinessProject>;
  onStartAutonomousValidation?: (projectId: string, payload: StartAutonomousValidationPayload) => Promise<BusinessProject>;

  onNotice: (message: string) => void;
}

export function ProjectPage({
  project,
  tab,
  isWorking,
  onNavigate,
  onUpdateProject,
  onArchiveProject,
  onRestoreProject,
  onDeleteProject,
  onCreateHypothesis,
  onUpdateHypothesis,
  onSetCurrentHypothesis,
  onUpdateHypothesisStatus,
  onRecordDecision,
  onRunResearch,
  onAddEvidence,
  onAttachEvidenceToHypothesis,
  onCreateBranch,
  onUpdateBranch,
  onUpdateBranchStatus,
  onPromoteBranch,
  onUpdateProspectState,
  onBulkUpdateProspects,
  onSaveOutreachMessage,
  onUpdateOutreachMessageState,
  onApproveCampaign,
  onRecordCampaignReplies,
  onCreateExperiment,
  onUpdateExperiment,
  onUpdateExperimentStatus,
  onDuplicateExperiment,
  onRecordExperimentResult,
  onUpdateLandingPage,
  onPublishLandingPage,
  onRecordLandingPageMetrics,
  onUpdateIcp,
  onUpdateValidationCategory,
  onRecordMetric,
  onDeleteMetric,
  onLaunchMarketingExperiment,
  onStartAutonomousValidation,
  onNotice,
}: ProjectPageProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)) {
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const num = parseInt(e.key, 10);
      if (!isNaN(num) && num >= 1 && num <= projectTabs.length) {
        const targetTab = projectTabs[num - 1];
        if (targetTab) {
          e.preventDefault();
          onNavigate(`/projects/${project.id}${targetTab.id === "overview" ? "" : `/${targetTab.id}`}`);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [project.id, onNavigate]);

  function stageLabel(stage: string) {
    return stage.replaceAll("_", " ");
  }

  const [tabTransition, setTabTransition] = useState<{ prevTabId: ProjectTab; direction: string }>({
    prevTabId: tab,
    direction: "tab-content-enter-forward",
  });

  if (tabTransition.prevTabId !== tab) {
    const prevIdx = projectTabs.findIndex((t) => t.id === tabTransition.prevTabId);
    const currIdx = projectTabs.findIndex((t) => t.id === tab);
    setTabTransition({
      prevTabId: tab,
      direction: currIdx >= prevIdx ? "tab-content-enter-forward" : "tab-content-enter-backward",
    });
  }

  const transitionDirection = tabTransition.direction;

  return (
    <div className="project-stack" style={{ gap: "20px" }}>
      {/* Project Top Breadcrumb & Status Header */}
      <section
        className="project-header"
        style={{
          padding: "18px 24px",
          borderRadius: "14px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "20px",
          flexWrap: "wrap",
          background: "var(--surface)",
          border: "1px solid var(--line)",
        }}
      >
        <div style={{ flex: 1, minWidth: "280px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "12px", color: "var(--muted)", marginBottom: "6px" }}>
            <button
              type="button"
              onClick={() => onNavigate("/projects")}
              style={{ background: "none", border: "none", padding: 0, color: "var(--accent)", fontWeight: 600, cursor: "pointer" }}
            >
              Scenarios
            </button>
            <span>/</span>
            <span style={{ fontWeight: 600, color: "var(--ink)" }}>{project.name}</span>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap", marginBottom: "6px" }}>
            <h1 style={{ fontSize: "20px", fontWeight: 800, margin: 0, letterSpacing: 0 }}>{project.name}</h1>
            <span className={`status status-${project.health}`} style={{ fontSize: "11px", padding: "3px 10px", borderRadius: "12px" }}>
              {stageLabel(project.stage)}
            </span>
          </div>
          <p style={{ fontSize: "13px", color: "var(--muted)", margin: 0, lineHeight: "1.4" }}>
            &ldquo;{project.currentHypothesis.statement}&rdquo;
          </p>
        </div>

        {/* Verdict Badge & Confidence Score Bar */}
        <div style={{ display: "flex", alignItems: "center", gap: "16px", background: "var(--surface-subtle)", padding: "10px 16px", borderRadius: "12px", border: "1px solid var(--line)" }}>
          <div>
            <span style={{ fontSize: "11.5px", color: "var(--muted)", letterSpacing: "0.3px", display: "block" }}>Confidence</span>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginTop: "2px" }}>
              <strong style={{ fontSize: "16px", fontWeight: 800, color: "var(--accent)" }}>{project.confidence}%</strong>
              <div style={{ width: "60px", height: "6px", background: "var(--line)", borderRadius: "999px", overflow: "hidden" }}>
                <div style={{ width: `${project.confidence}%`, height: "100%", background: "var(--accent)", borderRadius: "999px" }} />
              </div>
            </div>
          </div>
          <div style={{ width: "1px", height: "30px", background: "var(--line)" }} />
          <div>
            <span style={{ fontSize: "11.5px", color: "var(--muted)", letterSpacing: "0.3px", display: "block" }}>Verdict</span>
            <strong style={{ fontSize: "14px", fontWeight: 800, display: "block", marginTop: "2px", textTransform: "capitalize" }}>
              {project.decision.replaceAll("_", " ")}
            </strong>
          </div>
        </div>
      </section>

      {/* Tab Navigation */}
      <nav
        className="tab-bar"
        aria-label="Project sections"
        style={{
          padding: "4px",
          background: "var(--surface)",
          borderRadius: "12px",
          border: "1px solid var(--line)",
          display: "flex",
          gap: "4px",
          overflowX: "auto",
        }}
      >
        {projectTabs.map((item, index) => (
          <button
            key={item.id}
            type="button"
            className={`press-spring ${item.id === tab ? "is-active" : ""}`}
            onClick={() => onNavigate(`/projects/${project.id}${item.id === "overview" ? "" : `/${item.id}`}`)}
            style={{ padding: "8px 14px", fontSize: "13px", borderRadius: "8px" }}
          >
            <span style={{ opacity: 0.65, fontSize: "11.5px", marginRight: "6px", border: "1px solid var(--line)", padding: "1px 4px", borderRadius: "3px" }}>
              {index + 1}
            </span>{" "}
            {item.label}
          </button>
        ))}
      </nav>

      <DecisionLoopRail project={project} onNavigate={onNavigate} />

      {/* Contextual AI Assistance Banner */}
      {tab === "evidence" && (
        <section
          style={{
            background: "var(--accent-soft, rgba(0, 113, 227, 0.05))",
            border: "1px solid rgba(0, 113, 227, 0.15)",
            borderRadius: "12px",
            padding: "12px 18px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px",
            flexWrap: "wrap",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <div
              style={{
                width: "28px",
                height: "28px",
                borderRadius: "8px",
                background: "var(--accent)",
                color: "#fff",
                display: "grid",
                placeItems: "center",
              }}
            >
              <Sparkles size={15} />
            </div>
            <div>
              <strong style={{ fontSize: "13px", color: "var(--ink)", display: "block" }}>
                Find evidence for active hypothesis
              </strong>
              <span style={{ fontSize: "12px", color: "var(--muted)" }}>
                &ldquo;{project.currentHypothesis.statement}&rdquo;
              </span>
            </div>
          </div>

          <button
            type="button"
            className="primary-action"
            style={{ padding: "6px 14px", fontSize: "12px" }}
            disabled={isWorking}
            onClick={async () => {
              await onRunResearch(project.id);
              onNotice("Synthesized new market and problem evidence.");
            }}
          >
            Synthesize evidence
          </button>
        </section>
      )}

      {tab === "validate" && (
        <section
          style={{
            background: "var(--accent-soft, rgba(0, 113, 227, 0.05))",
            border: "1px solid rgba(0, 113, 227, 0.15)",
            borderRadius: "12px",
            padding: "12px 18px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px",
            flexWrap: "wrap",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <div
              style={{
                width: "28px",
                height: "28px",
                borderRadius: "8px",
                background: "var(--accent)",
                color: "#fff",
                display: "grid",
                placeItems: "center",
              }}
            >
              <Sparkles size={15} />
            </div>
            <div>
              <strong style={{ fontSize: "13px", color: "var(--ink)", display: "block" }}>
                Suggest a stronger test
              </strong>
              <span style={{ fontSize: "12px", color: "var(--muted)" }}>
                Recommended strategy: {project.validationRoute.strategy}
              </span>
            </div>
          </div>

          <span className="chip" style={{ fontSize: "11.5px", background: "var(--surface)", border: "1px solid var(--line)" }}>
            Recommended: {project.validationRoute.recommendedTests[0] || "Outreach campaign"}
          </span>
        </section>
      )}

      {tab === "diagnosis" && (
        <section
          style={{
            background: "rgba(255, 149, 0, 0.06)",
            border: "1px solid rgba(255, 149, 0, 0.2)",
            borderRadius: "12px",
            padding: "12px 18px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px",
            flexWrap: "wrap",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <div
              style={{
                width: "28px",
                height: "28px",
                borderRadius: "8px",
                background: "#d97706",
                color: "#fff",
                display: "grid",
                placeItems: "center",
              }}
            >
              <Sparkles size={15} />
            </div>
            <div>
              <strong style={{ fontSize: "13px", color: "var(--ink)", display: "block" }}>
                What is currently blocking validation?
              </strong>
              <span style={{ fontSize: "12px", color: "var(--muted)" }}>
                Riskiest unknown: {project.evidenceStrength[0]?.unresolvedQuestion || "Willingness to pay signal missing."}
              </span>
            </div>
          </div>

          <span className="chip" style={{ fontSize: "11.5px", background: "var(--surface)", border: "1px solid var(--line)" }}>
            Health: {project.health.toUpperCase()}
          </span>
        </section>
      )}

      <div key={tab} className={transitionDirection}>
        {tab === "overview" && (
          <ProjectOverviewView
            project={project}
            isWorking={isWorking}
            onNavigate={onNavigate}
            onRunResearch={onRunResearch}
            onCreateHypothesis={onCreateHypothesis}
            onUpdateHypothesis={onUpdateHypothesis}
            onSetCurrentHypothesis={onSetCurrentHypothesis}
            onUpdateHypothesisStatus={onUpdateHypothesisStatus}
            onRecordDecision={onRecordDecision}
            onUpdateProject={onUpdateProject}
            onArchiveProject={onArchiveProject}
            onRestoreProject={onRestoreProject}
            onDeleteProject={onDeleteProject}
            onStartAutonomousValidation={onStartAutonomousValidation}
            onNotice={onNotice}
          />
        )}
        {tab === "research" && (
          <ResearchView
            project={project}
            isWorking={isWorking}
            onRunResearch={onRunResearch}
            onNavigate={onNavigate}
          />
        )}
        {tab === "evidence" && (
          <EvidenceLedgerView
            project={project}
            isWorking={isWorking}
            onAddEvidence={onAddEvidence}
            onAttachEvidenceToHypothesis={onAttachEvidenceToHypothesis}
            onNotice={onNotice}
          />
        )}
        {tab === "validate" && (
          <ValidationView
            project={project}
            isWorking={isWorking}
            onNavigate={onNavigate}
            onApproveCampaign={onApproveCampaign}
            onRecordCampaignReplies={onRecordCampaignReplies}
            onUpdateLandingPage={onUpdateLandingPage}
            onPublishLandingPage={onPublishLandingPage}
            onRecordLandingPageMetrics={onRecordLandingPageMetrics}
            onRecordExperimentResult={onRecordExperimentResult}
            onCreateExperiment={onCreateExperiment}
            onUpdateExperiment={onUpdateExperiment}
            onUpdateExperimentStatus={onUpdateExperimentStatus}
            onDuplicateExperiment={onDuplicateExperiment}
            onUpdateProspectState={onUpdateProspectState}
            onBulkUpdateProspects={onBulkUpdateProspects}
            onSaveOutreachMessage={onSaveOutreachMessage}
            onUpdateOutreachMessageState={onUpdateOutreachMessageState}
            onUpdateIcp={onUpdateIcp}
            onUpdateValidationCategory={onUpdateValidationCategory}
            onNotice={onNotice}
          />
        )}
        {tab === "branches" && (
          <BranchesView
            project={project}
            isWorking={isWorking}
            onCreateBranch={onCreateBranch}
            onUpdateBranch={onUpdateBranch}
            onUpdateBranchStatus={onUpdateBranchStatus}
            onPromoteBranch={onPromoteBranch}
            onNotice={onNotice}
          />
        )}
        {tab === "diagnosis" && (
          <DiagnosisView
            project={project}
            isWorking={isWorking}
            onLaunchMarketingExperiment={onLaunchMarketingExperiment}
            onRecordMetric={onRecordMetric}
            onDeleteMetric={onDeleteMetric}
            onNotice={onNotice}
          />
        )}
        {tab === "history" && <HistoryView project={project} onNavigate={onNavigate} />}
      </div>
    </div>
  );
}

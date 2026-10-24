import { TEAM_PERMISSIONS, type TeamPermission } from "../../services/teamContracts";
import { useState } from "react";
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
  PromoteBranchPayload,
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
import { LIFECYCLE_STAGES, getStageForTab, projectTabs, type ProjectTab } from "../../app/routes";
import { ProjectOverviewView } from "./ProjectOverviewView";
import { ResearchView } from "../research/ResearchView";
import { EvidenceLedgerView } from "../evidence/EvidenceLedgerView";
import { ValidationView } from "../validation/ValidationView";
import { BranchesView } from "../branches/BranchesView";
import { DiagnosisView } from "../diagnosis/DiagnosisView";
import { HistoryView } from "../history/HistoryView";
import { ValidationBoardView } from "../board/ValidationBoardView";
import { ValidationDossierView } from "../dossier/ValidationDossierView";
import { decisionLabel } from "./projectCopy";
import { DecisionLoopRail } from "../../components/ui/DecisionLoopRail";

interface ProjectPageProps {
  project: BusinessProject;
  tab: ProjectTab;
  isWorking: boolean;
  canShareReport?: boolean;
  permissions?: TeamPermission[];
  accessError?: string | null;
  isOwner?: boolean;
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
  onCreatePivotBranch?: () => Promise<void>;
  onUpdateBranch?: (projectId: string, branchId: string, payload: UpdateBranchPayload) => Promise<BusinessProject>;
  onUpdateBranchStatus?: (
    projectId: string,
    branchId: string,
    status: "active" | "testing" | "rejected" | "paused"
  ) => Promise<BusinessProject>;
  onPromoteBranch?: (projectId: string, branchId: string, payload: PromoteBranchPayload) => Promise<BusinessProject>;

  // Prospects & Outreach
  onUpdateProspectState?: (
    projectId: string,
    prospectId: string,
    state: ProspectState,
    verificationState?: "synthetic" | "needs_review" | "verified" | "failed",
    recipientEmail?: string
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
  onSynthesizeReplies?: (projectId: string) => Promise<BusinessProject>;
  onDispatchCampaign?: (projectId: string, campaignId: string) => Promise<import("../../services/contracts").DispatchStartedResult>;
  onGetCampaignDeliveryStatus?: (projectId: string, campaignId: string) => Promise<import("../../services/contracts").DeliveryLog[]>;

  // Experiments
  onCreateExperiment?: (projectId: string, payload: CreateExperimentPayload) => Promise<BusinessProject>;
  onUpdateExperiment?: (projectId: string, experimentId: string, updates: UpdateExperimentPayload) => Promise<BusinessProject>;
  onUpdateExperimentStatus?: (projectId: string, experimentId: string, status: ExperimentStatus) => Promise<BusinessProject>;
  onDuplicateExperiment?: (projectId: string, experimentId: string) => Promise<BusinessProject>;
  onRecordExperimentResult?: (projectId: string, experimentId: string, payload: RecordExperimentPayload) => Promise<BusinessProject>;

  // Landing pages
  onUpdateLandingPage?: (projectId: string, pageId: string, updates: Partial<ValidationLandingPage>) => Promise<BusinessProject>;
  onPublishLandingPage?: (projectId: string, pageId: string) => Promise<BusinessProject>;
  onReconcileCampaignDelivery?: (projectId: string, campaignId: string, deliveryId: string, payload: import("../../services/contracts").ReconcileDeliveryPayload) => Promise<void>;
  onRetryCampaignDelivery?: (projectId: string, campaignId: string, deliveryId: string, attemptCount: number) => Promise<void>;
  onUnpublishLandingPage?: (projectId: string, pageId: string) => Promise<BusinessProject>;
  onRecordLandingPageMetrics?: (projectId: string, pageId: string, metrics: LandingMetricsPayload) => Promise<BusinessProject>;

  // ICP & Category
  onUpdateIcp?: (projectId: string, updates: Partial<IcpProfile>) => Promise<BusinessProject>;
  onUpdateValidationCategory?: (projectId: string, category: BusinessCategory) => Promise<BusinessProject>;

  // Metrics & Marketing
  onRecordMetric?: (projectId: string, metric: BusinessMetric) => Promise<BusinessProject>;
  onDeleteMetric?: (projectId: string, metricLabel: string) => Promise<BusinessProject>;
  onLaunchMarketingExperiment: (projectId: string, payload?: CreateMarketingIterationPayload) => Promise<BusinessProject>;
  onStartAutonomousValidation?: (projectId: string, payload: StartAutonomousValidationPayload) => Promise<BusinessProject>;
  onRefreshProject?: () => Promise<void>;

  onNotice: (message: string) => void;
}

export function ProjectPage({
  project,
  tab,
  isWorking,
  canShareReport,
  permissions = [...TEAM_PERMISSIONS],
  accessError,
  isOwner = true,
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
  onCreatePivotBranch,
  onUpdateBranch,
  onUpdateBranchStatus,
  onPromoteBranch,
  onUpdateProspectState,
  onBulkUpdateProspects,
  onSaveOutreachMessage,
  onUpdateOutreachMessageState,
  onApproveCampaign,
  onRecordCampaignReplies,
  onSynthesizeReplies,
  onDispatchCampaign,
  onGetCampaignDeliveryStatus,
  onCreateExperiment,
  onUpdateExperiment,
  onUpdateExperimentStatus,
  onDuplicateExperiment,
  onRecordExperimentResult,
  onUpdateLandingPage,
  onPublishLandingPage,
  onReconcileCampaignDelivery,
  onRetryCampaignDelivery,
  onUnpublishLandingPage,
  onRecordLandingPageMetrics,
  onUpdateIcp,
  onUpdateValidationCategory,
  onRecordMetric,
  onDeleteMetric,
  onLaunchMarketingExperiment,
  onStartAutonomousValidation,
  onRefreshProject,
  onNotice,
}: ProjectPageProps) {
  const can = (permission: TeamPermission) => permissions.includes(permission);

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
  const currentStage = getStageForTab(tab);
  const currentStageConfig = LIFECYCLE_STAGES.find((stage) => stage.id === currentStage)!;
  const currentStageTabs = currentStageConfig.tabs
    .map((tabId) => projectTabs.find((item) => item.id === tabId))
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  return (
    <div className="project-stack" style={{ gap: "16px" }}>
      {accessError && <p role="alert">{accessError}</p>}
      {!can("PROJECT_WRITE") && <p role="status">You can inspect this project and export its dossier. Your role cannot edit project content.</p>}
      {/* Project Top Breadcrumb & Status Header */}
      <section
        className="project-header"
        style={{
          padding: "18px 24px",
          borderRadius: "var(--radius-lg, 18px)",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "20px",
          flexWrap: "wrap",
          background: "var(--surface)",
          border: "1px solid var(--line)",
        }}
      >
        <div style={{ flex: 1, minWidth: "min(100%, 280px)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap", marginBottom: "6px" }}>
            <h1 style={{ fontSize: "20px", fontWeight: 800, margin: 0, letterSpacing: 0, wordBreak: "break-word", overflowWrap: "break-word" }}>{project.name}</h1>
            <span className={`status status-${project.health}`} style={{ fontSize: "11px", padding: "3px 10px", borderRadius: "12px" }}>
              {stageLabel(project.stage)}
            </span>
          </div>
          <p style={{ fontSize: "13px", color: "var(--muted)", margin: 0, lineHeight: "1.4", wordBreak: "break-word", overflowWrap: "break-word" }}>
            &ldquo;{project.currentHypothesis.statement}&rdquo;
          </p>
        </div>

        {/* Verdict Badge & Confidence Score Bar (suppressed on overview to prevent duplicate metrics) */}
        {tab !== "overview" && (
        <div style={{ display: "flex", alignItems: "center", gap: "16px", background: "var(--surface-subtle)", padding: "10px 16px", borderRadius: "12px", border: "1px solid var(--line)" }}>
          <div>
            <span style={{ fontSize: "11.5px", color: "var(--muted)", letterSpacing: "0.3px", display: "block" }}>Confidence</span>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginTop: "2px" }}>
              <strong className="tabular" style={{ fontSize: "16px", fontWeight: 800, color: "var(--accent)" }}>{project.confidence}%</strong>
              <div style={{ width: "60px", height: "6px", background: "var(--line)", borderRadius: "999px", overflow: "hidden" }}>
                <div style={{ width: `${project.confidence}%`, height: "100%", background: "var(--accent)", borderRadius: "999px" }} />
              </div>
            </div>
          </div>
          <div style={{ width: "1px", height: "30px", background: "var(--line)" }} />
          <div>
            <span style={{ fontSize: "11.5px", color: "var(--muted)", letterSpacing: "0.3px", display: "block" }}>Verdict</span>
            <strong style={{ fontSize: "14px", fontWeight: 800, display: "block", marginTop: "2px", textTransform: "capitalize" }}>
              {decisionLabel(project.decision)}
            </strong>
          </div>
        </div>
        )}
      </section>

      {/* 4 Lifecycle Stages Selector Bar */}
      <nav
        className="lifecycle-stage-pills"
        aria-label="Lifecycle stages"
        style={{
          display: "flex",
          alignItems: "center",
          gap: "6px",
          padding: "4px 6px",
          background: "var(--surface)",
          borderRadius: "12px",
          border: "1px solid var(--line)",
          overflowX: "auto",
          maxWidth: "100%",
        }}
      >
        {LIFECYCLE_STAGES.map((stg, index) => {
          const isStageActive = stg.id === currentStage;
          let badge: string | null = null;
          if (stg.id === "discovery") {
            badge = `${project.evidence.length} signals`;
          } else if (stg.id === "validation") {
            const activeCount = project.experiments.filter(
              (e) => e.status === "running" || e.status === "needs_review"
            ).length;
            badge = activeCount ? `${activeCount} active` : null;
          } else if (stg.id === "verdict") {
            badge = decisionLabel(project.decision);
          }

          return (
            <button
              key={stg.id}
              type="button"
              aria-current={isStageActive ? "step" : undefined}
              aria-label={`${index + 1}. ${stg.shortLabel}`}
              className={`press-spring ${isStageActive ? "is-active" : ""}`}
              onClick={() =>
                onNavigate(`/projects/${project.id}${stg.defaultTab === "overview" ? "" : `/${stg.defaultTab}`}`)
              }
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                padding: "7px 14px",
                fontSize: "12.5px",
                borderRadius: "8px",
                whiteSpace: "nowrap",
                border: 0,
                background: isStageActive ? "var(--accent-soft, rgba(0, 113, 227, 0.08))" : "transparent",
                color: isStageActive ? "var(--accent, #0071e3)" : "var(--muted)",
                fontWeight: isStageActive ? 650 : 500,
                cursor: "pointer",
                transition: "all 140ms ease",
              }}
            >
              <span
                style={{
                  display: "grid",
                  placeItems: "center",
                  width: "18px",
                  height: "18px",
                  borderRadius: "999px",
                  background: isStageActive ? "var(--accent)" : "var(--line)",
                  color: isStageActive ? "#ffffff" : "var(--muted)",
                  fontSize: "11px",
                  fontWeight: 700,
                }}
              >
                {index + 1}
              </span>
              <span>{stg.label}</span>
              {badge && (
                <span
                  style={{
                    fontSize: "11px",
                    padding: "1px 6px",
                    borderRadius: "999px",
                    background: isStageActive ? "rgba(0, 113, 227, 0.12)" : "var(--line)",
                    color: isStageActive ? "var(--accent)" : "var(--muted)",
                    fontWeight: 600,
                  }}
                >
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Current stage horizontal tabs + compact contextual AI helper */}
      <nav
        className="tab-bar"
        aria-label="Project sections"
        style={{
          padding: "5px 10px",
          background: "var(--surface)",
          borderRadius: "12px",
          border: "1px solid var(--line)",
          display: "flex",
          alignItems: "center",
          gap: "6px",
          flexWrap: "wrap",
          overflowX: "auto",
          overflowY: "hidden",
          maxWidth: "100%",
        }}
      >
        <span style={{ fontSize: "11.5px", color: "var(--muted)", fontWeight: 600, whiteSpace: "nowrap", padding: "0 6px" }}>
          {currentStageConfig.label}
        </span>
        <span aria-hidden="true" style={{ width: "1px", height: "16px", background: "var(--line)", flexShrink: 0 }} />
        <div role="navigation" aria-label={`${currentStageConfig.label} views`} style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
          {currentStageTabs.map((item) => {
            const isTabActive = item.id === tab;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isTabActive ? "page" : undefined}
                className={`press-spring ${isTabActive ? "is-active" : ""}`}
                onClick={() =>
                  onNavigate(`/projects/${project.id}${item.id === "overview" ? "" : `/${item.id}`}`)
                }
                style={{
                  padding: "6px 12px",
                  fontSize: "12.5px",
                  borderRadius: "8px",
                  whiteSpace: "nowrap",
                  border: isTabActive ? "1px solid rgba(0, 113, 227, 0.2)" : "1px solid transparent",
                  background: isTabActive ? "var(--accent-soft, rgba(0, 113, 227, 0.08))" : "transparent",
                  color: isTabActive ? "var(--accent, #0071e3)" : "var(--ink)",
                  fontWeight: isTabActive ? 650 : 500,
                  cursor: "pointer",
                  transition: "all 140ms ease",
                }}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {currentStageConfig.tabs.length > 1 && (
          <select
            aria-label={`More tools in ${currentStageConfig.label}`}
            value={tab}
            onChange={(e) => onNavigate(`/projects/${project.id}/${e.target.value}`)}
            className="press-spring"
            style={{
              padding: "4px 8px",
              fontSize: "12px",
              borderRadius: "8px",
              border: "1px solid var(--line)",
              background: "var(--surface)",
              color: "var(--ink)",
              cursor: "pointer",
            }}
          >
            {currentStageConfig.tabs.map((tabId) => {
              const item = projectTabs.find((t) => t.id === tabId);
              return (
                <option key={tabId} value={tabId}>
                  {item?.label ?? tabId}
                </option>
              );
            })}
          </select>
        )}

        {/* Compact inline AI assistance pill inside the sub-navigation bar */}
        {tab === "evidence" && (
          <div style={{ marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: "8px", fontSize: "12px" }}>
            <span style={{ color: "var(--muted)", display: "inline-flex", alignItems: "center", gap: "5px" }}>
              <Sparkles size={13} color="var(--accent)" />
              <span>Find evidence for active hypothesis</span>
            </span>
            <button
              type="button"
              className="primary-action"
              style={{ padding: "4px 10px", fontSize: "11.5px" }}
              disabled={isWorking || !can("RESEARCH_RUN")}
              onClick={async () => {
                if (!can("RESEARCH_RUN")) return;
                await onRunResearch(project.id);
                onNotice("Synthesized new market and problem evidence.");
              }}
            >
              Synthesize evidence
            </button>
          </div>
        )}

        {tab === "validate" && (
          <div style={{ marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: "8px", fontSize: "12px" }}>
            <span style={{ color: "var(--muted)", display: "inline-flex", alignItems: "center", gap: "5px" }}>
              <Sparkles size={13} color="var(--accent)" />
              <span>Strategy: {project.validationRoute.strategy}</span>
            </span>
            <span className="chip" style={{ fontSize: "11px", padding: "2px 8px", background: "var(--surface-subtle)", border: "1px solid var(--line)" }}>
              Recommended: {project.validationRoute.recommendedTests[0] || "Outreach campaign"}
            </span>
          </div>
        )}

        {tab === "diagnosis" && (
          <div style={{ marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: "8px", fontSize: "12px" }}>
            <span style={{ color: "var(--muted)", display: "inline-flex", alignItems: "center", gap: "5px" }}>
              <Sparkles size={13} color="#d97706" />
              <span>Blocker: {project.evidenceStrength[0]?.unresolvedQuestion || "Willingness to pay signal missing."}</span>
            </span>
            <span className="chip" style={{ fontSize: "11px", padding: "2px 8px", background: "var(--surface-subtle)", border: "1px solid var(--line)" }}>
              Health: {project.health.toUpperCase()}
            </span>
          </div>
        )}
      </nav>

      {currentStage === "validation" && (
        <DecisionLoopRail project={project} onNavigate={onNavigate} />
      )}

      <div key={tab} className={transitionDirection}>
        {tab === "overview" && (
          <ProjectOverviewView
            project={project}
            isWorking={isWorking}
            onNavigate={onNavigate}
            onCreatePivotBranch={can("PROJECT_WRITE") ? onCreatePivotBranch : undefined}
            onRunResearch={can("RESEARCH_RUN") ? onRunResearch : undefined}
            onCreateHypothesis={can("PROJECT_WRITE") ? onCreateHypothesis : undefined}
            onUpdateHypothesis={can("PROJECT_WRITE") ? onUpdateHypothesis : undefined}
            onSetCurrentHypothesis={can("PROJECT_WRITE") ? onSetCurrentHypothesis : undefined}
            onUpdateHypothesisStatus={can("PROJECT_WRITE") ? onUpdateHypothesisStatus : undefined}
            onRecordDecision={can("PROJECT_WRITE") ? onRecordDecision : undefined}
            onUpdateProject={can("PROJECT_WRITE") ? onUpdateProject : undefined}
            onArchiveProject={isOwner ? onArchiveProject : undefined}
            onRestoreProject={isOwner ? onRestoreProject : undefined}
            onDeleteProject={isOwner ? onDeleteProject : undefined}
            onStartAutonomousValidation={can("BOARD_RUN") ? onStartAutonomousValidation : undefined}
            onNotice={onNotice}
          />
        )}
        {tab === "board" && <ValidationBoardView canRun={can("BOARD_RUN")} projectId={project.id} onRunSettled={onRefreshProject} />}
        {tab === "research" && (
          <ResearchView
            project={project}
            isWorking={isWorking}
            onRunResearch={can("RESEARCH_RUN") ? onRunResearch : undefined}
            onNavigate={onNavigate}
          />
        )}
        {tab === "evidence" && (
          <EvidenceLedgerView
            project={project}
            isWorking={isWorking}
            onAddEvidence={can("PROJECT_WRITE") ? onAddEvidence : undefined}
            onAttachEvidenceToHypothesis={can("PROJECT_WRITE") ? onAttachEvidenceToHypothesis : undefined}
            onNotice={onNotice}
          />
        )}
        {tab === "validate" && (
          <ValidationView
            canEdit={can("PROJECT_WRITE")}
            canSend={can("OUTREACH_SEND")}
            project={project}
            isWorking={isWorking}
            onNavigate={onNavigate}
            onApproveCampaign={can("OUTREACH_SEND") ? onApproveCampaign : undefined}
            onRecordCampaignReplies={can("PROJECT_WRITE") ? onRecordCampaignReplies : undefined}
            onSynthesizeReplies={can("RESEARCH_RUN") ? onSynthesizeReplies : undefined}
            onDispatchCampaign={can("OUTREACH_SEND") ? onDispatchCampaign : undefined}
            onGetCampaignDeliveryStatus={onGetCampaignDeliveryStatus}
            onRefreshProject={onRefreshProject}
            onUpdateLandingPage={can("PROJECT_WRITE") ? onUpdateLandingPage : undefined}
            onPublishLandingPage={can("PROJECT_WRITE") ? onPublishLandingPage : undefined}
            onReconcileCampaignDelivery={can("OUTREACH_SEND") ? onReconcileCampaignDelivery : undefined}
            onRetryCampaignDelivery={can("OUTREACH_SEND") ? onRetryCampaignDelivery : undefined}
            onUnpublishLandingPage={can("PROJECT_WRITE") ? onUnpublishLandingPage : undefined}
            onRecordLandingPageMetrics={can("PROJECT_WRITE") ? onRecordLandingPageMetrics : undefined}
            onRecordExperimentResult={can("PROJECT_WRITE") ? onRecordExperimentResult : undefined}
            onCreateExperiment={can("PROJECT_WRITE") ? onCreateExperiment : undefined}
            onUpdateExperiment={can("PROJECT_WRITE") ? onUpdateExperiment : undefined}
            onUpdateExperimentStatus={can("PROJECT_WRITE") ? onUpdateExperimentStatus : undefined}
            onDuplicateExperiment={can("PROJECT_WRITE") ? onDuplicateExperiment : undefined}
            onUpdateProspectState={can("PROJECT_WRITE") ? onUpdateProspectState : undefined}
            onBulkUpdateProspects={can("PROJECT_WRITE") ? onBulkUpdateProspects : undefined}
            onSaveOutreachMessage={can("PROJECT_WRITE") ? onSaveOutreachMessage : undefined}
            onUpdateOutreachMessageState={can("PROJECT_WRITE") ? onUpdateOutreachMessageState : undefined}
            onUpdateIcp={can("PROJECT_WRITE") ? onUpdateIcp : undefined}
            onUpdateValidationCategory={can("PROJECT_WRITE") ? onUpdateValidationCategory : undefined}
            onNotice={onNotice}
          />
        )}
        {tab === "branches" && (
          <BranchesView
            project={project}
            isWorking={isWorking}
            onCreateBranch={can("PROJECT_WRITE") ? onCreateBranch : undefined}
            onUpdateBranch={can("PROJECT_WRITE") ? onUpdateBranch : undefined}
            onUpdateBranchStatus={can("PROJECT_WRITE") ? onUpdateBranchStatus : undefined}
            onPromoteBranch={can("PROJECT_WRITE") ? onPromoteBranch : undefined}
            onNotice={onNotice}
          />
        )}
        {tab === "diagnosis" && (
          <DiagnosisView
            canEdit={can("PROJECT_WRITE")}
            project={project}
            isWorking={isWorking}
            onLaunchMarketingExperiment={onLaunchMarketingExperiment}
            onRecordMetric={can("PROJECT_WRITE") ? onRecordMetric : undefined}
            onDeleteMetric={can("PROJECT_WRITE") ? onDeleteMetric : undefined}
            onNotice={onNotice}
          />
        )}
        {tab === "dossier" && (
          <ValidationDossierView
            project={project}
            canShare={canShareReport}
            onNavigate={onNavigate}
            onCreatePivotBranch={can("PROJECT_WRITE") ? onCreatePivotBranch : undefined}
            isWorking={isWorking}
            onNotice={onNotice}
          />
        )}
        {tab === "history" && <HistoryView project={project} onNavigate={onNavigate} />}
      </div>
    </div>
  );
}

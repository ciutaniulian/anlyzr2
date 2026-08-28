import { useEffect } from "react";
import type { BusinessProject } from "../../domain/project";
import type { BusinessCategory, IcpProfile } from "../../domain/demand";
import type { ValidationLandingPage } from "../../domain/experiment";
import type {
  AddEvidencePayload,
  CreateExperimentPayload,
  LandingMetricsPayload,
  RecordExperimentPayload,
  ReplyPayload,
} from "../../services/contracts";
import { projectTabs, type ProjectTab } from "../../app/routes";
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
  onRunResearch: (projectId: string) => Promise<BusinessProject>;
  onApproveCampaign: (projectId: string, campaignId: string) => Promise<BusinessProject>;
  onCreateBranch: (projectId: string) => Promise<BusinessProject>;
  onLaunchMarketingExperiment: (projectId: string) => Promise<BusinessProject>;
  onCreateExperiment?: (projectId: string, payload: CreateExperimentPayload) => Promise<BusinessProject>;
  onUpdateIcp?: (projectId: string, updates: Partial<IcpProfile>) => Promise<BusinessProject>;
  onAddEvidence?: (projectId: string, payload: AddEvidencePayload) => Promise<BusinessProject>;
  onAttachEvidenceToHypothesis?: (projectId: string, hypothesisId: string, evidenceId: string, relationship: "supports" | "contradicts") => Promise<BusinessProject>;
  onRecordCampaignReplies?: (projectId: string, campaignId: string, replies: ReplyPayload[]) => Promise<BusinessProject>;
  onUpdateLandingPage?: (projectId: string, pageId: string, updates: Partial<ValidationLandingPage>) => Promise<BusinessProject>;
  onRecordLandingPageMetrics?: (projectId: string, pageId: string, metrics: LandingMetricsPayload) => Promise<BusinessProject>;
  onRecordExperimentResult?: (projectId: string, experimentId: string, payload: RecordExperimentPayload) => Promise<BusinessProject>;
  onUpdateValidationCategory?: (projectId: string, category: BusinessCategory) => Promise<BusinessProject>;
  onNotice: (message: string) => void;
}

export function ProjectPage({
  project,
  tab,
  isWorking,
  onNavigate,
  onRunResearch,
  onApproveCampaign,
  onCreateBranch,
  onLaunchMarketingExperiment,
  onCreateExperiment,
  onUpdateIcp,
  onAddEvidence,
  onAttachEvidenceToHypothesis,
  onRecordCampaignReplies,
  onUpdateLandingPage,
  onRecordLandingPageMetrics,
  onRecordExperimentResult,
  onUpdateValidationCategory,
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

  function decisionLabel(decision: string) {
    return decision.replaceAll("_", " ").toUpperCase();
  }

  return (
    <div className="project-stack" style={{ gap: "20px" }}>
      {/* Project Top Breadcrumb & Status Header */}
      <section className="project-header" style={{ padding: "18px 24px", borderRadius: "14px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "20px", flexWrap: "wrap", background: "var(--surface)", border: "1px solid var(--line)" }}>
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
            <span style={{ fontSize: "10px", color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.5px", display: "block" }}>Confidence</span>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginTop: "2px" }}>
              <strong style={{ fontSize: "16px", fontWeight: 800, color: "var(--accent)" }}>{project.confidence}%</strong>
              <div style={{ width: "60px", height: "6px", background: "var(--line)", borderRadius: "999px", overflow: "hidden" }}>
                <div style={{ width: `${project.confidence}%`, height: "100%", background: "var(--accent)", borderRadius: "999px" }} />
              </div>
            </div>
          </div>
          <div style={{ width: "1px", height: "30px", background: "var(--line)" }} />
          <div>
            <span style={{ fontSize: "10px", color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.5px", display: "block" }}>Verdict</span>
            <strong style={{ fontSize: "14px", fontWeight: 800, display: "block", marginTop: "2px" }}>
              {decisionLabel(project.decision)}
            </strong>
          </div>
        </div>
      </section>

      {/* Tab Navigation with Keyboard Shortcut Indicators */}
      <nav className="tab-bar" aria-label="Project sections" style={{ padding: "4px", background: "var(--surface)", borderRadius: "12px", border: "1px solid var(--line)", display: "flex", gap: "4px", overflowX: "auto" }}>
        {projectTabs.map((item, index) => (
          <button
            key={item.id}
            type="button"
            className={item.id === tab ? "is-active" : ""}
            onClick={() => onNavigate(`/projects/${project.id}${item.id === "overview" ? "" : `/${item.id}`}`)}
            style={{ padding: "8px 14px", fontSize: "13px", borderRadius: "8px" }}
          >
            <span style={{ opacity: 0.5, fontSize: "10px", marginRight: "6px", border: "1px solid var(--line)", padding: "1px 4px", borderRadius: "3px" }}>
              {index + 1}
            </span>{" "}
            {item.label}
          </button>
        ))}
      </nav>

      {tab === "overview" && (
        <ProjectOverviewView
          project={project}
          isWorking={isWorking}
          onNavigate={onNavigate}
          onRunResearch={onRunResearch}
          onNotice={onNotice}
        />
      )}
      {tab === "research" && <ResearchView project={project} />}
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
          onApproveCampaign={onApproveCampaign}
          onRecordCampaignReplies={onRecordCampaignReplies}
          onUpdateLandingPage={onUpdateLandingPage}
          onRecordLandingPageMetrics={onRecordLandingPageMetrics}
          onRecordExperimentResult={onRecordExperimentResult}
          onCreateExperiment={onCreateExperiment}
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
          onNotice={onNotice}
        />
      )}
      {tab === "diagnosis" && (
        <DiagnosisView
          project={project}
          isWorking={isWorking}
          onLaunchMarketingExperiment={onLaunchMarketingExperiment}
          onNotice={onNotice}
        />
      )}
      {tab === "history" && <HistoryView project={project} />}
    </div>
  );
}

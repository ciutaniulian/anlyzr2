import { ArrowRight, ChevronRight, Lightbulb, Plus } from "lucide-react";
import { useState } from "react";
import { AiProgressDialog } from "../../components/ui/AiProgressDialog";
import type { BusinessProject, ProjectDraft } from "../../domain/project";
import { EmptyState } from "../../components/ui/EmptyState";
import {
  INITIAL_ANALYSIS_STAGES,
  runInitialAnalysisPipeline,
  subscribeInitialPipelineProgress,
  wasPipelineExecuted,
} from "./initialAnalysisPipeline";
import { useHeroPropositions } from "./useHeroPropositions";

interface WorkspaceHomeViewProps {
  projects: BusinessProject[];
  strongestProject?: BusinessProject;
  attentionCount?: number;
  onNavigate: (path: string) => void;
  onRunResearch?: (projectId: string) => Promise<BusinessProject>;
  onStartValidationBoard?: (projectId: string) => Promise<unknown>;
  onSynthesizeDiagnosis?: (project: BusinessProject) => Promise<unknown>;
  onCreateProject?: (draft: ProjectDraft, destinationTabPath?: string) => Promise<BusinessProject | void>;
}

export function WorkspaceHomeView({
  projects,
  onNavigate,
  onRunResearch,
  onStartValidationBoard,
  onSynthesizeDiagnosis,
  onCreateProject,
}: WorkspaceHomeViewProps) {
  const { currentPhrase, skipToNext } = useHeroPropositions({ manual: true });
  const [promptText, setPromptText] = useState("");
  const [isContextExpanded, setIsContextExpanded] = useState(false);
  const [areExamplesVisible, setAreExamplesVisible] = useState(false);
  const [targetAudience, setTargetAudience] = useState("");
  const [marketGeography, setMarketGeography] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pipelineStageIndex, setPipelineStageIndex] = useState(0);
  const [pipelineDetail, setPipelineDetail] = useState(INITIAL_ANALYSIS_STAGES[0].label);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const suggestions = [
    { label: "AI invoice reconciliation", target: "Construction sub-contractors", geo: "US regional firms" },
    { label: "Campus roommate finder", target: "University students", geo: "North America campuses" },
    { label: "Local handyman marketplace", target: "Suburban homeowners", geo: "Suburban metros" },
    { label: "Home fitness for busy parents", target: "Parents with young children", geo: "Global remote" },
  ];

  const recentProjects = projects.slice(0, 4);

  async function handleSubmitIdea() {
    const ideaToSubmit = promptText.trim();
    if (!ideaToSubmit || isSubmitting) return;

    setErrorMessage(null);
    setPipelineStageIndex(0);
    setPipelineDetail(INITIAL_ANALYSIS_STAGES[0].label);
    setIsSubmitting(true);

    const destinationPath = "";

    const trimmedTarget = targetAudience.trim();
    const trimmedGeography = marketGeography.trim();

    const unsubscribe = subscribeInitialPipelineProgress((_projectId, stageIndex, detailMessage) => {
      setPipelineStageIndex(stageIndex);
      setPipelineDetail(detailMessage);
    });

    try {
      if (onCreateProject) {
        const created = await onCreateProject(
          {
            idea: ideaToSubmit,
            targetCustomer: trimmedTarget,
            ...(trimmedGeography ? { geography: trimmedGeography } : {}),
          },
          destinationPath
        );
        if (created && typeof created === "object" && "id" in created && !wasPipelineExecuted(created.id)) {
          await runInitialAnalysisPipeline(created, {
            runResearch: onRunResearch,
            startValidationBoard: onStartValidationBoard,
            synthesizeDiagnosis: onSynthesizeDiagnosis,
            onStageChange: (stageIdx, detail) => {
              setPipelineStageIndex(stageIdx);
              setPipelineDetail(detail);
            },
          });
          onNavigate(`/projects/${created.id}${destinationPath}`);
        }
      } else {
        onNavigate("/projects");
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to analyze idea. Please try again.");
    } finally {
      unsubscribe();
      setIsSubmitting(false);
    }
  }

  return (
    <div className="workspace-home">
      <section className="workspace-launch">
        <div className="workspace-launch-intro">
          <h1>
            <button
              type="button"
              className="workspace-proposition"
              onClick={skipToNext}
              title="Click to cycle next proposition"
            >
              {currentPhrase}
            </button>
          </h1>
          <p>
            Start with the idea you want to validate. Turn uncertain assumptions into falsifiable hypotheses, gather evidence, and make data-driven build or pivot decisions.
          </p>
        </div>

        <div className="workspace-composer">
          <textarea
            aria-label="Ask Anlyzr prompt input"
            rows={4}
            value={promptText}
            onChange={(e) => setPromptText(e.target.value)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                e.preventDefault();
                void handleSubmitIdea();
              }
            }}
            placeholder="Describe an idea, audience, or signal to test..."
          />

          {isContextExpanded && (
            <div className="workspace-context-grid" id="workspace-customer-context">
              <label>
                Target Audience / ICP
                <input
                  type="text"
                  value={targetAudience}
                  onChange={(e) => setTargetAudience(e.target.value)}
                  placeholder="e.g. Construction project controllers"
                  maxLength={120}
                />
              </label>
              <label>
                Geography / Market Context
                <input
                  type="text"
                  value={marketGeography}
                  onChange={(e) => setMarketGeography(e.target.value)}
                  placeholder="e.g. US regional subcontractors"
                  maxLength={120}
                />
              </label>
            </div>
          )}

          <div className="workspace-context-toolbar">
            <button
              type="button"
              className="btn-ghost workspace-inline-action"
              aria-expanded={isContextExpanded}
              aria-controls={isContextExpanded ? "workspace-customer-context" : undefined}
              onClick={() => setIsContextExpanded((prev) => !prev)}
            >
              <Plus size={14} />
              {isContextExpanded ? "Hide extra context" : "Add target customer context"}
            </button>
            <button
              type="button"
              className="primary-action workspace-context-submit"
              disabled={!promptText.trim() || isSubmitting}
              onClick={() => void handleSubmitIdea()}
            >
              {isSubmitting ? "Running AI analysis..." : "Start validation"} <ArrowRight size={14} />
            </button>
          </div>

          {errorMessage && <div className="workspace-composer-error" role="alert">{errorMessage}</div>}
        </div>

        <div className="workspace-examples">
          <button
            type="button"
            className="btn-ghost workspace-inline-action"
            aria-expanded={areExamplesVisible}
            onClick={() => setAreExamplesVisible((visible) => !visible)}
          >
            {areExamplesVisible ? "Hide examples" : "Need an example?"}
          </button>
          {areExamplesVisible && (
            <div className="workspace-example-list">
              {suggestions.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  className="btn-secondary"
                  disabled={isSubmitting}
                  onClick={() => {
                    setPromptText(item.label);
                    setTargetAudience(item.target);
                    setMarketGeography(item.geo);
                    setIsContextExpanded(true);
                    setErrorMessage(null);
                  }}
                >
                  <Lightbulb size={14} /> {item.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="workspace-scenarios">
        <header className="workspace-scenarios-header">
          <div>
            <h2>Your Business Scenarios</h2>
            <span>{projects.length} tracked projects</span>
          </div>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => onNavigate("/projects")}
          >
            Browse all <ChevronRight size={14} />
          </button>
        </header>

        {recentProjects.length === 0 ? (
          <EmptyState
            title="No business scenarios yet"
            description="Describe an idea above or create a project to start gathering evidence and testing customer willingness to pay."
            actionLabel="Start a new scenario"
            onAction={() => onNavigate("/projects")}
          />
        ) : (
          <ul className="workspace-scenario-list">
            {recentProjects.map((project) => (
              <li key={project.id}>
                <button
                  type="button"
                  className="workspace-scenario-row"
                  onClick={() => onNavigate(`/projects/${project.id}`)}
                >
                  <div className="workspace-scenario-name">
                    <h3>{project.name}</h3>
                    <p>{project.currentHypothesis?.statement ?? "No active hypothesis"}</p>
                  </div>
                  <span className={`status status-${project.health}`}>
                    {project.stage.replaceAll("_", " ")}
                  </span>
                  <span className="workspace-scenario-confidence tabular"><strong>{project.confidence}%</strong> conf.</span>
                  <span className="workspace-scenario-verdict">
                    Verdict: <strong>{project.decision.replaceAll("_", " ")}</strong>
                  </span>
                  <span className="workspace-scenario-open">Open <ChevronRight size={14} /></span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <AiProgressDialog
        isOpen={isSubmitting}
        title="Running Automated Analysis Pipeline"
        subtitle="Researching market signals, running validation board, and synthesizing baseline thesis..."
        stages={INITIAL_ANALYSIS_STAGES}
        currentStageIndex={pipelineStageIndex}
        detailMessage={pipelineDetail}
        isComplete={false}
      />
    </div>
  );
}

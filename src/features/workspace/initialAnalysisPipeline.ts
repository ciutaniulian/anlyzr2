import type { AiProgressStage } from "../../components/ui/AiProgressDialog";
import { buildEightDimensionCertaintyBaseline } from "../../domain/certainty";
import type { BusinessProject } from "../../domain/project";
import { startValidationBoard } from "../../services/mock/validationBoardService";
import { activeProjectService, usesMockServices } from "../../services/serviceFactory";
import { ensureInitialSwotEntries } from "../../services/swotService";

export type PipelineSectionKey = "research" | "board" | "diagnosis";
export type PipelineStepState = "completed" | "pending_retry";

export interface ProjectPipelineStatus {
  research: PipelineStepState;
  board: PipelineStepState;
  diagnosis: PipelineStepState;
  errors: Partial<Record<PipelineSectionKey, string>>;
  updatedAt: string;
}

export const INITIAL_ANALYSIS_STAGES: AiProgressStage[] = [
  { id: "research", label: "[1/3] Gathering initial market evidence & competitor signals..." },
  { id: "board", label: "[2/3] Running adversarial validation board stress-test..." },
  { id: "diagnosis", label: "[3/3] Synthesizing initial strategic thesis & certainty baseline..." },
];

type ProgressListener = (projectId: string, stageIndex: number, detailMessage: string) => void;

const pipelineStatuses = new Map<string, ProjectPipelineStatus>();
const executedProjectIds = new Set<string>();
const progressListeners = new Set<ProgressListener>();

function emitProgress(projectId: string, stageIndex: number, detailMessage: string): void {
  for (const listener of progressListeners) {
    listener(projectId, stageIndex, detailMessage);
  }
}

export function subscribeInitialPipelineProgress(listener: ProgressListener): () => void {
  progressListeners.add(listener);
  return () => {
    progressListeners.delete(listener);
  };
}

export function getProjectPipelineStatus(projectId: string): ProjectPipelineStatus | undefined {
  return pipelineStatuses.get(projectId);
}

export function hasPendingRetry(status?: ProjectPipelineStatus): boolean {
  if (!status) return false;
  return status.research === "pending_retry" || status.board === "pending_retry" || status.diagnosis === "pending_retry";
}

export function setPipelineSectionStatus(
  projectId: string,
  section: PipelineSectionKey,
  state: PipelineStepState,
  errorMessage?: string
): void {
  const current = pipelineStatuses.get(projectId) ?? {
    research: "completed",
    board: "completed",
    diagnosis: "completed",
    errors: {},
    updatedAt: new Date().toISOString(),
  };

  const nextErrors = { ...current.errors };
  if (state === "pending_retry" && errorMessage) {
    nextErrors[section] = errorMessage;
  } else if (state === "completed") {
    delete nextErrors[section];
  }

  pipelineStatuses.set(projectId, {
    ...current,
    [section]: state,
    errors: nextErrors,
    updatedAt: new Date().toISOString(),
  });
}

export function markPipelineExecuted(projectId: string): void {
  executedProjectIds.add(projectId);
}

export function wasPipelineExecuted(projectId: string): boolean {
  return executedProjectIds.has(projectId);
}

export function clearPipelineStatus(projectId?: string): void {
  if (projectId) {
    pipelineStatuses.delete(projectId);
    executedProjectIds.delete(projectId);
    return;
  }
  pipelineStatuses.clear();
  executedProjectIds.clear();
}

export interface RunInitialAnalysisPipelineOptions {
  runResearch?: (projectId: string) => Promise<BusinessProject>;
  startValidationBoard?: (projectId: string) => Promise<unknown>;
  startAutonomousValidation?: (projectId: string) => Promise<BusinessProject>;
  synthesizeDiagnosis?: (project: BusinessProject) => Promise<unknown>;
  onStageChange?: (stageIndex: number, detailMessage: string) => void;
}

export interface InitialAnalysisPipelineResult {
  project: BusinessProject;
  status: ProjectPipelineStatus;
}

/**
 * Orchestrates the 3-step automated AI analysis pipeline after a project is created:
 * 1) Market & Sourced Research
 * 2) Adversarial Validation Board
 * 3) Strategic Diagnosis & SWOT Baseline
 *
 * Any step failure is caught cleanly, marked "pending_retry", and never blocks
 * the founder from entering the project workspace.
 */
export async function runInitialAnalysisPipeline(
  project: BusinessProject,
  options: RunInitialAnalysisPipelineOptions = {}
): Promise<InitialAnalysisPipelineResult> {
  markPipelineExecuted(project.id);

  let latestProject = project;
  const runResearchStep =
    options.runResearch ??
    ((id: string) => activeProjectService.runResearch(id, { isInitialPipeline: true }));
  const startBoardStep = options.startValidationBoard ?? ((id: string) => startValidationBoard(id));
  const synthesizeStep =
    options.synthesizeDiagnosis ??
    (async (targetProject: BusinessProject) => {
      buildEightDimensionCertaintyBaseline(targetProject);
      await ensureInitialSwotEntries(targetProject);
    });

  const status: ProjectPipelineStatus = {
    research: "completed",
    board: "completed",
    diagnosis: "completed",
    errors: {},
    updatedAt: new Date().toISOString(),
  };

  const notifyStage = (stageIndex: number) => {
    const label = INITIAL_ANALYSIS_STAGES[stageIndex]?.label ?? "Analyzing project...";
    options.onStageChange?.(stageIndex, label);
    emitProgress(project.id, stageIndex, label);
  };

  // Milestone [1/3]: Market & Sourced Research
  notifyStage(0);
  try {
    const updated = await runResearchStep(project.id);
    if (updated) {
      latestProject = updated;
    }
  } catch (err) {
    status.research = "pending_retry";
    status.errors.research = err instanceof Error ? err.message : "Initial market research timed out or failed.";
  }

  // Milestone [2/3]: Adversarial Validation Board
  notifyStage(1);
  try {
    const autoStep =
      options.startAutonomousValidation ??
      (!options.startValidationBoard && usesMockServices
        ? (id: string) =>
            activeProjectService.startAutonomousValidation(id, {
              goal: "validate_current_idea",
              maxIterations: 3,
            })
        : undefined);

    if (autoStep) {
      const [, updatedAuto] = await Promise.all([startBoardStep(project.id), autoStep(project.id)]);
      if (updatedAuto) {
        latestProject = updatedAuto;
      }
    } else {
      await startBoardStep(project.id);
    }
  } catch (err) {
    status.board = "pending_retry";
    status.errors.board = err instanceof Error ? err.message : "Validation board could not be started.";
  }

  // Milestone [3/3]: Strategic Diagnosis & 8-Dimension SWOT Baseline
  notifyStage(2);
  try {
    await synthesizeStep(latestProject);
  } catch (err) {
    status.diagnosis = "pending_retry";
    status.errors.diagnosis = err instanceof Error ? err.message : "Initial strategic diagnosis could not be synthesized.";
  }

  status.updatedAt = new Date().toISOString();
  pipelineStatuses.set(project.id, status);

  return { project: latestProject, status };
}

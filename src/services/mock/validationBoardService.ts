import {
  type BoardSnapshot,
  httpValidationBoardService,
  type IValidationBoardService,
  type StartRunResponse,
} from "../http/httpValidationBoardService";
import { usesMockServices } from "../serviceFactory";

/** Deterministic, local-only board for demo and test mode. */
export class DemoValidationBoardService implements IValidationBoardService {
  private readonly startedProjects = new Set<string>([
    "proj-b2b",
    "proj-b2c",
    "proj-fresh",
    "proj-pivot",
    "proj-stop",
  ]);

  async startRun(projectId: string): Promise<StartRunResponse> {
    this.startedProjects.add(projectId);
    return {
      id: this.runId(projectId),
      status: "completed",
      provider: "demo",
      model: "deterministic",
      createdAt: "2026-01-01T00:00:00.000Z",
    };
  }

  async getLatestRun(projectId: string): Promise<BoardSnapshot | null> {
    return this.startedProjects.has(projectId) ? this.snapshot(projectId) : null;
  }

  async getRunSnapshot(projectId: string, runId: string): Promise<BoardSnapshot> {
    if (!this.startedProjects.has(projectId) || runId !== this.runId(projectId)) {
      throw new Error("Validation board run not found");
    }
    return this.snapshot(projectId);
  }

  private runId(projectId: string): string {
    return `demo-board-${projectId}`;
  }

  private snapshot(projectId: string): BoardSnapshot {
    const id = this.runId(projectId);
    return {
      tasks: [
        { id: `${id}-prosecutor`, role: "prosecutor", phase: "adversarial", status: "completed", attemptCount: 1, inputTokens: 0, outputTokens: 0, latencyMs: 0 },
        { id: `${id}-defender`, role: "defender", phase: "adversarial", status: "completed", attemptCount: 1, inputTokens: 0, outputTokens: 0, latencyMs: 0 },
        { id: `${id}-customer`, role: "customer_advocate", phase: "investigation", status: "completed", attemptCount: 1, inputTokens: 0, outputTokens: 0, latencyMs: 0 },
        { id: `${id}-judge`, role: "judge", phase: "adjudication", status: "completed", attemptCount: 1, inputTokens: 0, outputTokens: 0, latencyMs: 0 },
      ],
      artifacts: [],
      arguments: [
        { id: `${id}-attack`, kind: "attack", status: "open", statement: "The buyer's current workflow may be good enough to resist switching." },
        { id: `${id}-defense`, kind: "defense", status: "open", statement: "A narrow pilot could demonstrate value before a larger rollout." },
        { id: `${id}-unknown`, kind: "unknown", status: "open", statement: "Which buyer can authorize a pilot, and what result would justify paying?" },
        { id: `${id}-verdict`, kind: "verdict", status: "open", statement: "Test demand with real buyer conversations and a measurable pilot commitment before building further." },
      ],
    };
  }
}

export const demoValidationBoardService = new DemoValidationBoardService();

export async function startValidationBoard(
  projectId: string,
  service: IValidationBoardService = usesMockServices
    ? demoValidationBoardService
    : httpValidationBoardService
): Promise<BoardSnapshot> {
  const run = await service.startRun(projectId);
  return service.getRunSnapshot(projectId, run.id);
}

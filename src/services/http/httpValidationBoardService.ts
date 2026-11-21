import { httpFetch } from "./httpClient";

export type BoardTask = {
  id: string;
  role: string;
  phase: string;
  iteration?: number;
  status: "queued" | "running" | "completed" | "failed" | string;
  attemptCount: number;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  errorCode?: string | null;
  errorMessage?: string | null;
};

export type BoardArtifact = {
  id: string;
  taskId: string;
  type: string;
  content: string;
  provenance: string;
  createdAt?: string;
};

export type BoardArgument = {
  id: string;
  kind: "attack" | "defense" | "unknown" | "verdict" | string;
  statement: string;
  status: string;
  evidence?: string;
  createdAt?: string;
};

export type BoardSnapshot = {
  tasks: BoardTask[];
  artifacts: BoardArtifact[];
  arguments: BoardArgument[];
};

export type StartRunResponse = {
  id: string;
  status: string;
  provider: string;
  model: string;
  createdAt: string;
};

export interface IValidationBoardService {
  startRun(projectId: string, idempotencyKey?: string, provider?: string, model?: string): Promise<StartRunResponse>;
  getLatestRun(projectId: string): Promise<BoardSnapshot | null>;
  getRunSnapshot(projectId: string, runId: string): Promise<BoardSnapshot>;
}

function normalizeBoardSnapshot(res: Partial<BoardSnapshot> | null | undefined): BoardSnapshot {
  return {
    tasks: Array.isArray(res?.tasks) ? res.tasks : [],
    artifacts: Array.isArray(res?.artifacts) ? res.artifacts : [],
    arguments: Array.isArray(res?.arguments) ? res.arguments : [],
  };
}

export class HttpValidationBoardService implements IValidationBoardService {
  async startRun(
    projectId: string,
    idempotencyKey = crypto.randomUUID(),
    provider?: string,
    model?: string
  ): Promise<StartRunResponse> {
    return await httpFetch<StartRunResponse>(`/api/projects/${projectId}/validation-board-runs`, {
      method: "POST",
      headers: { "Idempotency-Key": idempotencyKey },
      body: JSON.stringify({ provider, model }),
    });
  }

  async getLatestRun(projectId: string): Promise<BoardSnapshot | null> {
    try {
      const res = await httpFetch<BoardSnapshot>(`/api/projects/${projectId}/validation-board-runs/latest`);
      if (!res || !Array.isArray(res.tasks)) return null;
      return normalizeBoardSnapshot(res);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes("404") || msg.includes("not found") || msg.includes("Not Found")) {
        return null; // Genuinely no run has been started yet
      }
      // Preserve and rethrow auth, connection, and server errors
      throw err;
    }
  }

  async getRunSnapshot(projectId: string, runId: string): Promise<BoardSnapshot> {
    const res = await httpFetch<BoardSnapshot>(`/api/projects/${projectId}/validation-board-runs/${runId}`);
    return normalizeBoardSnapshot(res);
  }
}

export const httpValidationBoardService = new HttpValidationBoardService();

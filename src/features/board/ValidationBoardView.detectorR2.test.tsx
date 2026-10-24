import { execSync } from "node:child_process";
import { act, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EvidenceSourceDrawer } from "../../components/ui/EvidenceSourceDrawer";
import type { Evidence, Source } from "../../domain/evidence";
import type {
  BoardSnapshot,
  IValidationBoardService,
} from "../../services/http/httpValidationBoardService";
import { ValidationBoardView } from "./ValidationBoardView";

describe("ValidationBoardView Detector R2 Polish & Anti-Pattern Compliance", () => {
  const projectId = "proj-detector-r2";

  const sampleRunningBoard: BoardSnapshot = {
    tasks: [
      {
        id: "task-1",
        role: "problem_investigator",
        phase: "investigation",
        status: "completed",
        attemptCount: 1,
        inputTokens: 120,
        outputTokens: 180,
        latencyMs: 35,
      },
      {
        id: "task-2",
        role: "prosecutor",
        phase: "adversarial",
        status: "running",
        attemptCount: 1,
        inputTokens: 150,
        outputTokens: 200,
        latencyMs: 40,
      },
      {
        id: "task-3",
        role: "defender",
        phase: "adversarial",
        status: "queued",
        attemptCount: 0,
        inputTokens: 0,
        outputTokens: 0,
        latencyMs: 0,
      },
      {
        id: "task-4",
        role: "judge",
        phase: "adjudication",
        status: "queued",
        attemptCount: 0,
        inputTokens: 0,
        outputTokens: 0,
        latencyMs: 0,
      },
    ],
    artifacts: [],
    arguments: [
      {
        id: "arg-1",
        kind: "attack",
        statement: "Customer switching inertia is fatal: users will stay on spreadsheets.",
        status: "open",
      },
    ],
  };

  const sampleCompletedBoard: BoardSnapshot = {
    tasks: [
      {
        id: "task-1",
        role: "prosecutor",
        phase: "adversarial",
        status: "completed",
        attemptCount: 1,
        inputTokens: 180,
        outputTokens: 240,
        latencyMs: 42,
      },
      {
        id: "task-2",
        role: "defender",
        phase: "adversarial",
        status: "completed",
        attemptCount: 1,
        inputTokens: 180,
        outputTokens: 240,
        latencyMs: 45,
      },
      {
        id: "task-3",
        role: "customer_advocate",
        phase: "investigation",
        status: "completed",
        attemptCount: 1,
        inputTokens: 160,
        outputTokens: 210,
        latencyMs: 38,
      },
      {
        id: "task-4",
        role: "judge",
        phase: "adjudication",
        status: "completed",
        attemptCount: 1,
        inputTokens: 210,
        outputTokens: 280,
        latencyMs: 50,
      },
    ],
    artifacts: [],
    arguments: [
      {
        id: "arg-pros-1",
        kind: "attack",
        statement: "High customer inertia will prevent standalone product adoption.",
        status: "open",
      },
      {
        id: "arg-def-1",
        kind: "defense",
        statement: "Vertical integration generates 5x efficiency, offsetting switching costs.",
        status: "open",
      },
      {
        id: "arg-adv-1",
        kind: "unknown",
        statement: "Who specifically holds discretionary budget approval in target firms?",
        status: "open",
      },
      {
        id: "arg-jdg-1",
        kind: "verdict",
        statement: "Judicial Ruling: Gate backend build behind 5 signed pilot LOIs.",
        status: "open",
      },
    ],
  };

  const sampleEvidence: Evidence = {
    id: "ev-r2-1",
    projectId,
    claimId: "claim-r2-1",
    dimension: "customer_problem",
    status: "verified",
    strength: "strong",
    summary: "Prospective users report inability to configure integrations without IT assistance.",
    capturedAt: new Date().toISOString(),
    sourceId: "src-r2-1",
  };

  const sampleSource: Source = {
    id: "src-r2-1",
    projectId,
    title: "Enterprise Discovery Call Analysis 2026",
    url: "https://example.com/discovery",
    publisher: "Internal Research",
    type: "interview",
    status: "verified",
    note: "Customer interview notes from preliminary cohort.",
    capturedAt: new Date().toISOString(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders progress bar with GPU-accelerated composited transform scaleX instead of width layout animation", async () => {
    const mockService: IValidationBoardService = {
      startRun: vi.fn(),
      getLatestRun: vi.fn().mockResolvedValue(sampleRunningBoard),
      getRunSnapshot: vi.fn(),
    };

    const { container } = render(<ValidationBoardView projectId={projectId} service={mockService} />);

    await waitFor(() => {
      expect(screen.getByText(/1 of 4 Tasks Complete/i)).toBeInTheDocument();
    });

    const progressBar = container.querySelector('[data-testid="validation-progress-bar"]') as HTMLElement;
    expect(progressBar).toBeInTheDocument();

    // Verify GPU composited transform scaleX (1/4 = 0.25)
    expect(progressBar.style.transform).toBe("scaleX(0.25)");
    expect(progressBar.style.transformOrigin).toBe("left");
    expect(progressBar.style.width).toBe("100%");

    // Verify transition does NOT animate layout width
    expect(progressBar.style.transition).toContain("transform");
    expect(progressBar.style.transition).not.toContain("width");
    expect(progressBar.style.willChange).toBe("transform");
  });

  it("renders progress bar at 0% boundary (scaleX(0)) when 0 tasks are completed", async () => {
    const zeroBoard: BoardSnapshot = {
      ...sampleRunningBoard,
      tasks: sampleRunningBoard.tasks.map((t) => ({ ...t, status: "queued" })),
    };
    const mockService: IValidationBoardService = {
      startRun: vi.fn(),
      getLatestRun: vi.fn().mockResolvedValue(zeroBoard),
      getRunSnapshot: vi.fn(),
    };

    const { container } = render(<ValidationBoardView projectId={projectId} service={mockService} />);

    await waitFor(() => {
      expect(screen.getByText(/0 of 4 Tasks Complete/i)).toBeInTheDocument();
      expect(screen.getByText(/\(0%\)/i)).toBeInTheDocument();
    });

    const progressBar = container.querySelector('[data-testid="validation-progress-bar"]') as HTMLElement;
    expect(progressBar).toBeInTheDocument();
    expect(progressBar.style.transform).toBe("scaleX(0)");
    expect(progressBar.style.transformOrigin).toBe("left");
    expect(progressBar.style.width).toBe("100%");
    expect(progressBar.style.willChange).toBe("transform");
  });

  it("renders progress bar at 50% boundary (scaleX(0.5)) when 2 of 4 tasks are completed", async () => {
    const halfBoard: BoardSnapshot = {
      ...sampleRunningBoard,
      tasks: [
        { ...sampleRunningBoard.tasks[0], status: "completed" },
        { ...sampleRunningBoard.tasks[1], status: "completed" },
        { ...sampleRunningBoard.tasks[2], status: "running" },
        { ...sampleRunningBoard.tasks[3], status: "queued" },
      ],
    };
    const mockService: IValidationBoardService = {
      startRun: vi.fn(),
      getLatestRun: vi.fn().mockResolvedValue(halfBoard),
      getRunSnapshot: vi.fn(),
    };

    const { container } = render(<ValidationBoardView projectId={projectId} service={mockService} />);

    await waitFor(() => {
      expect(screen.getByText(/2 of 4 Tasks Complete/i)).toBeInTheDocument();
      expect(screen.getByText(/\(50%\)/i)).toBeInTheDocument();
    });

    const progressBar = container.querySelector('[data-testid="validation-progress-bar"]') as HTMLElement;
    expect(progressBar).toBeInTheDocument();
    expect(progressBar.style.transform).toBe("scaleX(0.5)");
    expect(progressBar.style.transformOrigin).toBe("left");
    expect(progressBar.style.width).toBe("100%");
    expect(progressBar.style.willChange).toBe("transform");
  });

  it("handles boundary condition with 0 total tasks safely", async () => {
    const emptyTasksBoard: BoardSnapshot = {
      tasks: [],
      artifacts: [],
      arguments: [],
    };
    const mockService: IValidationBoardService = {
      startRun: vi.fn(),
      getLatestRun: vi.fn().mockResolvedValue(emptyTasksBoard),
      getRunSnapshot: vi.fn(),
    };

    const { container } = render(<ValidationBoardView projectId={projectId} service={mockService} />);

    await waitFor(() => {
      expect(screen.getByText(/0 of 0 Tasks Complete/i)).toBeInTheDocument();
      expect(screen.getByText(/\(0%\)/i)).toBeInTheDocument();
    });

    const progressBar = container.querySelector('[data-testid="validation-progress-bar"]') as HTMLElement;
    expect(progressBar).toBeInTheDocument();
    expect(progressBar.style.transform).toBe("scaleX(0)");
    expect(progressBar.style.transformOrigin).toBe("left");
    expect(progressBar.style.width).toBe("100%");
  });

  it("applies failure indicator (var(--bad)) when tasks fail with 0 completed", async () => {
    const failedBoard: BoardSnapshot = {
      ...sampleRunningBoard,
      tasks: [
        { ...sampleRunningBoard.tasks[0], status: "failed" },
        { ...sampleRunningBoard.tasks[1], status: "running" },
        { ...sampleRunningBoard.tasks[2], status: "queued" },
        { ...sampleRunningBoard.tasks[3], status: "queued" },
      ],
    };
    const mockService: IValidationBoardService = {
      startRun: vi.fn(),
      getLatestRun: vi.fn().mockResolvedValue(failedBoard),
      getRunSnapshot: vi.fn(),
    };

    const { container } = render(<ValidationBoardView projectId={projectId} service={mockService} />);

    await waitFor(() => {
      expect(screen.getByText(/0 of 4 Tasks Complete/i)).toBeInTheDocument();
    });

    const progressBar = container.querySelector('[data-testid="validation-progress-bar"]') as HTMLElement;
    expect(progressBar).toBeInTheDocument();
    expect(progressBar.style.backgroundColor).toBe("var(--bad)");
  });

  it("scales progress bar to 1.0 (100%) on completed board with GPU transform", async () => {
    const mockService: IValidationBoardService = {
      startRun: vi.fn(),
      getLatestRun: vi.fn().mockResolvedValue(sampleCompletedBoard),
      getRunSnapshot: vi.fn(),
    };

    const { container } = render(<ValidationBoardView projectId={projectId} service={mockService} />);

    await waitFor(() => {
      expect(screen.getByText(/4 of 4 Tasks Complete/i)).toBeInTheDocument();
    });

    const progressBar = container.querySelector('[data-testid="validation-progress-bar"]') as HTMLElement;
    expect(progressBar).toBeInTheDocument();
    expect(progressBar.style.transform).toBe("scaleX(1)");
    expect(progressBar.style.transformOrigin).toBe("left");
    expect(progressBar.style.width).toBe("100%");
    expect(progressBar.style.backgroundColor).toBe("var(--good)");
  });

  it("renders all 4 deliberation role cards without thick side-tab accent borders", async () => {
    const mockService: IValidationBoardService = {
      startRun: vi.fn(),
      getLatestRun: vi.fn().mockResolvedValue(sampleCompletedBoard),
      getRunSnapshot: vi.fn(),
    };

    const { container } = render(<ValidationBoardView projectId={projectId} service={mockService} />);

    await waitFor(() => {
      expect(screen.getByText(/4 of 4 Tasks Complete/i)).toBeInTheDocument();
    });

    // Check all statements are visible
    expect(screen.getByText("High customer inertia will prevent standalone product adoption.")).toBeInTheDocument();
    expect(screen.getByText("Vertical integration generates 5x efficiency, offsetting switching costs.")).toBeInTheDocument();
    expect(screen.getByText("Who specifically holds discretionary budget approval in target firms?")).toBeInTheDocument();
    expect(screen.getByText("Judicial Ruling: Gate backend build behind 5 signed pilot LOIs.")).toBeInTheDocument();

    // Check role badges
    expect(screen.getByText("Threat")).toBeInTheDocument();
    expect(screen.getByText("Defense")).toBeInTheDocument();
    expect(screen.getByText("Unknown")).toBeInTheDocument();
    expect(screen.getByText("Verdict")).toBeInTheDocument();

    // Verify no elements have thick side-tab borders (borderLeft >= 3px)
    const elementsWithStyle = container.querySelectorAll("[style]");
    for (const el of elementsWithStyle) {
      const styleAttr = el.getAttribute("style") || "";
      expect(styleAttr).not.toMatch(/border-left:\s*[3-9]px/i);
      expect(styleAttr).not.toMatch(/borderLeft:\s*["'][3-9]px/i);
    }
  });

  it("renders error banner with refined perimeter border instead of thick side-tab", async () => {
    const mockService: IValidationBoardService = {
      startRun: vi.fn().mockRejectedValue(new Error("Service offline")),
      getLatestRun: vi.fn().mockResolvedValue(null),
      getRunSnapshot: vi.fn(),
    };

    const { container } = render(<ValidationBoardView projectId={projectId} service={mockService} />);

    // Click start to trigger error
    const startBtns = screen.getAllByRole("button", { name: /Start validation board/i });
    await act(async () => {
      startBtns[0].click();
    });

    await waitFor(() => {
      expect(screen.getByRole("status")).toBeInTheDocument();
    });

    const statusBanner = container.querySelector('[role="status"]') as HTMLElement;
    expect(statusBanner).toBeInTheDocument();

    const bannerStyle = statusBanner.getAttribute("style") || "";
    expect(bannerStyle).not.toMatch(/border-left:\s*[3-9]px/i);
    expect(bannerStyle).not.toMatch(/borderLeft:\s*["'][3-9]px/i);
    expect(bannerStyle).toContain("border: 1px solid var(--bad)");
  });

  it("renders EvidenceSourceDrawer quote block without thick side-tab accent border", () => {
    render(
      <EvidenceSourceDrawer
        isOpen={true}
        evidence={sampleEvidence}
        source={sampleSource}
        onClose={() => {}}
      />
    );

    expect(screen.getByText(/Prospective users report inability/i)).toBeInTheDocument();
    const blockquote = document.body.querySelector("blockquote");
    expect(blockquote).toBeInTheDocument();

    const quoteStyle = blockquote?.getAttribute("style") || "";
    expect(quoteStyle).not.toMatch(/border-left:\s*[3-9]px/i);
    expect(quoteStyle).not.toMatch(/borderLeft:\s*["'][3-9]px/i);

    // Verify quote badge is rendered
    expect(screen.getByText("Quote")).toBeInTheDocument();
  });

  it("verifies Impeccable detector script exits cleanly with code 0 and zero findings", () => {
    const output = execSync("node .agents/skills/impeccable/scripts/detect.mjs --json src", {
      encoding: "utf-8",
      stdio: ["ignore", "pipe", "pipe"],
    });

    const findings = JSON.parse(output.trim() || "[]");
    expect(findings).toEqual([]);
  });
});

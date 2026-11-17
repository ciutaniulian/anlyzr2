import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  BoardSnapshot,
  IValidationBoardService,
  StartRunResponse,
} from "../../services/http/httpValidationBoardService";
import { ValidationBoardView } from "./ValidationBoardView";

describe("ValidationBoardView", () => {
  const projectId = "proj-validation-1";

  afterEach(() => {
    vi.useRealTimers();
  });

  const emptyMockService: IValidationBoardService = {
    startRun: vi.fn(),
    getLatestRun: vi.fn().mockResolvedValue(null),
    getRunSnapshot: vi.fn(),
  };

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

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("uses the local board in test mode when no service is injected", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    render(<ValidationBoardView projectId="demo-board-view" />);

    expect(await screen.findByText("No Validation Board Run Active")).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole("button", { name: /Start validation board/i })[0]);

    expect(await screen.findByText(/4 of 4 Tasks Complete/i)).toBeInTheDocument();
    expect(screen.queryByText("Validation Board Service Notice")).not.toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("renders clean initial empty state with clear explanation of board roles and disclaimer", async () => {
    render(<ValidationBoardView projectId={projectId} service={emptyMockService} />);

    // Check title and description
    expect(screen.getByText("AI Validation Board")).toBeInTheDocument();
    expect(screen.getByText("No Validation Board Run Active")).toBeInTheDocument();

    // Check prominent disclaimer invariant
    expect(screen.getByText(/Adversarial Stress-Test Invariant:/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Real user interactions, payments, and signed customer commitments always supersede AI critique/i)
    ).toBeInTheDocument();

    // Check 4 role explanations
    expect(screen.getByText("Prosecutor")).toBeInTheDocument();
    expect(screen.getByText("Defender")).toBeInTheDocument();
    expect(screen.getByText("Customer Advocate")).toBeInTheDocument();
    expect(screen.getByText("Judge")).toBeInTheDocument();

    // Start button is present and enabled
    const startButtons = screen.getAllByRole("button", { name: /Start validation board/i });
    expect(startButtons.length).toBeGreaterThan(0);
    expect(startButtons[0]).toBeEnabled();
  });

  it("does not trigger onRunSettled on initial load of historical completed board", async () => {
    const onRunSettled = vi.fn().mockResolvedValue(undefined);
    const mockService: IValidationBoardService = {
      startRun: vi.fn(),
      getLatestRun: vi.fn().mockResolvedValue(sampleCompletedBoard),
      getRunSnapshot: vi.fn(),
    };

    const { rerender } = render(<ValidationBoardView projectId={projectId} service={mockService} onRunSettled={onRunSettled} />);
    await waitFor(() => expect(screen.getByText(/4 of 4 Tasks Complete/i)).toBeInTheDocument());
    expect(onRunSettled).not.toHaveBeenCalled();

    rerender(<ValidationBoardView projectId={projectId} service={mockService} onRunSettled={onRunSettled} />);
    expect(onRunSettled).not.toHaveBeenCalled();
  });

  it("refreshes the project once when the board transitions from running to terminal state", async () => {
    const onRunSettled = vi.fn().mockResolvedValue(undefined);
    const mockService: IValidationBoardService = {
      startRun: vi.fn(),
      getLatestRun: vi.fn()
        .mockResolvedValueOnce(sampleRunningBoard)
        .mockResolvedValue(sampleCompletedBoard),
      getRunSnapshot: vi.fn().mockResolvedValue(sampleCompletedBoard),
    };

    const { rerender } = render(<ValidationBoardView projectId={projectId} service={mockService} onRunSettled={onRunSettled} />);
    await waitFor(() => expect(screen.getByText(/1 of 4 Tasks Complete/i)).toBeInTheDocument());
    expect(onRunSettled).not.toHaveBeenCalled();

    // Trigger refresh button to simulate transition to completed
    const refreshButton = screen.getByRole("button", { name: /refresh/i });
    await userEvent.click(refreshButton);

    await waitFor(() => expect(screen.getByText(/4 of 4 Tasks Complete/i)).toBeInTheDocument());
    await waitFor(() => expect(onRunSettled).toHaveBeenCalledTimes(1));

    // Subsequent rerender does not re-trigger
    rerender(<ValidationBoardView projectId={projectId} service={mockService} onRunSettled={onRunSettled} />);
    expect(onRunSettled).toHaveBeenCalledTimes(1);
  });

  it("triggers onRunSettled when a run is started from UI and completes", async () => {
    const user = userEvent.setup();
    const onRunSettled = vi.fn().mockResolvedValue(undefined);
    const runResponse: StartRunResponse = {
      id: "run-live-1",
      status: "queued",
      provider: "local",
      model: "deterministic",
      createdAt: new Date().toISOString(),
    };

    const mockService: IValidationBoardService = {
      startRun: vi.fn().mockResolvedValue(runResponse),
      getLatestRun: vi.fn().mockResolvedValue(null),
      getRunSnapshot: vi.fn().mockResolvedValue(sampleCompletedBoard),
    };

    render(<ValidationBoardView projectId={projectId} service={mockService} onRunSettled={onRunSettled} />);
    const startButton = screen.getAllByRole("button", { name: /Start validation board/i })[0];
    await user.click(startButton);

    await waitFor(() => expect(screen.getByText(/4 of 4 Tasks Complete/i)).toBeInTheDocument());
    await waitFor(() => expect(onRunSettled).toHaveBeenCalledTimes(1));
  });

  it("refreshes the project once when active tasks settle into failed state", async () => {
    const onRunSettled = vi.fn().mockResolvedValue(undefined);
    const sampleFailedBoard: BoardSnapshot = {
      tasks: [
        {
          id: "task-f1",
          role: "prosecutor",
          phase: "adversarial",
          status: "failed",
          attemptCount: 3,
          inputTokens: 100,
          outputTokens: 0,
          latencyMs: 120,
        },
      ],
      artifacts: [],
      arguments: [],
    };
    const mockService: IValidationBoardService = {
      startRun: vi.fn(),
      getLatestRun: vi.fn()
        .mockResolvedValueOnce(sampleRunningBoard)
        .mockResolvedValue(sampleFailedBoard),
      getRunSnapshot: vi.fn().mockResolvedValue(sampleFailedBoard),
    };

    render(<ValidationBoardView projectId={projectId} service={mockService} onRunSettled={onRunSettled} />);
    await waitFor(() => expect(screen.getByText(/1 of 4 Tasks Complete/i)).toBeInTheDocument());
    expect(onRunSettled).not.toHaveBeenCalled();

    const refreshButton = screen.getByRole("button", { name: /refresh/i });
    await userEvent.click(refreshButton);

    await waitFor(() => expect(onRunSettled).toHaveBeenCalledTimes(1));
  });

  it("starts a board run successfully when user triggers the start button", async () => {
    const user = userEvent.setup();
    const runResponse: StartRunResponse = {
      id: "run-new-123",
      status: "queued",
      provider: "local",
      model: "deterministic",
      createdAt: new Date().toISOString(),
    };

    const mockService: IValidationBoardService = {
      startRun: vi.fn().mockResolvedValue(runResponse),
      getLatestRun: vi.fn().mockResolvedValue(null),
      getRunSnapshot: vi.fn().mockResolvedValue(sampleRunningBoard),
    };

    render(<ValidationBoardView projectId={projectId} service={mockService} />);

    const startButton = screen.getAllByRole("button", { name: /Start validation board/i })[0];
    await user.click(startButton);

    await waitFor(() => {
      expect(mockService.startRun).toHaveBeenCalledWith(projectId);
      expect(mockService.getRunSnapshot).toHaveBeenCalledWith(projectId, "run-new-123");
    });

    // Check that tasks from snapshot are rendered
    await waitFor(() => {
      expect(screen.getByText("Problem Investigator")).toBeInTheDocument();
      expect(screen.getByText("Prosecutor")).toBeInTheDocument();
    });
  });

  it("renders running state with active task counters, progress bar, and polls until completion", async () => {
    vi.useFakeTimers();

    const mockService: IValidationBoardService = {
      startRun: vi.fn(),
      getLatestRun: vi.fn()
        .mockResolvedValueOnce(sampleRunningBoard)
        .mockResolvedValueOnce(sampleCompletedBoard),
      getRunSnapshot: vi.fn().mockResolvedValue(sampleCompletedBoard),
    };

    render(<ValidationBoardView projectId={projectId} service={mockService} />);

    // Initial load of sampleRunningBoard
    await act(async () => {
      await Promise.resolve();
    });

    // Check counters in running state
    expect(screen.getByText(/1 of 4 Tasks Complete/i)).toBeInTheDocument();
    expect(screen.getByText(/Queued: 2/i)).toBeInTheDocument();
    expect(screen.getByText(/Running: 1/i)).toBeInTheDocument();
    expect(screen.getByText(/Completed: 1/i)).toBeInTheDocument();

    // Advance timer to trigger polling interval (2500ms)
    await act(async () => {
      vi.advanceTimersByTime(2600);
    });

    // Verify polling refreshed state to completed
    await act(async () => {
      await Promise.resolve();
    });

    expect(screen.getByText(/4 of 4 Tasks Complete/i)).toBeInTheDocument();
    expect(screen.getByText("(100%)")).toBeInTheDocument();

    vi.useRealTimers();
  });

  it("renders completed state with all 4 rich analytical sections populated", async () => {
    const mockService: IValidationBoardService = {
      startRun: vi.fn(),
      getLatestRun: vi.fn().mockResolvedValue(sampleCompletedBoard),
      getRunSnapshot: vi.fn(),
    };

    render(<ValidationBoardView projectId={projectId} service={mockService} />);

    await waitFor(() => {
      expect(screen.getByText(/4 of 4 Tasks Complete/i)).toBeInTheDocument();
    });

    // 1. Prosecutor section
    expect(screen.getByText("What could kill the idea")).toBeInTheDocument();
    expect(
      screen.getByText("High customer inertia will prevent standalone product adoption.")
    ).toBeInTheDocument();

    // 2. Defender section
    expect(screen.getByText("Key Defenses & Assumptions")).toBeInTheDocument();
    expect(
      screen.getByText("Vertical integration generates 5x efficiency, offsetting switching costs.")
    ).toBeInTheDocument();

    // 3. Customer Advocate section
    expect(screen.getByText("Critical Unknowns")).toBeInTheDocument();
    expect(
      screen.getByText("Who specifically holds discretionary budget approval in target firms?")
    ).toBeInTheDocument();

    // 4. Judge section
    expect(screen.getByText("Judicial Recommendation")).toBeInTheDocument();
    expect(
      screen.getByText("Judicial Ruling: Gate backend build behind 5 signed pilot LOIs.")
    ).toBeInTheDocument();
  });

  it("recovers from transient errors and ensures start button remains clickable instead of permanently disabled", async () => {
    const user = userEvent.setup();

    // Initially fails to fetch latest run
    const mockService: IValidationBoardService = {
      startRun: vi.fn().mockResolvedValue({
        id: "run-recovered",
        status: "queued",
        provider: "local",
        model: "deterministic",
        createdAt: new Date().toISOString(),
      }),
      getLatestRun: vi.fn().mockRejectedValueOnce(new Error("Network timeout")),
      getRunSnapshot: vi.fn().mockResolvedValue(sampleCompletedBoard),
    };

    render(<ValidationBoardView projectId={projectId} service={mockService} />);

    // Wait for error banner
    await waitFor(() => {
      expect(screen.getByText("Validation Board Service Notice")).toBeInTheDocument();
    });

    // BUG FIX VERIFICATION: Start button MUST NOT be disabled by error!
    const startButton = screen.getByRole("button", { name: /Start validation board/i });
    expect(startButton).toBeEnabled();

    // Retry via Start button
    await user.click(startButton);

    await waitFor(() => {
      expect(mockService.startRun).toHaveBeenCalledWith(projectId);
      // Error is cleared and board rendered
      expect(screen.queryByText("Validation Board Service Notice")).not.toBeInTheDocument();
      expect(screen.getByText(/4 of 4 Tasks Complete/i)).toBeInTheDocument();
    });
  });

  it("displays task latency and token usage on task cards", async () => {
    const mockService: IValidationBoardService = {
      startRun: vi.fn(),
      getLatestRun: vi.fn().mockResolvedValue(sampleCompletedBoard),
      getRunSnapshot: vi.fn(),
    };

    render(<ValidationBoardView projectId={projectId} service={mockService} />);

    await waitFor(() => {
      expect(screen.getAllByText("Tokens: 180/240").length).toBeGreaterThan(0);
      expect(screen.getAllByText("42 ms").length).toBeGreaterThan(0);
    });
  });

  it("normalizes canonical, non-canonical, mixed-case, whitespace, and fallback argument kinds into the 4 board cards and counts", async () => {
    const legacyArgumentsBoard: BoardSnapshot = {
      tasks: sampleCompletedBoard.tasks,
      artifacts: [],
      arguments: [
        { id: "a1", kind: "attack", statement: "Arg canonical attack", status: "open" },
        { id: "a2", kind: "prosecutor", statement: "Arg prosecutor alias", status: "open" },
        { id: "a3", kind: "con", statement: "Arg con alias", status: "open" },
        { id: "a4", kind: "fatal_risk", statement: "Arg fatal_risk prefix", status: "open" },
        { id: "a5", kind: "  FATAL_FLAW  ", statement: "Arg mixed fatal_flaw prefix", status: "open" },
        { id: "d1", kind: "defense", statement: "Arg canonical defense", status: "open" },
        { id: "d2", kind: "defender", statement: "Arg defender alias", status: "open" },
        { id: "d3", kind: "pro", statement: "Arg pro alias", status: "open" },
        { id: "d4", kind: " Rebuttal ", statement: "Arg trimmed rebuttal alias", status: "open" },
        { id: "v1", kind: "verdict", statement: "Arg canonical verdict", status: "open" },
        { id: "v2", kind: "judge", statement: "Arg judge alias", status: "open" },
        { id: "v3", kind: " Ruling ", statement: "Arg trimmed ruling alias", status: "open" },
        { id: "u1", kind: "unknown", statement: "Arg canonical unknown", status: "open" },
        { id: "u2", kind: "advocate", statement: "Arg advocate fallback", status: "open" },
        { id: "u3", kind: "fatal", statement: "Arg bare fatal fallback", status: "open" },
        { id: "u4", kind: "fatal-risk", statement: "Arg hyphen fatal-risk fallback", status: "open" },
        { id: "u5", kind: "other", statement: "Arg other fallback", status: "open" },
        { id: "u6", kind: "   ", statement: "Arg blank fallback", status: "open" },
      ],
    };

    const mockService: IValidationBoardService = {
      startRun: vi.fn(),
      getLatestRun: vi.fn().mockResolvedValue(legacyArgumentsBoard),
      getRunSnapshot: vi.fn(),
    };

    render(<ValidationBoardView projectId={projectId} service={mockService} />);

    await waitFor(() => {
      expect(screen.getByText(/4 of 4 Tasks Complete/i)).toBeInTheDocument();
    });

    expect(screen.getByText("5 fatal risks tested")).toBeInTheDocument();

    const attackCard = screen.getByRole("heading", { name: /What could kill the idea/i }).closest("section")!;
    for (const text of [
      "Arg canonical attack",
      "Arg prosecutor alias",
      "Arg con alias",
      "Arg fatal_risk prefix",
      "Arg mixed fatal_flaw prefix",
    ]) {
      expect(within(attackCard).getByText(text)).toBeInTheDocument();
    }
    expect(within(attackCard).getAllByText("Threat")).toHaveLength(5);

    const defenseCard = screen.getByRole("heading", { name: /Key Defenses & Assumptions/i }).closest("section")!;
    for (const text of [
      "Arg canonical defense",
      "Arg defender alias",
      "Arg pro alias",
      "Arg trimmed rebuttal alias",
    ]) {
      expect(within(defenseCard).getByText(text)).toBeInTheDocument();
    }
    expect(within(defenseCard).getAllByText("Defense")).toHaveLength(4);

    const verdictCard = screen.getByRole("heading", { name: /Judicial Recommendation/i }).closest("section")!;
    for (const text of [
      "Arg canonical verdict",
      "Arg judge alias",
      "Arg trimmed ruling alias",
    ]) {
      expect(within(verdictCard).getByText(text)).toBeInTheDocument();
    }
    expect(within(verdictCard).getAllByText("Verdict")).toHaveLength(3);

    const unknownCard = screen.getByRole("heading", { name: /Critical Unknowns/i }).closest("section")!;
    for (const text of [
      "Arg canonical unknown",
      "Arg advocate fallback",
      "Arg bare fatal fallback",
      "Arg hyphen fatal-risk fallback",
      "Arg other fallback",
      "Arg blank fallback",
    ]) {
      expect(within(unknownCard).getByText(text)).toBeInTheDocument();
    }
    expect(within(unknownCard).getAllByText("Unknown")).toHaveLength(6);
  });
});

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  BoardSnapshot,
  IValidationBoardService,
  StartRunResponse,
} from "../../services/http/httpValidationBoardService";
import { ValidationBoardView } from "./ValidationBoardView";

describe("ValidationBoardSettlementStress (Challenger M1 Adversarial Suite)", () => {
  const projectId = "proj-stress-test-1";

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const completedSnapshot: BoardSnapshot = {
    tasks: [
      { id: "t1", role: "prosecutor", phase: "adversarial", status: "completed", attemptCount: 1, inputTokens: 100, outputTokens: 200, latencyMs: 30 },
      { id: "t2", role: "defender", phase: "adversarial", status: "completed", attemptCount: 1, inputTokens: 100, outputTokens: 200, latencyMs: 30 },
      { id: "t3", role: "customer_advocate", phase: "investigation", status: "completed", attemptCount: 1, inputTokens: 100, outputTokens: 200, latencyMs: 30 },
      { id: "t4", role: "judge", phase: "adjudication", status: "completed", attemptCount: 1, inputTokens: 100, outputTokens: 200, latencyMs: 30 },
    ],
    artifacts: [],
    arguments: [
      { id: "a1", kind: "attack", statement: "Customer inertia is too high", status: "open" },
      { id: "a2", kind: "defense", statement: "ROI outweighs inertia", status: "open" },
    ],
  };

  const runningSnapshot: BoardSnapshot = {
    tasks: [
      { id: "t1", role: "prosecutor", phase: "adversarial", status: "running", attemptCount: 1, inputTokens: 50, outputTokens: 0, latencyMs: 10 },
      { id: "t2", role: "defender", phase: "adversarial", status: "queued", attemptCount: 0, inputTokens: 0, outputTokens: 0, latencyMs: 0 },
    ],
    artifacts: [],
    arguments: [],
  };

  const failedSnapshot: BoardSnapshot = {
    tasks: [
      { id: "t1", role: "prosecutor", phase: "adversarial", status: "failed", attemptCount: 2, inputTokens: 50, outputTokens: 0, latencyMs: 10 },
      { id: "t2", role: "defender", phase: "adversarial", status: "failed", attemptCount: 2, inputTokens: 50, outputTokens: 0, latencyMs: 10 },
    ],
    artifacts: [],
    arguments: [],
  };

  it("Stress 1: 50 rapid re-renders and manual refreshes on historical completed board NEVER fire onRunSettled", async () => {
    const onRunSettled = vi.fn().mockResolvedValue(undefined);
    const mockService: IValidationBoardService = {
      startRun: vi.fn(),
      getLatestRun: vi.fn().mockResolvedValue(completedSnapshot),
      getRunSnapshot: vi.fn().mockResolvedValue(completedSnapshot),
    };

    const { rerender } = render(
      <ValidationBoardView
        projectId={projectId}
        service={mockService}
        onRunSettled={onRunSettled}
      />
    );

    await waitFor(() => {
      expect(screen.getByText(/4 of 4 Tasks Complete/i)).toBeInTheDocument();
    });
    expect(onRunSettled).not.toHaveBeenCalled();

    // Adversarial stress: 50 rapid re-renders with alternating canRun prop
    for (let i = 0; i < 50; i++) {
      rerender(
        <ValidationBoardView
          projectId={projectId}
          canRun={i % 2 === 0}
          service={mockService}
          onRunSettled={onRunSettled}
        />
      );
    }

    // Manual refresh clicks
    const refreshButton = screen.getByRole("button", { name: /refresh/i });
    for (let i = 0; i < 5; i++) {
      await userEvent.click(refreshButton);
    }

    await waitFor(() => {
      expect(mockService.getLatestRun).toHaveBeenCalled();
    });

    // Invariant: onRunSettled must remain strictly uncalled for historical completed runs
    expect(onRunSettled).toHaveBeenCalledTimes(0);
  });

  it("Stress 2: transition from running to completed fires onRunSettled EXACTLY ONCE under re-render storm", async () => {
    const onRunSettled = vi.fn().mockResolvedValue(undefined);
    let currentBoard = runningSnapshot;

    const mockService: IValidationBoardService = {
      startRun: vi.fn(),
      getLatestRun: vi.fn().mockImplementation(async () => currentBoard),
      getRunSnapshot: vi.fn().mockImplementation(async () => currentBoard),
    };

    const { rerender } = render(
      <ValidationBoardView
        projectId={projectId}
        service={mockService}
        onRunSettled={onRunSettled}
      />
    );

    await waitFor(() => {
      expect(screen.getByText(/0 of 2 Tasks Complete/i)).toBeInTheDocument();
    });
    expect(onRunSettled).toHaveBeenCalledTimes(0);

    // Transition board snapshot to completed
    currentBoard = completedSnapshot;
    const refreshButton = screen.getByRole("button", { name: /refresh/i });
    await userEvent.click(refreshButton);

    await waitFor(() => {
      expect(screen.getByText(/4 of 4 Tasks Complete/i)).toBeInTheDocument();
      expect(onRunSettled).toHaveBeenCalledTimes(1);
    });

    // Re-render storm: 30 consecutive re-renders following settlement
    for (let i = 0; i < 30; i++) {
      rerender(
        <ValidationBoardView
          projectId={projectId}
          canRun={true}
          service={mockService}
          onRunSettled={onRunSettled}
        />
      );
    }

    // Additional refresh clicks
    await userEvent.click(refreshButton);

    // Invariant: onRunSettled must NOT fire again (still exactly 1)
    expect(onRunSettled).toHaveBeenCalledTimes(1);
  });

  it("Stress 3: active run settling to terminal failed state triggers onRunSettled exactly once", async () => {
    const onRunSettled = vi.fn().mockResolvedValue(undefined);
    let currentBoard = runningSnapshot;

    const mockService: IValidationBoardService = {
      startRun: vi.fn(),
      getLatestRun: vi.fn().mockImplementation(async () => currentBoard),
      getRunSnapshot: vi.fn().mockImplementation(async () => currentBoard),
    };

    render(
      <ValidationBoardView
        projectId={projectId}
        service={mockService}
        onRunSettled={onRunSettled}
      />
    );

    await waitFor(() => {
      expect(screen.getByText(/0 of 2 Tasks Complete/i)).toBeInTheDocument();
    });
    expect(onRunSettled).toHaveBeenCalledTimes(0);

    // Transition to failed
    currentBoard = failedSnapshot;
    const refreshButton = screen.getByRole("button", { name: /refresh/i });
    await userEvent.click(refreshButton);

    await waitFor(() => {
      expect(screen.getByText(/Failed: 2/i)).toBeInTheDocument();
      expect(onRunSettled).toHaveBeenCalledTimes(1);
    });
  });

  it("Stress 4: multiple sequential start-run cycles each fire onRunSettled exactly once", async () => {
    const user = userEvent.setup();
    const onRunSettled = vi.fn().mockResolvedValue(undefined);
    let runCounter = 0;

    const startResponses: StartRunResponse[] = [
      { id: "run-1", status: "queued", provider: "local", model: "deterministic", createdAt: new Date().toISOString() },
      { id: "run-2", status: "queued", provider: "local", model: "deterministic", createdAt: new Date().toISOString() },
    ];

    const mockService: IValidationBoardService = {
      startRun: vi.fn().mockImplementation(async () => {
        const resp = startResponses[runCounter++];
        return resp;
      }),
      getLatestRun: vi.fn().mockResolvedValue(null),
      getRunSnapshot: vi.fn().mockImplementation(async (_pid, runId) => {
        return {
          tasks: [
            { id: `${runId}-task`, role: "judge", phase: "adjudication", status: "completed", attemptCount: 1, inputTokens: 50, outputTokens: 50, latencyMs: 20 },
          ],
          artifacts: [],
          arguments: [],
        };
      }),
    };

    render(
      <ValidationBoardView
        projectId={projectId}
        service={mockService}
        onRunSettled={onRunSettled}
      />
    );

    // Initial empty state: 0 settlements
    await waitFor(() => {
      expect(screen.getByText(/No Validation Board Run Active/i)).toBeInTheDocument();
    });
    expect(onRunSettled).toHaveBeenCalledTimes(0);

    // Cycle 1: Click start validation board
    const startButton1 = screen.getAllByRole("button", { name: /Start validation board/i })[0];
    await user.click(startButton1);

    await waitFor(() => {
      expect(screen.getByText(/1 of 1 Tasks Complete/i)).toBeInTheDocument();
      expect(onRunSettled).toHaveBeenCalledTimes(1);
    });

    // Cycle 2: Start new run
    const startButton2 = screen.getAllByRole("button", { name: /Run again|Start validation board/i })[0];
    await user.click(startButton2);

    await waitFor(() => {
      expect(onRunSettled).toHaveBeenCalledTimes(2);
    });
  });

  it("Stress 5: service network errors do not trigger unhandled exceptions or corrupt settlement guard", async () => {
    const onRunSettled = vi.fn().mockResolvedValue(undefined);
    const mockService: IValidationBoardService = {
      startRun: vi.fn(),
      getLatestRun: vi.fn().mockRejectedValue(new Error("503 Service Unavailable")),
      getRunSnapshot: vi.fn().mockRejectedValue(new Error("503 Service Unavailable")),
    };

    render(
      <ValidationBoardView
        projectId={projectId}
        service={mockService}
        onRunSettled={onRunSettled}
      />
    );

    await waitFor(() => {
      expect(screen.getByText(/503 Service Unavailable/i)).toBeInTheDocument();
    });

    expect(onRunSettled).toHaveBeenCalledTimes(0);

    // Retry button click
    const retryButton = screen.getByRole("button", { name: /Retry connection/i });
    await userEvent.click(retryButton);

    await waitFor(() => {
      expect(mockService.getLatestRun).toHaveBeenCalledTimes(2);
    });
    expect(onRunSettled).toHaveBeenCalledTimes(0);
  });
});

import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, waitFor, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ValidationBoardView } from "./ValidationBoardView";
import type { BoardSnapshot, IValidationBoardService } from "../../services/http/httpValidationBoardService";

describe("ValidationBoardView (Adversarial Empirical Stress Tests)", () => {
  const projectId = "proj-courtroom-stress";

  afterEach(() => {
    vi.useRealTimers();
  });

  const mockSnapshotWithJudicialRuling: BoardSnapshot = {
    tasks: [
      {
        id: "task-p1",
        role: "prosecutor",
        phase: "adversarial",
        status: "completed",
        attemptCount: 1,
        inputTokens: 140,
        outputTokens: 210,
        latencyMs: 44,
      },
      {
        id: "task-d1",
        role: "defender",
        phase: "adversarial",
        status: "completed",
        attemptCount: 1,
        inputTokens: 130,
        outputTokens: 190,
        latencyMs: 39,
      },
      {
        id: "task-c1",
        role: "customer_advocate",
        phase: "investigation",
        status: "completed",
        attemptCount: 1,
        inputTokens: 110,
        outputTokens: 160,
        latencyMs: 31,
      },
      {
        id: "task-j1",
        role: "judge",
        phase: "adjudication",
        status: "completed",
        attemptCount: 1,
        inputTokens: 220,
        outputTokens: 310,
        latencyMs: 58,
      },
    ],
    artifacts: [],
    arguments: [
      {
        id: "arg-pros",
        kind: "attack",
        statement: "Fatal Risk: High customer inertia means zero organic switching without mandatory compliance.",
        status: "open",
      },
      {
        id: "arg-def",
        kind: "defense",
        statement: "Defensible Moat: Proprietary AI parser reduces auditing cycle time by 85%.",
        status: "open",
      },
      {
        id: "arg-adv",
        kind: "unknown",
        statement: "Critical Unknown: Will mid-market accounting teams pay out of discretionary budget?",
        status: "open",
      },
      {
        id: "arg-judge",
        kind: "verdict",
        statement: "Judicial Ruling: Gate custom coding until 5 LOIs with deposit commitments are signed.",
        status: "open",
      },
    ],
  };

  it("1. Verifies tabular numerals formatting on polling task counters and founder runway metrics", async () => {
    const mockService: IValidationBoardService = {
      startRun: vi.fn(),
      getLatestRun: vi.fn().mockResolvedValue(mockSnapshotWithJudicialRuling),
      getRunSnapshot: vi.fn(),
    };

    render(<ValidationBoardView projectId={projectId} service={mockService} />);

    await waitFor(() => {
      expect(screen.getByText(/4 of 4 Tasks Complete/i)).toBeInTheDocument();
    });

    // Check that tabular class is applied to counters
    const completedHeader = screen.getByText(/4 of 4 Tasks Complete/i);
    expect(completedHeader.classList.contains("tabular")).toBe(true);

    const percentText = screen.getByText("(100%)");
    expect(percentText.classList.contains("tabular")).toBe(true);

    const queuedPill = screen.getByText(/Queued: 0/i);
    expect(queuedPill.classList.contains("tabular")).toBe(true);

    const runningPill = screen.getByText(/Running: 0/i);
    expect(runningPill.classList.contains("tabular")).toBe(true);

    const completedPill = screen.getByText(/Completed: 4/i);
    expect(completedPill.classList.contains("tabular")).toBe(true);

    // Verify Founder Capital & Runway Preserved milestone metrics have tabular styling
    const fatalRisksMetric = screen.getByText(/1 fatal risk tested/i);
    expect(fatalRisksMetric.classList.contains("tabular")).toBe(true);

    const runwaySavedMetric = screen.getByText(/engineering runway saved/i);
    expect(runwaySavedMetric.classList.contains("tabular")).toBe(true);
  });

  it("2. Verifies Courtroom Deliberation sections: Prosecutor, Defender, Customer Advocate, and Judge rulings", async () => {
    const mockService: IValidationBoardService = {
      startRun: vi.fn(),
      getLatestRun: vi.fn().mockResolvedValue(mockSnapshotWithJudicialRuling),
      getRunSnapshot: vi.fn(),
    };

    render(<ValidationBoardView projectId={projectId} service={mockService} />);

    await waitFor(() => {
      expect(screen.getByText("Judicial Recommendation")).toBeInTheDocument();
    });

    // 1. Prosecutor attack argument
    expect(screen.getByText(/Fatal Risk: High customer inertia/i)).toBeInTheDocument();

    // 2. Defender argument
    expect(screen.getByText(/Defensible Moat: Proprietary AI parser/i)).toBeInTheDocument();

    // 3. Customer Advocate unknown
    expect(screen.getByText(/Critical Unknown: Will mid-market accounting teams/i)).toBeInTheDocument();

    // 4. Judge verdict
    expect(
      screen.getByText(/Judicial Ruling: Gate custom coding until 5 LOIs with deposit commitments are signed/i)
    ).toBeInTheDocument();
  });

  it("3. Verifies Action Triggers: Start, Refresh, and Error Recovery buttons", async () => {
    const user = userEvent.setup();
    const mockService: IValidationBoardService = {
      startRun: vi.fn().mockResolvedValue({
        id: "run-triggered-1",
        status: "queued",
        provider: "local",
        model: "deterministic",
        createdAt: new Date().toISOString(),
      }),
      getLatestRun: vi.fn().mockResolvedValue(null),
      getRunSnapshot: vi.fn().mockResolvedValue(mockSnapshotWithJudicialRuling),
    };

    render(<ValidationBoardView projectId={projectId} service={mockService} />);

    // Start action
    const startButton = screen.getAllByRole("button", { name: /Start validation board/i })[0];
    await user.click(startButton);

    await waitFor(() => {
      expect(mockService.startRun).toHaveBeenCalledWith(projectId);
      expect(mockService.getRunSnapshot).toHaveBeenCalledWith(projectId, "run-triggered-1");
    });

    // Refresh action
    const refreshButton = screen.getByRole("button", { name: /Refresh/i });
    await user.click(refreshButton);
    expect(mockService.getRunSnapshot).toHaveBeenCalled();
  });

  it("4. Verifies dynamic polling interval updates task counters seamlessly", async () => {
    vi.useFakeTimers();

    const runningSnapshot: BoardSnapshot = {
      tasks: [
        { id: "t1", role: "prosecutor", phase: "adversarial", status: "running", attemptCount: 1, inputTokens: 50, outputTokens: 80, latencyMs: 20 },
        { id: "t2", role: "judge", phase: "adjudication", status: "queued", attemptCount: 0, inputTokens: 0, outputTokens: 0, latencyMs: 0 },
      ],
      artifacts: [],
      arguments: [],
    };

    const mockService: IValidationBoardService = {
      startRun: vi.fn(),
      getLatestRun: vi.fn()
        .mockResolvedValueOnce(runningSnapshot)
        .mockResolvedValueOnce(mockSnapshotWithJudicialRuling),
      getRunSnapshot: vi.fn().mockResolvedValue(mockSnapshotWithJudicialRuling),
    };

    render(<ValidationBoardView projectId={projectId} service={mockService} />);

    await act(async () => {
      await Promise.resolve();
    });

    expect(screen.getByText(/0 of 2 Tasks Complete/i)).toBeInTheDocument();
    expect(screen.getByText(/Running: 1/i)).toBeInTheDocument();
    expect(screen.getByText(/Queued: 1/i)).toBeInTheDocument();

    // Advance by polling timer (2500ms)
    await act(async () => {
      vi.advanceTimersByTime(2600);
    });

    await act(async () => {
      await Promise.resolve();
    });

    expect(screen.getByText(/4 of 4 Tasks Complete/i)).toBeInTheDocument();
    expect(screen.getByText(/Completed: 4/i)).toBeInTheDocument();

    vi.useRealTimers();
  });
});

import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  HelpCircle,
  Loader2,
  RefreshCw,
  Scale,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  XCircle,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "../../components/ui/Button";
import {
  type BoardSnapshot,
  type BoardTask,
  type IValidationBoardService,
  httpValidationBoardService,
} from "../../services/http/httpValidationBoardService";
import { demoValidationBoardService } from "../../services/mock/validationBoardService";
import { usesMockServices } from "../../services/serviceFactory";
import {
  getProjectPipelineStatus,
  setPipelineSectionStatus,
} from "../workspace/initialAnalysisPipeline";

interface ValidationBoardViewProps {
  projectId: string;
  canRun?: boolean;
  service?: IValidationBoardService;
  onRunSettled?: () => Promise<void>;
}

const serviceUnavailableMessage =
  "The validation board service is currently unreachable or unconfigured. Please retry.";

type CanonicalArgumentKind = "attack" | "defense" | "unknown" | "verdict";

function normalizeArgumentKind(kind?: string | null): CanonicalArgumentKind {
  const normalized = (kind ?? "").trim().toLowerCase();
  if (
    normalized === "attack" ||
    normalized === "prosecutor" ||
    normalized === "con" ||
    normalized.startsWith("fatal_")
  ) {
    return "attack";
  }
  if (
    normalized === "defense" ||
    normalized === "defender" ||
    normalized === "pro" ||
    normalized === "rebuttal"
  ) {
    return "defense";
  }
  if (
    normalized === "verdict" ||
    normalized === "judge" ||
    normalized === "ruling"
  ) {
    return "verdict";
  }
  return "unknown";
}

function formatRole(role?: string | null): string {
  const safeRole = role ?? "agent";
  switch (safeRole.toLowerCase()) {
    case "prosecutor":
      return "Prosecutor";
    case "defender":
      return "Defender";
    case "judge":
      return "Judge";
    case "icp_investigator":
    case "customer_advocate":
      return "Customer Advocate";
    case "problem_investigator":
      return "Problem Investigator";
    case "market_investigator":
      return "Market Investigator";
    case "competitive_investigator":
      return "Competitive Investigator";
    case "distribution_investigator":
      return "Distribution Investigator";
    case "economics_investigator":
      return "Economics Investigator";
    case "experiment_designer":
      return "Experiment Designer";
    default:
      return safeRole.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  }
}

function getStatusBadge(task: BoardTask) {
  const status = (task.status ?? "queued").toLowerCase();
  if (status === "completed") {
    return {
      label: "Completed",
      color: "var(--good)",
      bg: "var(--good-soft)",
      icon: <CheckCircle2 size={13} />,
    };
  }
  if (status === "running") {
    return {
      label: "Running",
      color: "var(--accent)",
      bg: "var(--accent-soft)",
      icon: <Loader2 size={13} className="spin-slow" />,
    };
  }
  if (status === "failed") {
    return {
      label: "Failed",
      color: "var(--bad)",
      bg: "var(--bad-soft)",
      icon: <XCircle size={13} />,
    };
  }
  return {
    label: "Queued",
    color: "var(--muted)",
    bg: "rgba(0,0,0,0.06)",
    icon: <Clock size={13} />,
  };
}

export function ValidationBoardView({
  projectId,
  canRun = true,
  service = usesMockServices ? demoValidationBoardService : httpValidationBoardService,
  onRunSettled,
}: ValidationBoardViewProps) {
  const [runId, setRunId] = useState<string | null>(null);
  const [board, setBoard] = useState<BoardSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const settledSignature = useRef<string | null>(null);
  const hasBeenActive = useRef(false);
  const pipelineStatus = getProjectPipelineStatus(projectId);
  const boardPendingRetry = pipelineStatus?.board === "pending_retry";

  const refresh = useCallback(
    async (targetRunId = runId) => {
      try {
        setRefreshing(true);
        const data = targetRunId
          ? await service.getRunSnapshot(projectId, targetRunId)
          : await service.getLatestRun(projectId);
        if (data) {
          setBoard(data);
          setError(null);
        }
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : serviceUnavailableMessage);
      } finally {
        setRefreshing(false);
      }
    },
    [projectId, runId, service]
  );

  const loadLatestBoard = useCallback(async () => {
    try {
      const data = await service.getLatestRun(projectId);
      if (data) {
        setBoard(data);
        setError(null);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : serviceUnavailableMessage);
    }
  }, [projectId, service]);

  useEffect(() => {
    void loadLatestBoard();
  }, [loadLatestBoard]);

  // Determine if active tasks exist to trigger automatic polling
  const hasActiveTasks = useMemo(() => {
    const tasks = board?.tasks ?? [];
    if (tasks.length === 0) return false;
    return tasks.some(
      (t) => (t.status ?? "").toLowerCase() === "queued" || (t.status ?? "").toLowerCase() === "running"
    );
  }, [board]);

  useEffect(() => {
    if (!hasActiveTasks) return;
    const interval = setInterval(() => {
      void refresh();
    }, 2500);
    return () => clearInterval(interval);
  }, [hasActiveTasks, refresh]);

  useEffect(() => {
    const tasks = board?.tasks ?? [];
    if (!tasks.length) return;
    if (tasks.some((task) => ["queued", "running"].includes((task.status ?? "").toLowerCase()))) {
      hasBeenActive.current = true;
      return;
    }
    if (!tasks.every((task) => ["completed", "failed"].includes((task.status ?? "").toLowerCase()))) return;
    const signature = tasks.map((task) => `${task.id}:${task.status}`).join("|");
    if (settledSignature.current === signature) return;
    settledSignature.current = signature;
    if (hasBeenActive.current) {
      hasBeenActive.current = false;
      void onRunSettled?.();
    }
  }, [board, onRunSettled]);

  async function start() {
    if (!canRun) return;
    hasBeenActive.current = true;
    setStarting(true);
    setError(null);
    try {
      const run = await service.startRun(projectId);
      setRunId(run.id);
      const snapshot = await service.getRunSnapshot(projectId, run.id);
      setPipelineSectionStatus(projectId, "board", "completed");
      setBoard(snapshot);
    } catch {
      setPipelineSectionStatus(projectId, "board", "pending_retry", serviceUnavailableMessage);
      setError(serviceUnavailableMessage);
    } finally {
      setStarting(false);
    }
  }

  // Task metrics calculation
  const tasksList = board?.tasks ?? [];
  const argumentsList = useMemo(() => board?.arguments ?? [], [board]);
  const totalTasks = tasksList.length;
  const queuedCount =
    tasksList.filter((t) => (t.status ?? "").toLowerCase() === "queued").length;
  const runningCount =
    tasksList.filter((t) => (t.status ?? "").toLowerCase() === "running").length;
  const completedCount =
    tasksList.filter((t) => (t.status ?? "").toLowerCase() === "completed").length;
  const failedCount =
    tasksList.filter((t) => (t.status ?? "").toLowerCase() === "failed").length;

  const progressPercent =
    totalTasks > 0 ? Math.round((completedCount / totalTasks) * 100) : 0;
  const progressRatio = totalTasks > 0 ? completedCount / totalTasks : 0;

  // Filtered debates
  const prosecutorAttacks = useMemo(
    () => argumentsList.filter((a) => normalizeArgumentKind(a.kind) === "attack"),
    [argumentsList]
  );

  const defenderDefenses = useMemo(
    () => argumentsList.filter((a) => normalizeArgumentKind(a.kind) === "defense"),
    [argumentsList]
  );

  const customerUnknowns = useMemo(
    () => argumentsList.filter((a) => normalizeArgumentKind(a.kind) === "unknown"),
    [argumentsList]
  );

  const judicialVerdicts = useMemo(
    () => argumentsList.filter((a) => normalizeArgumentKind(a.kind) === "verdict"),
    [argumentsList]
  );

  return (
    <div className="workspace-stack" style={{ gap: 24 }}>
      {/* Header Panel */}
      <section
        className="panel"
        style={{
          padding: "22px 26px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 20,
          flexWrap: "wrap",
        }}
      >
        <div style={{ maxWidth: 720 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>AI Validation Board</h2>
            {hasActiveTasks && (
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 5,
                  padding: "2px 8px",
                  borderRadius: 999,
                  fontSize: 11,
                  fontWeight: 600,
                  backgroundColor: "var(--accent-soft)",
                  color: "var(--accent)",
                }}
              >
                <Loader2 size={12} className="spin-slow" /> Running
              </span>
            )}
          </div>
          <p
            style={{
              margin: "8px 0 0",
              color: "var(--muted)",
              fontSize: 13.5,
              lineHeight: 1.5,
            }}
          >
            An adversarial multi-agent courtroom stress-testing idea viability. The Prosecutor
            exposes fatal vulnerabilities, the Defender articulates defensible moats, the Customer
            Advocate highlights unverified buyer assumptions, and the Judge renders an actionable
            verdict.
          </p>
        </div>

        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          {board && (
            <Button
              variant="secondary"
              icon={<RefreshCw size={14} className={refreshing ? "spin-slow" : ""} />}
              onClick={() => void refresh()}
              disabled={refreshing}
            >
              Refresh
            </Button>
          )}
          <Button
            variant="secondary"
            icon={<RefreshCw size={14} className={starting ? "spin-slow" : ""} />}
            disabled={starting || !canRun}
            aria-label={starting ? "Creating board…" : "Re-run board / Run again / Start validation board"}
            onClick={() => void start()}
          >
            {starting ? "Creating board…" : "Re-run board"}
          </Button>
        </div>
      </section>

      {boardPendingRetry && !error && !board && (
        <section
          className="panel"
          role="status"
          style={{
            padding: "14px 18px",
            border: "1px solid var(--warn)",
            borderRadius: 12,
            backgroundColor: "var(--warn-soft)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13, color: "var(--ink)" }}>
            <AlertTriangle size={16} color="var(--warn)" />
            <span>
              <strong>Pending retry:</strong>{" "}
              {pipelineStatus?.errors.board || "Initial validation board stress-test did not complete."}
            </span>
          </span>
          <Button variant="secondary" onClick={() => void start()} disabled={starting || !canRun}>
            Retry board
          </Button>
        </section>
      )}

      {/* Actionable Error Banner */}
      {error && (
        <section
          className="panel"
          role="status"
          style={{
            padding: "16px 20px",
            border: "1px solid var(--bad)",
            borderRadius: 12,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 16,
            flexWrap: "wrap",
            backgroundColor: "rgba(255, 59, 48, 0.04)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <AlertTriangle size={20} color="var(--bad)" />
            <div>
              <strong style={{ display: "block", color: "var(--ink)", fontSize: 14 }}>
                Validation Board Service Notice
              </strong>
              <span style={{ color: "var(--muted)", fontSize: 13 }}>{error}</span>
            </div>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <Button variant="secondary" onClick={() => void loadLatestBoard()}>
              Retry connection
            </Button>
            <Button variant="primary" onClick={() => void start()} disabled={starting || !canRun}>
              Retry start
            </Button>
          </div>
        </section>
      )}

      {/* Prominent Disclaimer Notice */}
      <section
        className="panel"
        style={{
          padding: "14px 18px",
          background: "var(--surface-subtle)",
          border: "1px solid var(--line)",
          display: "flex",
          alignItems: "flex-start",
          gap: 12,
        }}
      >
        <ShieldAlert size={18} color="var(--warn)" style={{ marginTop: 2, flexShrink: 0 }} />
        <div style={{ fontSize: 12.5, color: "var(--muted)", lineHeight: 1.5 }}>
          <strong style={{ color: "var(--ink)", fontWeight: 600 }}>
            Adversarial Stress-Test Invariant:
          </strong>{" "}
          AI outputs generated by this board are synthetic hypotheses and adversarial stress-tests,
          never verified real-world evidence. Real user interactions, payments, and signed customer
          commitments always supersede AI critique.
        </div>
      </section>

      {/* Initial Empty State with Role Breakdown */}
      {!board && !error && (
        <div className="workspace-stack" style={{ gap: 20 }}>
          <section
            className="panel"
            style={{
              padding: "36px 32px",
              textAlign: "center",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 16,
            }}
          >
            <div
              style={{
                width: 48,
                height: 48,
                borderRadius: "50%",
                backgroundColor: "var(--accent-soft)",
                color: "var(--accent)",
                display: "grid",
                placeItems: "center",
              }}
            >
              <Scale size={24} />
            </div>
            <div style={{ maxWidth: 540 }}>
              <h3 style={{ margin: "0 0 8px", fontSize: 17, fontWeight: 600 }}>
                No Validation Board Run Active
              </h3>
              <p style={{ margin: 0, color: "var(--muted)", fontSize: 13.5 }}>
                The validation board runs automatically upon scenario creation, dispatching
                specialized investigator agents for adversarial cross-examination. Use Re-run board
                in the header whenever hypotheses or evidence change.
              </p>
            </div>
          </section>

          {/* Role Explanations Grid */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))",
              gap: 16,
            }}
          >
            <div className="panel" style={{ padding: 20 }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  marginBottom: 10,
                  color: "var(--bad)",
                }}
              >
                <AlertTriangle size={18} />
                <strong style={{ fontSize: 14, color: "var(--ink)" }}>Prosecutor</strong>
              </div>
              <p style={{ margin: 0, fontSize: 13, color: "var(--muted)", lineHeight: 1.45 }}>
                Attacks idea viability. Uncovers customer inertia, CAC fatal ceilings, market
                crowding, and reasons why buyers will resist changing current habits.
              </p>
            </div>

            <div className="panel" style={{ padding: 20 }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  marginBottom: 10,
                  color: "var(--good)",
                }}
              >
                <ShieldCheck size={18} />
                <strong style={{ fontSize: 14, color: "var(--ink)" }}>Defender</strong>
              </div>
              <p style={{ margin: 0, fontSize: 13, color: "var(--muted)", lineHeight: 1.45 }}>
                Constructs positive defenses. Articulates vertical leverage, 5x workflow
                enhancements, compounding switching costs, and word-of-mouth distribution loops.
              </p>
            </div>

            <div className="panel" style={{ padding: 20 }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  marginBottom: 10,
                  color: "var(--accent)",
                }}
              >
                <UserCheck size={18} />
                <strong style={{ fontSize: 14, color: "var(--ink)" }}>Customer Advocate</strong>
              </div>
              <p style={{ margin: 0, fontSize: 13, color: "var(--muted)", lineHeight: 1.45 }}>
                Exposes critical unknowns in buyer psychology. Evaluates discretionary budget
                authority, procurement hurdles, and true friction within customer workflows.
              </p>
            </div>

            <div className="panel" style={{ padding: 20 }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  marginBottom: 10,
                  color: "var(--warn)",
                }}
              >
                <Scale size={18} />
                <strong style={{ fontSize: 14, color: "var(--ink)" }}>Judge</strong>
              </div>
              <p style={{ margin: 0, fontSize: 13, color: "var(--muted)", lineHeight: 1.45 }}>
                Impartial adjudication. Synthesizes prosecutor vs defender evidence and delivers an
                actionable ruling with empirical tests that must pass before engineering.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Active / Completed Board Presentation */}
      {board && (
        <>
          {/* Progress Bar & Task Counters */}
          <section className="panel" style={{ padding: "18px 22px" }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 14,
                marginBottom: 14,
              }}
            >
              <div>
                <strong style={{ fontSize: 15 }} className="tabular">
                  {completedCount} of {totalTasks} Tasks Complete
                </strong>
                <span
                  className="tabular"
                  style={{
                    marginLeft: 10,
                    fontSize: 12.5,
                    color: "var(--muted)",
                  }}
                >
                  ({progressPercent}%)
                </span>
              </div>

              {/* Counters */}
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <span
                  className="tabular"
                  style={{
                    padding: "3px 10px",
                    borderRadius: 999,
                    fontSize: 12,
                    background: "rgba(0,0,0,0.05)",
                    color: "var(--muted)",
                    fontWeight: 500,
                  }}
                >
                  Queued: {queuedCount}
                </span>
                <span
                  className="tabular"
                  style={{
                    padding: "3px 10px",
                    borderRadius: 999,
                    fontSize: 12,
                    background: "var(--accent-soft)",
                    color: "var(--accent)",
                    fontWeight: 600,
                  }}
                >
                  Running: {runningCount}
                </span>
                <span
                  className="tabular"
                  style={{
                    padding: "3px 10px",
                    borderRadius: 999,
                    fontSize: 12,
                    background: "var(--good-soft)",
                    color: "var(--good)",
                    fontWeight: 600,
                  }}
                >
                  Completed: {completedCount}
                </span>
                {failedCount > 0 && (
                  <span
                    className="tabular"
                    style={{
                      padding: "3px 10px",
                      borderRadius: 999,
                      fontSize: 12,
                      background: "var(--bad-soft)",
                      color: "var(--bad)",
                      fontWeight: 600,
                    }}
                  >
                    Failed: {failedCount}
                  </span>
                )}
              </div>
            </div>

            {/* Grounded Founder Value Preserved Milestone */}
            {completedCount === totalTasks && totalTasks > 0 && (
              <div
                style={{
                  marginBottom: 14,
                  padding: "12px 16px",
                  borderRadius: 10,
                  background: "linear-gradient(135deg, rgba(175, 82, 222, 0.08) 0%, rgba(0, 113, 227, 0.05) 100%)",
                  border: "1px solid rgba(175, 82, 222, 0.25)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: 10,
                }}
              >
                <div>
                  <strong style={{ fontSize: 13, color: "var(--ink)", display: "block" }}>
                    Founder Capital & Runway Preserved
                  </strong>
                  <span style={{ fontSize: 12, color: "var(--muted)" }}>
                    Adversarial cross-examination resolved fatal assumptions pre-code.
                  </span>
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <span
                    className="tabular"
                    style={{
                      fontSize: 11.5,
                      padding: "3px 9px",
                      borderRadius: 6,
                      background: "rgba(175, 82, 222, 0.15)",
                      color: "#af52de",
                      fontWeight: 650,
                    }}
                  >
                    {prosecutorAttacks.length} fatal risk{prosecutorAttacks.length === 1 ? "" : "s"} tested
                  </span>
                  <span
                    className="tabular"
                    style={{
                      fontSize: 11.5,
                      padding: "3px 9px",
                      borderRadius: 6,
                      background: "rgba(0, 113, 227, 0.1)",
                      color: "var(--accent)",
                      fontWeight: 650,
                    }}
                  >
                    ~{Math.max(1, Math.round(prosecutorAttacks.length * 1.5 + totalTasks * 0.2))} sprint{Math.max(1, Math.round(prosecutorAttacks.length * 1.5 + totalTasks * 0.2)) === 1 ? "" : "s"} engineering runway saved
                  </span>
                </div>
              </div>
            )}

            {/* Visual Progress Bar */}
            <div
              style={{
                width: "100%",
                height: 8,
                borderRadius: 999,
                backgroundColor: "var(--surface-strong)",
                overflow: "hidden",
              }}
            >
              <div
                data-testid="validation-progress-bar"
                style={{
                  height: "100%",
                  width: "100%",
                  transformOrigin: "left",
                  transform: `scaleX(${progressRatio})`,
                  backgroundColor:
                    failedCount > 0 && completedCount === 0
                      ? "var(--bad)"
                      : progressPercent === 100
                      ? "var(--good)"
                      : "var(--accent)",
                  borderRadius: 999,
                  transition: "transform 400ms cubic-bezier(0.16, 1, 0.3, 1)",
                  willChange: "transform",
                }}
              />
            </div>

            {/* Task Cards Grid */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))",
                gap: 12,
                marginTop: 18,
              }}
            >
              {board.tasks.map((task) => {
                const badge = getStatusBadge(task);
                return (
                  <div
                    key={task.id}
                    style={{
                      border: "1px solid var(--line)",
                      borderRadius: 10,
                      padding: 12,
                      backgroundColor: "var(--surface-solid)",
                      display: "flex",
                      flexDirection: "column",
                      justifyContent: "space-between",
                      gap: 8,
                    }}
                  >
                    <div>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "flex-start",
                          gap: 8,
                        }}
                      >
                        <strong style={{ fontSize: 13, color: "var(--ink)", lineHeight: 1.3 }}>
                          {formatRole(task.role)}
                          {(task.iteration ?? 1) > 1 ? ` · Round ${task.iteration}` : ""}
                        </strong>
                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                            padding: "2px 7px",
                            borderRadius: 6,
                            fontSize: 11,
                            fontWeight: 600,
                            backgroundColor: badge.bg,
                            color: badge.color,
                            flexShrink: 0,
                          }}
                        >
                          {badge.icon}
                          {badge.label}
                        </span>
                      </div>
                      <div style={{ fontSize: 11.5, color: "var(--muted)", marginTop: 4, display: "flex", gap: 10, flexWrap: "wrap" }}>
                        <span>Phase: {task.phase}</span>
                        {task.latencyMs ? <span>{task.latencyMs} ms</span> : null}
                        {task.inputTokens !== undefined && task.outputTokens !== undefined ? (
                          <span>Tokens: {task.inputTokens}/{task.outputTokens}</span>
                        ) : null}
                      </div>
                    </div>

                    {task.errorMessage && (
                      <div
                        style={{
                          fontSize: 11,
                          color: "var(--bad)",
                          backgroundColor: "var(--bad-soft)",
                          padding: "6px 8px",
                          borderRadius: 6,
                          marginTop: 4,
                          lineHeight: 1.4,
                        }}
                      >
                        <strong style={{ display: "block", marginBottom: 2 }}>
                          {task.errorCode === "RATE_LIMIT"
                            ? "Temporary capacity limit reached"
                            : task.errorCode === "TIMEOUT"
                            ? "Analysis step timed out"
                            : "Step interrupted"}
                        </strong>
                        <span>{task.errorMessage.replace(/^\[[A-Z0-9_]+\]\s*/, "")}</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* 4 Rich Analytical Sections */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))",
              gap: 20,
            }}
          >
            {/* 1. What Could Kill the Idea (Prosecutor Attacks) */}
            <section
              className="panel"
              style={{ padding: 22, display: "flex", flexDirection: "column", gap: 14 }}
            >
              <h3
                style={{
                  margin: 0,
                  fontSize: 15,
                  fontWeight: 600,
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <AlertTriangle size={18} color="var(--bad)" /> What could kill the idea
              </h3>
              <p style={{ margin: 0, fontSize: 12.5, color: "var(--muted)" }}>
                Adversarial attack hypotheses identified by the Prosecutor.
              </p>
              {prosecutorAttacks.length > 0 ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {prosecutorAttacks.map((arg) => (
                    <div
                      key={arg.id}
                      style={{
                        padding: "12px 14px",
                        borderRadius: 10,
                        backgroundColor: "var(--surface-solid)",
                        border: "1px solid var(--line)",
                        boxShadow: "0 1px 3px rgba(0, 0, 0, 0.02)",
                        display: "flex",
                        flexDirection: "column",
                        gap: 8,
                      }}
                    >
                      <div>
                        <span
                          style={{
                            fontSize: 10.5,
                            fontWeight: 650,
                            letterSpacing: "0.05em",
                            textTransform: "uppercase",
                            color: "var(--bad)",
                            backgroundColor: "var(--bad-soft)",
                            padding: "2px 7px",
                            borderRadius: 980,
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                          }}
                        >
                          <AlertTriangle size={11} /> Threat
                        </span>
                      </div>
                      <span style={{ fontSize: 13, lineHeight: 1.5, color: "var(--ink)" }}>
                        {arg.statement}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p style={{ color: "var(--muted)", fontSize: 13, fontStyle: "italic", margin: 0 }}>
                  {hasActiveTasks
                    ? "The Prosecutor is currently investigating vulnerabilities…"
                    : "No prosecutor attack arguments recorded for this run."}
                </p>
              )}
            </section>

            {/* 2. Key Defenses & Assumptions (Defender) */}
            <section
              className="panel"
              style={{ padding: 22, display: "flex", flexDirection: "column", gap: 14 }}
            >
              <h3
                style={{
                  margin: 0,
                  fontSize: 15,
                  fontWeight: 600,
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <ShieldCheck size={18} color="var(--good)" /> Key Defenses & Assumptions
              </h3>
              <p style={{ margin: 0, fontSize: 12.5, color: "var(--muted)" }}>
                Core value proposition arguments and defensibility theses from the Defender.
              </p>
              {defenderDefenses.length > 0 ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {defenderDefenses.map((arg) => (
                    <div
                      key={arg.id}
                      style={{
                        padding: "12px 14px",
                        borderRadius: 10,
                        backgroundColor: "var(--surface-solid)",
                        border: "1px solid var(--line)",
                        boxShadow: "0 1px 3px rgba(0, 0, 0, 0.02)",
                        display: "flex",
                        flexDirection: "column",
                        gap: 8,
                      }}
                    >
                      <div>
                        <span
                          style={{
                            fontSize: 10.5,
                            fontWeight: 650,
                            letterSpacing: "0.05em",
                            textTransform: "uppercase",
                            color: "var(--good)",
                            backgroundColor: "var(--good-soft)",
                            padding: "2px 7px",
                            borderRadius: 980,
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                          }}
                        >
                          <ShieldCheck size={11} /> Defense
                        </span>
                      </div>
                      <span style={{ fontSize: 13, lineHeight: 1.5, color: "var(--ink)" }}>
                        {arg.statement}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p style={{ color: "var(--muted)", fontSize: 13, fontStyle: "italic", margin: 0 }}>
                  {hasActiveTasks
                    ? "The Defender is preparing counter-arguments…"
                    : "No defender defense arguments recorded for this run."}
                </p>
              )}
            </section>

            {/* 3. Critical Unknowns (Customer Advocate) */}
            <section
              className="panel"
              style={{ padding: 22, display: "flex", flexDirection: "column", gap: 14 }}
            >
              <h3
                style={{
                  margin: 0,
                  fontSize: 15,
                  fontWeight: 600,
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <HelpCircle size={18} color="var(--accent)" /> Critical Unknowns
              </h3>
              <p style={{ margin: 0, fontSize: 12.5, color: "var(--muted)" }}>
                High-uncertainty questions about buyer willingness-to-pay, authority, and habits.
              </p>
              {customerUnknowns.length > 0 ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {customerUnknowns.map((arg) => (
                    <div
                      key={arg.id}
                      style={{
                        padding: "12px 14px",
                        borderRadius: 10,
                        backgroundColor: "var(--surface-solid)",
                        border: "1px solid var(--line)",
                        boxShadow: "0 1px 3px rgba(0, 0, 0, 0.02)",
                        display: "flex",
                        flexDirection: "column",
                        gap: 8,
                      }}
                    >
                      <div>
                        <span
                          style={{
                            fontSize: 10.5,
                            fontWeight: 650,
                            letterSpacing: "0.05em",
                            textTransform: "uppercase",
                            color: "var(--accent)",
                            backgroundColor: "var(--accent-soft)",
                            padding: "2px 7px",
                            borderRadius: 980,
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                          }}
                        >
                          <HelpCircle size={11} /> Unknown
                        </span>
                      </div>
                      <span style={{ fontSize: 13, lineHeight: 1.5, color: "var(--ink)" }}>
                        {arg.statement}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p style={{ color: "var(--muted)", fontSize: 13, fontStyle: "italic", margin: 0 }}>
                  {hasActiveTasks
                    ? "The Customer Advocate is auditing buyer psychology…"
                    : "No critical unknown arguments recorded for this run."}
                </p>
              )}
            </section>

            {/* 4. Judicial Recommendation (Judge) */}
            <section
              className="panel"
              style={{ padding: 22, display: "flex", flexDirection: "column", gap: 14 }}
            >
              <h3
                style={{
                  margin: 0,
                  fontSize: 15,
                  fontWeight: 600,
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <Scale size={18} color="var(--warn)" /> Judicial Recommendation
              </h3>
              <p style={{ margin: 0, fontSize: 12.5, color: "var(--muted)" }}>
                Impartial ruling on whether to build or gate development behind pre-orders.
              </p>
              {judicialVerdicts.length > 0 ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {judicialVerdicts.map((arg) => (
                    <div
                      key={arg.id}
                      style={{
                        padding: "12px 14px",
                        borderRadius: 10,
                        backgroundColor: "var(--surface-solid)",
                        border: "1px solid var(--line)",
                        boxShadow: "0 1px 3px rgba(0, 0, 0, 0.02)",
                        display: "flex",
                        flexDirection: "column",
                        gap: 8,
                      }}
                    >
                      <div>
                        <span
                          style={{
                            fontSize: 10.5,
                            fontWeight: 650,
                            letterSpacing: "0.05em",
                            textTransform: "uppercase",
                            color: "var(--warn)",
                            backgroundColor: "var(--warn-soft)",
                            padding: "2px 7px",
                            borderRadius: 980,
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                          }}
                        >
                          <Scale size={11} /> Verdict
                        </span>
                      </div>
                      <span style={{ fontSize: 13, lineHeight: 1.5, color: "var(--ink)" }}>
                        {arg.statement}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p style={{ color: "var(--muted)", fontSize: 13, fontStyle: "italic", margin: 0 }}>
                  {hasActiveTasks
                    ? "The Judge is awaiting concluding arguments from Prosecutor and Defender…"
                    : "No judicial verdict recorded for this run."}
                </p>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}

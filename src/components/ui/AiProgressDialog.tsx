import { CheckCircle2, Loader2, Sparkles, X } from "lucide-react";
import { createPortal } from "react-dom";
import { useScrollLock } from "../../hooks/useScrollLock";

export interface AiProgressStage {
  id: string;
  label: string;
}

export interface AiCompletionSummary {
  title: string;
  summaryText: string;
  metrics?: Array<{ label: string; value: string; delta?: string }>;
}

interface AiProgressDialogProps {
  isOpen: boolean;
  title: string;
  subtitle?: string;
  stages: AiProgressStage[];
  currentStageIndex: number;
  detailMessage?: string;
  isComplete: boolean;
  completionSummary?: AiCompletionSummary;
  completeActionLabel?: string;
  onCompleteAction?: () => void;
  onClose?: () => void;
}

export function AiProgressDialog({
  isOpen,
  title,
  subtitle,
  stages,
  currentStageIndex,
  detailMessage,
  isComplete,
  completionSummary,
  completeActionLabel = "Review findings",
  onCompleteAction,
  onClose,
}: AiProgressDialogProps) {
  useScrollLock(isOpen);

  if (!isOpen || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="modal-backdrop is-entering"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-progress-title"
      style={{ zIndex: "var(--z-modal, 1001)" }}
    >
      <div
        className="modal-dialog is-entering"
        style={{
          maxWidth: "480px",
          width: "100%",
          padding: "24px",
          borderRadius: "16px",
          background: "var(--surface-solid, #ffffff)",
          boxShadow: "0 24px 64px rgba(0, 0, 0, 0.16)",
          border: "1px solid var(--line)",
        }}
      >
        <header
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            marginBottom: "18px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <div
              style={{
                width: "36px",
                height: "36px",
                borderRadius: "10px",
                background: isComplete
                  ? "var(--good-soft, rgba(52, 199, 89, 0.14))"
                  : "var(--accent-soft, rgba(0, 113, 227, 0.12))",
                color: isComplete ? "var(--good, #34c759)" : "var(--accent, #0071e3)",
                display: "grid",
                placeItems: "center",
              }}
            >
              {isComplete ? <CheckCircle2 size={20} /> : <Sparkles size={18} />}
            </div>
            <div>
              <h2
                id="ai-progress-title"
                style={{
                  fontSize: "17px",
                  fontWeight: 700,
                  margin: 0,
                  color: "var(--ink)",
                }}
              >
                {isComplete ? (completionSummary?.title ?? "Analysis complete") : title}
              </h2>
              <span style={{ fontSize: "12.5px", color: "var(--muted)" }}>
                {isComplete
                  ? (completionSummary?.summaryText ?? "Synthesis finished successfully.")
                  : (subtitle ?? "Executing structured validation pass...")}
              </span>
            </div>
          </div>
          {onClose && isComplete && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close dialog"
              style={{
                background: "none",
                border: "none",
                color: "var(--muted)",
                cursor: "pointer",
                padding: "4px",
              }}
            >
              <X size={16} />
            </button>
          )}
        </header>

        {!isComplete && (
          <div style={{ display: "flex", flexDirection: "column", gap: "10px", margin: "16px 0" }}>
            {stages.map((stage, index) => {
              const isPast = index < currentStageIndex;
              const isCurrent = index === currentStageIndex;
              return (
                <div
                  key={stage.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "10px",
                    fontSize: "13px",
                    color: isPast
                      ? "var(--ink)"
                      : isCurrent
                      ? "var(--accent)"
                      : "var(--faint, #8e8e93)",
                    fontWeight: isCurrent ? 600 : isPast ? 500 : 400,
                    padding: "4px 0",
                  }}
                >
                  <div
                    style={{
                      width: "18px",
                      height: "18px",
                      borderRadius: "50%",
                      display: "grid",
                      placeItems: "center",
                      fontSize: "11px",
                      flexShrink: 0,
                      background: isPast
                        ? "var(--good, #34c759)"
                        : isCurrent
                        ? "var(--accent-soft)"
                        : "var(--surface-subtle)",
                      color: isPast ? "#ffffff" : isCurrent ? "var(--accent)" : "var(--muted)",
                    }}
                  >
                    {isPast ? (
                      <CheckCircle2 size={13} />
                    ) : isCurrent ? (
                      <Loader2 size={12} className="spin" />
                    ) : (
                      <span>{index + 1}</span>
                    )}
                  </div>
                  <span>{stage.label}</span>
                </div>
              );
            })}

            {detailMessage && (
              <div
                style={{
                  marginTop: "8px",
                  padding: "8px 12px",
                  borderRadius: "8px",
                  background: "var(--surface-subtle)",
                  fontSize: "12px",
                  color: "var(--muted)",
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                }}
              >
                <span className="live-pulse-dot" />
                <span>{detailMessage}</span>
              </div>
            )}
          </div>
        )}

        {isComplete && completionSummary && (
          <div style={{ margin: "16px 0" }}>
            {completionSummary.metrics && completionSummary.metrics.length > 0 && (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: `repeat(${Math.min(completionSummary.metrics.length, 3)}, 1fr)`,
                  gap: "8px",
                  marginBottom: "16px",
                }}
              >
                {completionSummary.metrics.map((m) => (
                  <div
                    key={m.label}
                    style={{
                      padding: "10px",
                      background: "var(--surface-subtle)",
                      borderRadius: "8px",
                      border: "1px solid var(--line)",
                      textAlign: "center",
                    }}
                  >
                    <span
                      style={{
                        fontSize: "11px",
                        color: "var(--muted)",
                        textTransform: "uppercase",
                        display: "block",
                      }}
                    >
                      {m.label}
                    </span>
                    <strong style={{ fontSize: "15px", color: "var(--ink)", fontWeight: 700 }}>
                      {m.value}
                    </strong>
                    {m.delta && (
                      <span
                        style={{
                          fontSize: "11px",
                          color: "var(--good, #34c759)",
                          display: "block",
                          fontWeight: 600,
                        }}
                      >
                        {m.delta}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "20px" }}>
              {onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  style={{
                    padding: "8px 16px",
                    borderRadius: "8px",
                    border: "1px solid var(--line)",
                    background: "var(--surface)",
                    fontSize: "13px",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  Dismiss
                </button>
              )}
              {onCompleteAction && (
                <button
                  type="button"
                  className="primary-action"
                  onClick={onCompleteAction}
                  style={{ padding: "8px 18px", fontSize: "13px" }}
                >
                  {completeActionLabel}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}

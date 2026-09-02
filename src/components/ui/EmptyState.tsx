import { ClipboardCheck, Sparkles } from "lucide-react";
import type { ReactNode } from "react";

interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
  compact?: boolean;
}

export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
  secondaryActionLabel,
  onSecondaryAction,
  compact = false,
}: EmptyStateProps) {
  return (
    <section
      className="empty-state"
      style={{
        padding: compact ? "28px 20px" : "48px 24px",
        textAlign: "center",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        maxWidth: compact ? "460px" : "560px",
        margin: "0 auto",
        borderRadius: "16px",
        background: "var(--surface)",
        border: "1px dashed var(--line)",
      }}
    >
      <div
        style={{
          width: compact ? "36px" : "48px",
          height: compact ? "36px" : "48px",
          borderRadius: "12px",
          background: "var(--accent-soft, rgba(0, 113, 227, 0.1))",
          color: "var(--accent, #0071e3)",
          display: "grid",
          placeItems: "center",
          marginBottom: "14px",
        }}
      >
        {icon ?? <ClipboardCheck size={compact ? 18 : 24} />}
      </div>

      <h3
        style={{
          fontSize: compact ? "15px" : "18px",
          fontWeight: 700,
          margin: "0 0 6px 0",
          color: "var(--ink)",
        }}
      >
        {title}
      </h3>

      <p
        style={{
          fontSize: compact ? "12.5px" : "13.5px",
          color: "var(--muted)",
          margin: "0 0 20px 0",
          lineHeight: 1.5,
          maxWidth: "420px",
        }}
      >
        {description}
      </p>

      {(onAction || onSecondaryAction) && (
        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", justifyContent: "center" }}>
          {onSecondaryAction && secondaryActionLabel && (
            <button
              type="button"
              onClick={onSecondaryAction}
              style={{
                padding: "8px 16px",
                borderRadius: "980px",
                border: "1px solid var(--line)",
                background: "var(--surface)",
                fontSize: "13px",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              {secondaryActionLabel}
            </button>
          )}

          {onAction && actionLabel && (
            <button
              type="button"
              className="primary-action"
              onClick={onAction}
              style={{
                padding: "8px 20px",
                fontSize: "13px",
                gap: "6px",
              }}
            >
              <Sparkles size={14} /> {actionLabel}
            </button>
          )}
        </div>
      )}
    </section>
  );
}

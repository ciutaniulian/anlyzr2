import { AlertCircle, RefreshCw } from "lucide-react";
import type { ReactNode } from "react";

interface ErrorStateProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
  retryLabel?: string;
  onSecondaryAction?: () => void;
  secondaryActionLabel?: string;
  icon?: ReactNode;
}

export function ErrorState({
  title = "Something interrupted this view",
  message = "We couldn't load the requested project data. Your project changes are safely preserved in your workspace session.",
  onRetry,
  retryLabel = "Try again",
  onSecondaryAction,
  secondaryActionLabel = "Back to projects",
  icon,
}: ErrorStateProps) {
  return (
    <section
      role="alert"
      style={{
        padding: "36px 24px",
        textAlign: "center",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        maxWidth: "500px",
        margin: "24px auto",
        borderRadius: "16px",
        background: "var(--bad-soft, rgba(255, 59, 48, 0.08))",
        border: "1px solid rgba(255, 59, 48, 0.25)",
      }}
    >
      <div
        style={{
          width: "44px",
          height: "44px",
          borderRadius: "12px",
          background: "var(--surface-solid, #ffffff)",
          color: "var(--bad, #ff3b30)",
          display: "grid",
          placeItems: "center",
          marginBottom: "14px",
          boxShadow: "0 2px 8px rgba(255, 59, 48, 0.15)",
        }}
      >
        {icon ?? <AlertCircle size={22} />}
      </div>

      <h3
        style={{
          fontSize: "17px",
          fontWeight: 700,
          margin: "0 0 6px 0",
          color: "var(--ink)",
        }}
      >
        {title}
      </h3>

      <p
        style={{
          fontSize: "13px",
          color: "var(--muted)",
          margin: "0 0 20px 0",
          lineHeight: 1.5,
          maxWidth: "400px",
        }}
      >
        {message}
      </p>

      <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", justifyContent: "center" }}>
        {onSecondaryAction && (
          <button
            type="button"
            onClick={onSecondaryAction}
            style={{
              padding: "8px 16px",
              borderRadius: "980px",
              border: "1px solid var(--line)",
              background: "var(--surface-solid, #ffffff)",
              fontSize: "13px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            {secondaryActionLabel}
          </button>
        )}

        {onRetry && (
          <button
            type="button"
            className="primary-action"
            onClick={onRetry}
            style={{
              padding: "8px 18px",
              fontSize: "13px",
              gap: "6px",
            }}
          >
            <RefreshCw size={13} /> {retryLabel}
          </button>
        )}
      </div>
    </section>
  );
}

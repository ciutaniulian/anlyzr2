import React, { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle, RefreshCw, ArrowLeft } from "lucide-react";
import { reportClientError } from "../../services/clientErrorReporter";

interface Props {
  children: ReactNode;
  fallbackTitle?: string;
  onReset?: () => void;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public override state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public override componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("[ErrorBoundary caught an error]:", error, errorInfo);
    reportClientError({
      message: error.message || "React render error",
      stack: error.stack,
      componentStack: errorInfo.componentStack ?? undefined,
    });
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: null });
    this.props.onReset?.();
  };

  public override render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          style={{
            maxWidth: 640,
            margin: "40px auto",
            padding: "28px",
            background: "var(--surface, #ffffff)",
            borderRadius: "var(--radius-lg, 16px)",
            border: "1px solid var(--line, #e5e5ea)",
            boxShadow: "0 4px 20px rgba(0, 0, 0, 0.08)",
            color: "var(--ink, #1d1d1f)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 16 }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: "50%",
                background: "rgba(225, 29, 72, 0.1)",
                display: "grid",
                placeItems: "center",
                color: "#e11d48",
                flexShrink: 0,
              }}
            >
              <AlertTriangle size={22} />
            </div>
            <div>
              <h2 style={{ fontSize: "18px", fontWeight: 700, margin: 0 }}>
                {this.props.fallbackTitle ?? "An unexpected error occurred in this view"}
              </h2>
              <p style={{ margin: "2px 0 0", fontSize: "13px", color: "var(--muted, #86868b)" }}>
                The workspace encountered an issue while rendering this section.
              </p>
            </div>
          </div>

          {this.state.error && (
            <pre
              style={{
                padding: "12px",
                background: "var(--surface-subtle, #f5f5f7)",
                borderRadius: "8px",
                fontSize: "12px",
                fontFamily: "monospace",
                color: "var(--ink, #1d1d1f)",
                overflowX: "auto",
                margin: "0 0 20px 0",
                whiteSpace: "pre-wrap",
                wordBreak: "break-word",
              }}
            >
              {this.state.error.message}
            </pre>
          )}

          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
            <button
              type="button"
              className="primary-action"
              onClick={this.handleReset}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: "8px 16px",
                fontSize: "13px",
              }}
            >
              <RefreshCw size={14} />
              Retry view
            </button>
            <button
              type="button"
              className="ghost-action"
              onClick={() => {
                this.setState({ hasError: false, error: null });
                window.location.href = "/projects";
              }}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: "8px 16px",
                fontSize: "13px",
              }}
            >
              <ArrowLeft size={14} />
              Back to projects
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

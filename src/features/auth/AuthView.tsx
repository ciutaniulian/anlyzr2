import { ArrowLeft, ArrowRight, Loader2, Sparkles } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useDeploymentCapabilities } from "../../hooks/useDeploymentCapabilities";

interface AuthViewProps {
  mode: "login" | "register" | "forgot_password";
  isWorking?: boolean;
  onLogin: (email: string, password: string) => Promise<unknown>;
  onRegister: (name: string, email: string, password: string) => Promise<unknown>;
  onForgotPassword?: (email: string) => Promise<{ message: string }>;
  onResetPassword?: (token: string, password: string) => Promise<{ message: string }>;
  onNavigate: (path: string) => void;
  onNotice?: (message: string) => void;
  returnTo?: string;
}

function deriveNameFromEmail(emailAddress: string): string {
  const localPart = emailAddress.trim().split("@")[0] ?? "";
  const formatted = localPart
    .split(/[._+-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(" ");
  return formatted || "Founder";
}

export function AuthView({ mode, isWorking = false, onLogin, onRegister, onForgotPassword, onResetPassword, onNavigate, onNotice, returnTo }: AuthViewProps) {
  const { registrationEnabled, emailFlowsEnabled } = useDeploymentCapabilities();
  const unavailable = (mode === "register" && !registrationEnabled) || (mode === "forgot_password" && !emailFlowsEnabled);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const resetToken = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("token") : null;
  const resetting = mode === "forgot_password" && Boolean(resetToken);

  const savedDraft = typeof window !== "undefined" ? (() => {
    try {
      const raw = localStorage.getItem("anlyzr_pending_draft") || sessionStorage.getItem("anlyzr_pending_draft");
      return raw ? (JSON.parse(raw) as { idea?: string; targetCustomer?: string }) : null;
    } catch {
      return null;
    }
  })() : null;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (unavailable) return;
    setError(null);
    setSubmitting(true);
    try {
      if (mode === "register") {
        const resolvedName = name.trim() || deriveNameFromEmail(email);
        await onRegister(resolvedName, email.trim(), password);
      } else if (mode === "login") {
        await onLogin(email.trim(), password);
      } else if (resetToken && onResetPassword) {
        const response = await onResetPassword(resetToken, password);
        onNotice?.(response.message);
        onNavigate(returnTo ? `/login?returnTo=${encodeURIComponent(returnTo)}` : "/login");
      } else if (onForgotPassword) {
        const response = await onForgotPassword(email.trim());
        onNotice?.(response.message);
      } else {
        throw new Error("Password recovery is unavailable.");
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not complete the request.");
    } finally {
      setSubmitting(false);
    }
  }

  const title = mode === "register" ? "Create your founder workspace" : mode === "login" ? "Sign in to Anlyzr" : resetting ? "Set a new password" : "Reset your password";
  const action = mode === "register" ? "Create account" : mode === "login" ? "Sign in" : resetting ? "Set new password" : "Send reset link";
  const authPath = (path: string) => returnTo ? `${path}?returnTo=${encodeURIComponent(returnTo)}` : path;

  return (
    <div className="auth-page">
      <div className="auth-panel">
        <div style={{ marginBottom: 16 }}>
          <button
            type="button"
            onClick={() => onNavigate("/")}
            style={{
              background: "none",
              border: 0,
              color: "var(--muted)",
              fontSize: 13,
              cursor: "pointer",
              padding: 0,
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <ArrowLeft size={14} /> Back to Anlyzr
          </button>
        </div>

        {mode === "register" && savedDraft?.idea && (
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              padding: "4px 10px",
              borderRadius: "var(--radius)",
              background: "var(--accent-soft)",
              color: "var(--accent)",
              fontSize: 12,
              fontWeight: 550,
              marginBottom: 16,
              maxWidth: "100%",
            }}
          >
            <Sparkles size={13} />
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              Preserving draft: {savedDraft.idea}
            </span>
          </div>
        )}

        <h1
          style={{
            fontSize: 26,
            fontWeight: 700,
            letterSpacing: "-0.025em",
            color: "var(--ink)",
            margin: "0 0 8px",
          }}
        >
          {title}
        </h1>
        <p style={{ color: "var(--muted)", lineHeight: 1.5, margin: "0 0 24px", fontSize: 14.5 }}>
          {mode === "register"
            ? "Start validating your B2B SaaS idea. Your evidence and decisions stay in your workspace."
            : mode === "login"
              ? "Continue your evidence-backed validation work."
              : resetting
                ? "Use at least eight characters for your new password."
                : "We’ll email a reset link if this address has an account."}
        </p>
        {unavailable && <p role="status">This action is unavailable. Contact the operator for test access.</p>}
        <form onSubmit={submit} className="form-grid">
          {mode === "register" && (
            <label>
              <span>Full name <small style={{ fontWeight: 400, color: "var(--muted)" }}>(optional — auto-detected from email)</small></span>
              <input
                aria-label="Full name"
                autoComplete="name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder={email.includes("@") ? deriveNameFromEmail(email) : "Alex Founder"}
              />
            </label>
          )}
          {!resetting && (
            <label>
              <span>Email address</span>
              <input
                required
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </label>
          )}
          {(mode !== "forgot_password" || resetting) && (
            <label>
              <span>Password</span>
              <input
                required
                type="password"
                minLength={8}
                maxLength={128}
                autoComplete={mode === "register" || resetting ? "new-password" : "current-password"}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </label>
          )}
          {error && <p role="alert" style={{ color: "var(--bad)", margin: 0 }}>{error}</p>}
          <button
            type="submit"
            className="primary-action auth-submit"
            disabled={isWorking || submitting || unavailable}
          >
            {isWorking || submitting ? <Loader2 className="spin" size={16} /> : <ArrowRight size={16} />} {action}
          </button>
        </form>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, marginTop: 20 }}>
          {mode !== "login" && (
            <button
              type="button"
              onClick={() => onNavigate(authPath("/login"))}
              style={{ background: "none", border: 0, color: "var(--accent)", cursor: "pointer", fontSize: 13.5 }}
            >
              Sign in
            </button>
          )}
          {registrationEnabled && mode !== "register" && (
            <button
              type="button"
              onClick={() => onNavigate(authPath("/register"))}
              style={{ background: "none", border: 0, color: "var(--accent)", cursor: "pointer", fontSize: 13.5 }}
            >
              Create account
            </button>
          )}
          {emailFlowsEnabled && mode === "login" && (
            <button
              type="button"
              onClick={() => onNavigate(authPath("/forgot-password"))}
              style={{ background: "none", border: 0, color: "var(--accent)", cursor: "pointer", fontSize: 13.5 }}
            >
              Forgot password?
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

import { ArrowRight, CheckCircle2, KeyRound, Loader2, Mail, ShieldCheck, Sparkles, User } from "lucide-react";
import React, { useState } from "react";
import { isDemoMode } from "../../services/serviceFactory";

interface AuthViewProps {
  mode: "login" | "register" | "forgot_password";
  isWorking?: boolean;
  onLogin: (email: string, password: string) => Promise<unknown>;
  onRegister: (name: string, email: string, password: string) => Promise<unknown>;
  onNavigate: (path: string) => void;
  onNotice?: (msg: string) => void;
  returnTo?: string;
}

export function AuthView({
  mode,
  isWorking = false,
  onLogin,
  onRegister,
  onNavigate,
  onNotice,
  returnTo,
}: AuthViewProps) {
  const [name, setName] = useState("Alex Vance");
  const [email, setEmail] = useState("alex@analyzr.dev");
  const [password, setPassword] = useState("demo-password-123");
  const [error, setError] = useState<string | null>(null);
  const [resetSent, setResetSent] = useState(false);

  const targetDestination = returnTo || "/";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    try {
      if (mode === "login") {
        await onLogin(email, password);
        onNotice?.("Signed in successfully.");
        onNavigate(targetDestination);
      } else if (mode === "register") {
        await onRegister(name, email, password);
        onNotice?.("Account created. Welcome to Analyzr!");
        onNavigate(returnTo || "/onboarding");
      } else if (mode === "forgot_password" && isDemoMode) {
        setResetSent(true);
        onNotice?.("Mock password reset instructions sent.");
      } else {
        setError("Password reset is not available yet. Contact your workspace administrator.");
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Authentication failed.");
    }
  }

  async function handleDemoLogin() {
    setError(null);
    try {
      await onLogin("alex@analyzr.dev", "demo-password-123");
      onNotice?.("Signed in with Demo Founder profile.");
      onNavigate(targetDestination);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Demo sign in failed.");
    }
  }

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "24px",
        background: "var(--bg, #f5f5f7)",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "880px",
          background: "var(--surface, #ffffff)",
          border: "1px solid var(--line, rgba(0,0,0,0.08))",
          borderRadius: "20px",
          boxShadow: "0 16px 48px rgba(0,0,0,0.06)",
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))",
          overflow: "hidden",
        }}
      >
        {/* LEFT COLUMN: Product Context & Value Proposition */}
        <div
          style={{
            background: "var(--accent-soft, rgba(0, 113, 227, 0.04))",
            borderRight: "1px solid var(--line, rgba(0,0,0,0.06))",
            padding: "40px 32px",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
          }}
        >
          <div>
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                padding: "4px 12px",
                borderRadius: "980px",
                background: "var(--accent-soft, rgba(0, 113, 227, 0.1))",
                color: "var(--accent, #0071e3)",
                fontSize: "12px",
                fontWeight: 700,
                marginBottom: "20px",
              }}
            >
              <ShieldCheck size={14} /> Analyzr Workspace
            </div>

            <h2 style={{ fontSize: "24px", fontWeight: 800, margin: "0 0 10px 0", color: "var(--ink, #1d1d1f)", letterSpacing: "-0.4px" }}>
              {mode === "register" ? "Start validating your idea" : "Welcome back to Analyzr"}
            </h2>

            <p style={{ fontSize: "14px", color: "var(--muted, #6e6e73)", margin: "0 0 24px 0", lineHeight: 1.5 }}>
              Create a workspace to save hypotheses, evidence, and experiment outcomes in a structured decision trail.
            </p>

            <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
              {[
                "Hypothesis ledger & risk evaluation",
                "Verified B2B outreach & interview notes",
                "Build, Pivot, or Stop verdicts",
              ].map((item, idx) => (
                <div key={idx} style={{ display: "flex", alignItems: "center", gap: "10px", fontSize: "13px", fontWeight: 600, color: "var(--ink)" }}>
                  <CheckCircle2 size={16} color="var(--accent)" /> {item}
                </div>
              ))}
            </div>
          </div>

          <div style={{ marginTop: "32px", fontSize: "12px", color: "var(--muted)" }}>
            Need help? Contact support or inspect public documentation.
          </div>
        </div>

        {/* RIGHT COLUMN: Form & Auth Action */}
        <div style={{ padding: "40px 32px", display: "flex", flexDirection: "column", justifyContent: "center" }}>
          {/* Header */}
          <div style={{ marginBottom: "24px" }}>
            <h1 style={{ fontSize: "20px", fontWeight: 800, margin: "0 0 6px 0", color: "var(--ink, #1d1d1f)" }}>
              {mode === "login"
                ? "Sign in to your account"
                : mode === "register"
                ? "Create your founder workspace"
                : "Reset your password"}
            </h1>
            <p style={{ fontSize: "13px", color: "var(--muted, #86868b)", margin: 0 }}>
              {mode === "login"
                ? "Enter your credentials to access your validation projects."
                : mode === "register"
                ? "Get started with structured business validation in 30 seconds."
                : "Enter your email address to receive password reset steps."}
            </p>
          </div>

          {resetSent ? (
            <div style={{ textAlign: "center", padding: "16px 0" }}>
              <div style={{ color: "var(--good, #34c759)", marginBottom: "8px" }}>
                <CheckCircle2 size={36} style={{ margin: "0 auto" }} />
              </div>
              <h2 style={{ fontSize: "16px", fontWeight: 700, margin: "0 0 6px 0" }}>Check your inbox</h2>
              <p style={{ fontSize: "13px", color: "var(--muted)", margin: "0 0 16px 0" }}>
                We've dispatched mock password reset instructions to <strong>{email}</strong>.
              </p>
              <button
                type="button"
                className="primary-action"
                style={{ width: "100%", justifyContent: "center" }}
                onClick={() => {
                  setResetSent(false);
                  onNavigate("/login");
                }}
              >
                Back to Sign In
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
              {mode === "register" && (
                <label style={{ display: "flex", flexDirection: "column", gap: "5px", fontSize: "12.5px", fontWeight: 600 }}>
                  <span>Full Name</span>
                  <div style={{ position: "relative" }}>
                    <User size={15} style={{ position: "absolute", left: "12px", top: "50%", transform: "translateY(-50%)", color: "var(--muted)" }} />
                    <input
                      required
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Alex Vance"
                      style={{
                        width: "100%",
                        padding: "10px 12px 10px 34px",
                        borderRadius: "10px",
                        border: "1px solid var(--line)",
                        fontSize: "13px",
                        background: "var(--surface)",
                        color: "var(--ink)",
                      }}
                    />
                  </div>
                </label>
              )}

              <label style={{ display: "flex", flexDirection: "column", gap: "5px", fontSize: "12.5px", fontWeight: 600 }}>
                <span>Email Address</span>
                <div style={{ position: "relative" }}>
                  <Mail size={15} style={{ position: "absolute", left: "12px", top: "50%", transform: "translateY(-50%)", color: "var(--muted)" }} />
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="founder@example.com"
                    style={{
                      width: "100%",
                      padding: "10px 12px 10px 34px",
                      borderRadius: "10px",
                      border: "1px solid var(--line)",
                      fontSize: "13px",
                      background: "var(--surface)",
                      color: "var(--ink)",
                    }}
                  />
                </div>
              </label>

              {mode !== "forgot_password" && (
                <label style={{ display: "flex", flexDirection: "column", gap: "5px", fontSize: "12.5px", fontWeight: 600 }}>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span>Password</span>
                    {mode === "login" && (
                      <button
                        type="button"
                        onClick={() => onNavigate("/forgot-password")}
                        style={{ background: "none", border: "none", padding: 0, fontSize: "11.5px", color: "var(--accent)", cursor: "pointer" }}
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div style={{ position: "relative" }}>
                    <KeyRound size={15} style={{ position: "absolute", left: "12px", top: "50%", transform: "translateY(-50%)", color: "var(--muted)" }} />
                    <input
                      required
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••••••"
                      style={{
                        width: "100%",
                        padding: "10px 12px 10px 34px",
                        borderRadius: "10px",
                        border: "1px solid var(--line)",
                        fontSize: "13px",
                        background: "var(--surface)",
                        color: "var(--ink)",
                      }}
                    />
                  </div>
                </label>
              )}

              {error && (
                <p style={{ margin: 0, color: "var(--bad, #ff3b30)", fontSize: "12px", fontWeight: 600 }}>
                  {error}
                </p>
              )}

              <button
                type="submit"
                className="primary-action"
                disabled={isWorking}
                style={{
                  width: "100%",
                  justifyContent: "center",
                  padding: "11px",
                  fontSize: "13.5px",
                  marginTop: "4px",
                }}
              >
                {isWorking ? (
                  <>
                    <Loader2 className="spin" size={16} /> Authenticating...
                  </>
                ) : mode === "login" ? (
                  <>
                    Sign in <ArrowRight size={15} />
                  </>
                ) : mode === "register" ? (
                  <>
                    Create account <ArrowRight size={15} />
                  </>
                ) : (
                  "Send reset instructions"
                )}
              </button>
            </form>
          )}

          {/* Demo Quick-Login Option */}
          {mode === "login" && isDemoMode && (
            <div style={{ marginTop: "16px", paddingTop: "16px", borderTop: "1px solid var(--line)" }}>
              <button
                type="button"
                onClick={() => void handleDemoLogin()}
                disabled={isWorking}
                style={{
                  width: "100%",
                  padding: "9px 12px",
                  borderRadius: "10px",
                  border: "1px solid var(--line, rgba(0,0,0,0.12))",
                  background: "var(--surface, #ffffff)",
                  color: "var(--muted, #6e6e73)",
                  fontSize: "12px",
                  fontWeight: 600,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "6px",
                  cursor: "pointer",
                }}
              >
                <Sparkles size={13} color="var(--accent)" /> Explore demo workspace (Alex Vance)
              </button>
            </div>
          )}

          {/* Mode Switcher Footer */}
          <div style={{ marginTop: "20px", textAlign: "center", fontSize: "12.5px", color: "var(--muted)" }}>
            {mode === "login" ? (
              <span>
                Don't have an account?{" "}
                <button
                  type="button"
                  onClick={() => onNavigate(`/register${returnTo ? `?returnTo=${encodeURIComponent(returnTo)}` : ""}`)}
                  style={{ background: "none", border: "none", padding: 0, color: "var(--accent)", fontWeight: 600, cursor: "pointer" }}
                >
                  Sign up
                </button>
              </span>
            ) : (
              <span>
                Already have an account?{" "}
                <button
                  type="button"
                  onClick={() => onNavigate(`/login${returnTo ? `?returnTo=${encodeURIComponent(returnTo)}` : ""}`)}
                  style={{ background: "none", border: "none", padding: 0, color: "var(--accent)", fontWeight: 600, cursor: "pointer" }}
                >
                  Sign in
                </button>
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

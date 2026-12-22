import { ArrowLeft, CheckCircle2, KeyRound, Loader2, ShieldAlert, ShieldCheck, Terminal, XCircle } from "lucide-react";
import { useEffect, useState } from "react";
import type { IAuthService, McpDeviceChallengeInfo } from "../../services/contracts";
import { httpAuthService } from "../../services/http/httpAuthService";
import { activeAuthService } from "../../services/serviceFactory";

interface McpDeviceAuthViewProps {
  initialCode?: string;
  userEmail?: string;
  authService?: IAuthService;
  onNavigate: (path: string) => void;
  onNotice?: (message: string) => void;
}

const DEFAULT_SCOPES = ["mcp:read", "mcp:write"];
const SCOPE_DESCRIPTIONS: Record<string, string> = {
  "mcp:read": "Inspect projects, hypotheses, validation board runs, experiment telemetry, and verdicts",
  "mcp:write": "Create ideas, run validation boards, launch smoke tests, and branch pivots",
};

export function McpDeviceAuthView({
  initialCode = "",
  userEmail,
  authService = activeAuthService,
  onNavigate,
  onNotice,
}: McpDeviceAuthViewProps) {
  const [userCode, setUserCode] = useState(initialCode);
  const [challenge, setChallenge] = useState<McpDeviceChallengeInfo | null>(null);
  const [isLoadingChallenge, setIsLoadingChallenge] = useState(false);
  const [submitting, setSubmitting] = useState<"approve" | "deny" | null>(null);
  const [outcome, setOutcome] = useState<"approved" | "denied" | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialCode) {
      setUserCode(initialCode);
    }
  }, [initialCode]);

  useEffect(() => {
    const clean = initialCode.trim();
    if (!clean) {
      setChallenge(null);
      return;
    }
    let mounted = true;
    const lookup = authService.getMcpDeviceChallenge
      ? authService.getMcpDeviceChallenge.bind(authService)
      : httpAuthService.getMcpDeviceChallenge.bind(httpAuthService);

    setIsLoadingChallenge(true);
    void lookup(clean)
      .then((info) => {
        if (!mounted) return;
        if (info) {
          setChallenge(info);
          if (info.status === "approved" || info.status === "redeemed") {
            setOutcome("approved");
          } else if (info.status === "denied") {
            setOutcome("denied");
          } else if (info.status === "expired") {
            setError("This device authorization code has expired. Start a new tool call from your IDE or terminal.");
          }
        }
      })
      .catch(() => {
        // Verification preview is optional; user can still submit approval with userCode
      })
      .finally(() => {
        if (mounted) setIsLoadingChallenge(false);
      });

    return () => {
      mounted = false;
    };
  }, [initialCode, authService]);

  const requestedScopes =
    challenge?.requestedScopes && challenge.requestedScopes.length > 0
      ? challenge.requestedScopes
      : DEFAULT_SCOPES;
  const clientName = challenge?.clientName || "Anlyzr MCP CLI / IDE Bridge";

  async function handleDecision(approved: boolean) {
    const cleanCode = userCode.trim();
    if (!cleanCode) {
      setError("Enter the verification code shown in your IDE or terminal.");
      return;
    }
    setError(null);
    setSubmitting(approved ? "approve" : "deny");
    try {
      const submitApproval = authService.approveMcpDeviceChallenge
        ? authService.approveMcpDeviceChallenge.bind(authService)
        : httpAuthService.approveMcpDeviceChallenge.bind(httpAuthService);

      const result = await submitApproval({
        userCode: cleanCode,
        approved,
        decision: approved ? "approve" : "deny",
      });

      const nextOutcome = result.status === "denied" || !approved ? "denied" : "approved";
      setOutcome(nextOutcome);
      onNotice?.(
        nextOutcome === "approved"
          ? "Approved — you can return to your IDE / terminal"
          : "Denied — device authorization request rejected"
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not process device authorization.");
    } finally {
      setSubmitting(null);
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-panel" style={{ maxWidth: 520 }}>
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

        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            padding: "5px 10px",
            borderRadius: "var(--radius)",
            background: "var(--accent-soft)",
            color: "var(--accent)",
            fontSize: 12,
            fontWeight: 600,
            marginBottom: 14,
          }}
        >
          <Terminal size={14} />
          <span>MCP Device Authorization</span>
        </div>

        <h1
          style={{
            fontSize: 25,
            fontWeight: 700,
            letterSpacing: "-0.025em",
            color: "var(--ink)",
            margin: "0 0 8px",
          }}
        >
          Authorize MCP Client
        </h1>

        <p style={{ color: "var(--muted)", lineHeight: 1.5, margin: "0 0 20px", fontSize: 14 }}>
          Confirm that the verification code below matches your IDE or terminal session to issue a scoped Anlyzr MCP token.
          {userEmail ? ` Signed in as ${userEmail}.` : ""}
        </p>

        {outcome === "approved" ? (
          <div
            role="status"
            className="panel"
            style={{
              padding: 20,
              border: "1px solid var(--good, #16a34a)",
              background: "var(--surface-subtle)",
              display: "grid",
              gap: 12,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10, color: "var(--good, #16a34a)" }}>
              <CheckCircle2 size={22} />
              <strong style={{ fontSize: 16 }}>Approved — you can return to your IDE / terminal</strong>
            </div>
            <p style={{ margin: 0, fontSize: 13.5, color: "var(--muted)", lineHeight: 1.5 }}>
              Device code <code>{userCode.trim()}</code> has been authorized for <strong>{clientName}</strong>. Your coding agent will automatically save the scoped key and resume your pending MCP tool call.
            </p>
            <div>
              <button type="button" className="btn-secondary" onClick={() => onNavigate("/")}>
                Open Workspace
              </button>
            </div>
          </div>
        ) : outcome === "denied" ? (
          <div
            role="status"
            className="panel"
            style={{
              padding: 20,
              border: "1px solid var(--bad, #dc2626)",
              background: "var(--surface-subtle)",
              display: "grid",
              gap: 12,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10, color: "var(--bad, #dc2626)" }}>
              <XCircle size={22} />
              <strong style={{ fontSize: 16 }}>Denied</strong>
            </div>
            <p style={{ margin: 0, fontSize: 13.5, color: "var(--muted)", lineHeight: 1.5 }}>
              Denied — the authorization challenge for <code>{userCode.trim()}</code> was rejected and no MCP token was issued.
            </p>
            <div>
              <button type="button" className="btn-secondary" onClick={() => onNavigate("/")}>
                Return to Workspace
              </button>
            </div>
          </div>
        ) : (
          <div style={{ display: "grid", gap: 16 }}>
            <label style={{ display: "grid", gap: 6 }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: "var(--ink)", display: "inline-flex", alignItems: "center", gap: 6 }}>
                <KeyRound size={14} /> Verification code
              </span>
              <input
                aria-label="Verification code"
                value={userCode}
                onChange={(e) => setUserCode(e.target.value.toUpperCase())}
                placeholder="ABCD-EFGH"
                style={{
                  fontFamily: "var(--font-mono, monospace)",
                  fontSize: 18,
                  fontWeight: 700,
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                  textAlign: "center",
                }}
              />
            </label>

            <div
              className="panel"
              style={{
                padding: "14px 16px",
                background: "var(--surface-subtle)",
                display: "grid",
                gap: 10,
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                <span style={{ fontSize: 12.5, color: "var(--muted)" }}>Requesting client</span>
                <strong style={{ fontSize: 13, color: "var(--ink)" }}>{clientName}</strong>
              </div>

              <div style={{ borderTop: "1px solid var(--line)", paddingTop: 10, display: "grid", gap: 8 }}>
                <span style={{ fontSize: 12.5, fontWeight: 600, color: "var(--ink)" }}>Requested permissions</span>
                <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 6, fontSize: 12.5, color: "var(--ink)" }}>
                  {requestedScopes.map((scope) => (
                    <li key={scope}>
                      <code>{scope}</code>
                      {SCOPE_DESCRIPTIONS[scope] ? ` — ${SCOPE_DESCRIPTIONS[scope]}` : ""}
                    </li>
                  ))}
                </ul>
              </div>

              {isLoadingChallenge && (
                <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "var(--muted)" }}>
                  <Loader2 className="spin" size={13} /> Verifying challenge details...
                </div>
              )}
            </div>

            {error && (
              <p role="alert" style={{ color: "var(--bad)", margin: 0, fontSize: 13, display: "flex", alignItems: "center", gap: 6 }}>
                <ShieldAlert size={15} /> {error}
              </p>
            )}

            <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 4 }}>
              <button
                type="button"
                className="btn-secondary"
                disabled={submitting !== null || !userCode.trim()}
                onClick={() => void handleDecision(false)}
              >
                {submitting === "deny" ? <Loader2 className="spin" size={15} /> : <XCircle size={15} />} Deny
              </button>
              <button
                type="button"
                className="primary-action"
                disabled={submitting !== null || !userCode.trim()}
                onClick={() => void handleDecision(true)}
              >
                {submitting === "approve" ? <Loader2 className="spin" size={15} /> : <ShieldCheck size={15} />} Approve
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

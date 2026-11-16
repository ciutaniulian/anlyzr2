import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Mail, RefreshCw, Shield, Zap } from "lucide-react";
import { usesMockServices } from "../../../services/serviceFactory";
import { httpFetch } from "../../../services/http/httpClient";

interface OutreachStatus {
  providerStatus: "SMTP_READY" | "SENDGRID_READY" | "CONSOLE_ONLY" | "BLOCKED_EXTERNAL";
  provider: string;
  rateLimitPerHour: number;
  trackingEnabled: boolean;
  trackingSupported?: boolean;
  maxRetries: number;
  inboundWebhookEnabled: boolean;
}

export function OutreachConfiguratorSection() {
  const [status, setStatus] = useState<OutreachStatus | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function fetchStatus() {
    setIsLoading(true);
    setError(null);
    setStatus(null);
    try {
      const data = usesMockServices ? {
        providerStatus: "CONSOLE_ONLY" as const, provider: "console", rateLimitPerHour: 50,
        trackingEnabled: false, trackingSupported: false, maxRetries: 3, inboundWebhookEnabled: false,
      } : await httpFetch<OutreachStatus>("/api/auth/outreach-status");
      setStatus(data);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load outreach configuration.");
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    void fetchStatus();
  }, []);

  const providerStatus = status?.providerStatus;

  const statusBadges = {
    SMTP_READY: { label: "SMTP Ready", color: "#30d158", icon: <CheckCircle2 size={13} /> },
    SENDGRID_READY: { label: "SendGrid Ready", color: "#30d158", icon: <CheckCircle2 size={13} /> },
    CONSOLE_ONLY: { label: "Console Only (Dev)", color: "#0a84ff", icon: <Zap size={13} /> },
    BLOCKED_EXTERNAL: { label: "Blocked External", color: "var(--danger, #ff3b30)", icon: <AlertTriangle size={13} /> },
  };
  const statusBadge = providerStatus ? statusBadges[providerStatus] : {
    label: isLoading ? "Checking configuration" : "Configuration unavailable",
    color: "var(--muted)", icon: <AlertTriangle size={13} />,
  };

  return (
    <section className="panel" aria-label="Email Outreach Configuration">
      <header className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <Mail size={18} color="var(--accent)" />
          <div>
            <h2 style={{ margin: 0, fontSize: "16px" }}>Email Outreach & Dispatcher</h2>
            <span style={{ fontSize: "12px", color: "var(--muted)" }}>
              Managed outbound delivery via Amazon SES (SMTP, $0.10 / 1,000 emails), rate limiting, and delivery mechanics
            </span>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "5px",
              padding: "3px 10px",
              borderRadius: "20px",
              background: "rgba(255,255,255,0.05)",
              border: `1px solid ${statusBadge.color}`,
              color: statusBadge.color,
              fontSize: "12px",
              fontWeight: 600,
            }}
          >
            {statusBadge.icon}
            {statusBadge.label}
          </span>
          <button
            type="button"
            onClick={() => void fetchStatus()}
            disabled={isLoading}
            style={{ background: "none", border: "none", cursor: "pointer", color: "var(--muted)", padding: "4px" }}
            aria-label={error ? "Retry outreach status" : "Refresh outreach status"}
          >
            <RefreshCw size={14} className={isLoading ? "spin" : undefined} />
          </button>
        </div>
      </header>

      {error && <p role="alert">Outreach configuration unavailable: {error} Retry to check the backend.</p>}
      {usesMockServices && <p>Demo configuration; no live email provider is verified.</p>}
      {status && <div className="panel-body" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "16px" }}>
        <div style={{ background: "var(--surface, rgba(255,255,255,0.02))", padding: "14px", borderRadius: "10px", border: "1px solid var(--border)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "6px", color: "var(--muted)", fontSize: "12px", marginBottom: "4px" }}>
            <Zap size={14} /> Active Provider
          </div>
          <strong style={{ fontSize: "15px", textTransform: status?.provider === "smtp" ? "none" : "uppercase" }}>
            {status?.provider === "smtp" ? "Amazon SES (SMTP)" : status?.provider || "console"}
          </strong>
        </div>

        <div style={{ background: "var(--surface, rgba(255,255,255,0.02))", padding: "14px", borderRadius: "10px", border: "1px solid var(--border)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "6px", color: "var(--muted)", fontSize: "12px", marginBottom: "4px" }}>
            <Shield size={14} /> Rate Limit
          </div>
          <strong style={{ fontSize: "15px" }}>{status?.rateLimitPerHour ?? 50} emails / hr</strong>
        </div>

        <div style={{ background: "var(--surface, rgba(255,255,255,0.02))", padding: "14px", borderRadius: "10px", border: "1px solid var(--border)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "6px", color: "var(--muted)", fontSize: "12px", marginBottom: "4px" }}>
            <RefreshCw size={14} /> Max Retries
          </div>
          <strong style={{ fontSize: "15px" }}>{status?.maxRetries ?? 3} attempts</strong>
        </div>

        <div style={{ background: "var(--surface, rgba(255,255,255,0.02))", padding: "14px", borderRadius: "10px", border: "1px solid var(--border)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "6px", color: "var(--muted)", fontSize: "12px", marginBottom: "4px" }}>
            <Mail size={14} /> Open/Click Tracking
          </div>
          <strong style={{ fontSize: "15px", color: status?.trackingEnabled ? "#30d158" : "var(--muted)" }}>
            {status.trackingSupported === false ? "Not supported" : status.trackingEnabled ? "Enabled" : "Disabled (Privacy-safe)"}
          </strong>
        </div>
      </div>}
    </section>
  );
}


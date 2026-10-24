import { CheckCircle, Clock, HelpCircle, Loader2, Mail, RefreshCw, XCircle, AlertTriangle } from "lucide-react";
import { useState } from "react";
import type { DeliveryLog, ReconcileDeliveryPayload } from "../../../services/contracts";
import { Modal } from "../../../components/ui/Modal";
import { Button } from "../../../components/ui/Button";

interface CampaignDeliveryPanelProps {
  campaignId: string;
  logs: DeliveryLog[];
  isLoading?: boolean;
  error?: boolean;
  onRefresh?: () => void;
  onReconcile?: (delivery: DeliveryLog, outcome: ReconcileDeliveryPayload["outcome"]) => Promise<void>;
  onRetry?: (delivery: DeliveryLog) => Promise<void>;
}

const STATUS_CONFIG: Record<
  DeliveryLog["status"],
  { label: string; color: string; icon: React.ReactNode }
> = {
  queued:  { label: "Queued",   color: "var(--muted)",   icon: <Clock size={13} /> },
  sending: { label: "Sending", color: "#0a84ff", icon: <Loader2 size={13} /> },
  uncertain: { label: "Needs review", color: "var(--warn)", icon: <AlertTriangle size={13} /> },
  sent:    { label: "Sent",     color: "#30d158",         icon: <CheckCircle size={13} /> },
  failed:  { label: "Failed",   color: "var(--danger, #ff3b30)", icon: <XCircle size={13} /> },
  bounced: { label: "Bounced",  color: "var(--warn)",    icon: <AlertTriangle size={13} /> },
  opened:  { label: "Opened",   color: "#0a84ff",        icon: <Mail size={13} /> },
  clicked: { label: "Clicked",  color: "#0a84ff",        icon: <Mail size={13} /> },
};

function StatusBadge({ status }: { status: DeliveryLog["status"] }) {
  const cfg = STATUS_CONFIG[status] ?? { label: "Unknown", color: "var(--muted)", icon: <HelpCircle size={13} /> };
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "4px",
        color: cfg.color,
        fontSize: "11.5px",
        fontWeight: 600,
      }}
    >
      {cfg.icon}
      {cfg.label}
    </span>
  );
}

export function CampaignDeliveryPanel({
  logs,
  isLoading = false,
  error = false,
  onRefresh,
  onReconcile,
  onRetry,
}: CampaignDeliveryPanelProps) {
  const [expanded, setExpanded] = useState(true);
  const [retry, setRetry] = useState<DeliveryLog | null>(null);
  const [retrySaving, setRetrySaving] = useState(false);
  const [retryError, setRetryError] = useState<string | null>(null);

  async function confirmRetry() {
    if (!retry || !onRetry || retrySaving) return;
    setRetrySaving(true);
    setRetryError(null);
    try {
      await onRetry(retry);
      setRetry(null);
    } catch (error) {
      setRetryError(error instanceof Error ? error.message : "Could not queue this email. Refresh its status before trying again.");
    } finally {
      setRetrySaving(false);
    }
  }
  const [review, setReview] = useState<{ delivery: DeliveryLog; outcome: ReconcileDeliveryPayload["outcome"] } | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);

  async function confirmReview() {
    if (!review || !confirmed || !onReconcile || saving) return;
    setSaving(true);
    setReviewError(null);
    try {
      await onReconcile(review.delivery, review.outcome);
      setReview(null);
    } catch (error) {
      setReviewError(error instanceof Error ? error.message : "Could not save the outcome. Refresh delivery status and try again.");
    } finally {
      setSaving(false);
    }
  }

  const sentCount = logs.filter((l) => l.status === "sent" || l.status === "opened" || l.status === "clicked").length;
  const failedCount = logs.filter((l) => l.status === "failed" || l.status === "bounced").length;
  const queuedCount = logs.filter((l) => l.status === "queued").length;
  const sendingCount = logs.filter((l) => l.status === "sending").length;
  const reviewCount = logs.filter((l) => l.status === "uncertain").length;

  return (
    <div
      style={{
        border: "1px solid var(--border)",
        borderRadius: "12px",
        overflow: "hidden",
        marginTop: "12px",
      }}
    >
      {/* Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "10px 14px",
          background: "var(--surface, rgba(255,255,255,0.03))",
        }}
      >
        <button
          type="button"
          style={{
            display: "flex",
            alignItems: "center",
            gap: "8px",
            background: "none",
            border: "none",
            color: "inherit",
            cursor: "pointer",
            padding: 0,
            textAlign: "left",
          }}
          onClick={() => setExpanded((e) => !e)}
        >
          <Mail size={14} color="var(--accent)" />
          <span style={{ fontSize: "12.5px", fontWeight: 600 }}>
            Delivery Status
          </span>
          <span style={{ fontSize: "11px", color: "var(--muted)" }}>
            {sentCount} sent · {queuedCount} queued · {sendingCount} sending · {failedCount} failed · {reviewCount} needs review
          </span>
        </button>

        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          {isLoading && <Loader2 size={13} className="spin" color="var(--muted)" />}
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              style={{ background: "none", border: "none", padding: "2px", cursor: "pointer", color: "var(--muted)" }}
              title="Refresh delivery status"
            >
              <RefreshCw size={13} />
            </button>
          )}
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            style={{ background: "none", border: "none", padding: "2px", cursor: "pointer", fontSize: "11px", color: "var(--muted)" }}
            aria-label={expanded ? "Collapse delivery details" : "Expand delivery details"}
          >
            {expanded ? "▾" : "▸"}
          </button>
        </div>
      </div>

      {logs.length > 0 && <p style={{ margin: "8px 14px", color: "var(--muted)", fontSize: "12px" }}>
        Engagement observations: {logs.filter(log => log.openCount > 0).length} first opens · {logs.reduce((count, log) => count + log.clickCount, 0)} distinct link clicks. Scanners and privacy protection can distort these counts.
      </p>}
      {reviewCount > 0 && (
        <div
          role="status"
          style={{
            margin: "8px 14px",
            padding: "8px 12px",
            borderRadius: "8px",
            background: "var(--surface-subtle, rgba(0, 0, 0, 0.03))",
            border: "1px solid var(--line, rgba(0, 0, 0, 0.08))",
            color: "var(--muted)",
            fontSize: "11.5px",
            display: "flex",
            alignItems: "center",
            gap: "8px",
          }}
        >
          <Clock size={13} color="var(--muted)" style={{ flexShrink: 0 }} />
          <span>
            Confirm the final outcome with your email provider; an email may already have been accepted. This review never sends another email.
          </span>
        </div>
      )}

      {/* Table */}
      {expanded && (
        <div style={{ overflowX: "auto" }}>
          {logs.length === 0 ? (
            <div
              style={{
                padding: "24px",
                textAlign: "center",
                color: "var(--muted)",
                fontSize: "12.5px",
              }}
            >
              {isLoading ? "Loading delivery history…" : error
                ? "Delivery history could not be loaded. Refresh to try again."
                : "No deliveries yet. Dispatch the campaign to send outreach emails."}
            </div>
          ) : (
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "12px" }}>
              <thead>
                <tr style={{ borderBottom: "1px solid var(--border)" }}>
                  {["Recipient", "Status", "Attempts", "Provider", "Delivered At", "Details"].map((h) => (
                    <th
                      key={h}
                      style={{
                        textAlign: "left",
                        padding: "6px 14px",
                        color: "var(--muted)",
                        fontWeight: 600,
                        fontSize: "11px",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {logs.map((log, i) => (
                  <tr
                    key={log.id}
                    style={{
                      borderBottom: i < logs.length - 1 ? "1px solid var(--border)" : "none",
                      background: i % 2 === 0 ? "transparent" : "rgba(255,255,255,0.015)",
                    }}
                  >
                    <td style={{ padding: "8px 14px", fontFamily: "monospace", fontSize: "11.5px" }}>
                      {log.toEmail}
                    </td>
                    <td style={{ padding: "8px 14px" }}>
                      <StatusBadge status={log.status} />
                    </td>
                    <td style={{ padding: "8px 14px", color: "var(--muted)", textAlign: "center" }}>
                      {log.attemptCount}
                    </td>
                    <td style={{ padding: "8px 14px", color: "var(--muted)", fontSize: "11px" }}>
                      {log.provider ?? "—"}
                    </td>
                    <td style={{ padding: "8px 14px", color: "var(--muted)", fontSize: "11px", whiteSpace: "nowrap" }}>
                      {log.deliveredAt
                        ? new Date(log.deliveredAt).toLocaleString(undefined, {
                            dateStyle: "short",
                            timeStyle: "short",
                          })
                        : "—"}
                    </td>
                    <td
                      style={{
                        padding: "8px 14px",
                        color: "var(--muted)",
                        fontSize: "11px",
                        maxWidth: "240px",
                      }}
                      title={log.errorMessage}
                    >
                      <span style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {log.errorMessage ?? "—"}
                      </span>
                      {log.status === "uncertain" && onReconcile && (
                        <div style={{ display: "flex", gap: "6px", marginTop: "6px", flexWrap: "wrap" }}>
                          {(["provider_confirmed_sent", "provider_confirmed_not_sent"] as const).map((outcome) => (
                            <Button
                              key={outcome}
                              type="button"
                              variant="secondary"
                              style={{ fontSize: "11px", padding: "3px 8px" }}
                              onClick={() => {
                                setReview({ delivery: log, outcome });
                                setConfirmed(false);
                                setReviewError(null);
                              }}
                            >
                              {outcome === "provider_confirmed_sent" ? "Confirm sent" : "Confirm not sent"}
                            </Button>
                          ))}
                        </div>
                      )}
                      {log.status === "failed" && log.confirmedNotSent && onRetry && (
                        <Button type="button" variant="secondary" onClick={() => {
                          setRetry(log);
                          setRetryError(null);
                        }}>Retry confirmed unsent email</Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
      <Modal isOpen={Boolean(retry)} title="Retry confirmed unsent email" subtitle={retry?.toEmail}
        onClose={() => { if (!retrySaving) setRetry(null); }} maxWidth="480px">
        <div className="form-grid">
          <p>This queues another send of the approved message. The recipient, approval and attempt limit will be checked again before sending.</p>
          {retryError && <p role="alert">{retryError}</p>}
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
            <Button type="button" variant="secondary" disabled={retrySaving} onClick={() => setRetry(null)}>Cancel</Button>
            <Button type="button" variant="primary" disabled={retrySaving} onClick={() => void confirmRetry()}>
              {retrySaving ? "Queueing…" : "Queue another attempt"}
            </Button>
          </div>
        </div>
      </Modal>
      <Modal
        isOpen={Boolean(review)}
        title="Confirm delivery status"
        subtitle={review?.delivery.toEmail}
        onClose={() => { if (!saving) setReview(null); }}
        maxWidth="480px"
      >
        <div className="form-grid" style={{ gap: "12px" }}>
          <p style={{ margin: 0, fontSize: "13px", color: "var(--ink)", lineHeight: 1.5 }}>
            {review?.outcome === "provider_confirmed_sent"
              ? "Record this delivery as sent after your provider confirms acceptance."
              : "Close this delivery as failed after your provider confirms it was not sent. No retry or additional email will be sent."}
          </p>
          <label
            style={{
              display: "flex",
              alignItems: "flex-start",
              gap: "8px",
              padding: "10px 12px",
              borderRadius: "8px",
              background: "var(--surface-subtle)",
              border: "1px solid var(--line)",
              fontSize: "12.5px",
              cursor: "pointer",
            }}
          >
            <input
              type="checkbox"
              checked={confirmed}
              disabled={saving}
              onChange={(event) => setConfirmed(event.target.checked)}
              style={{ marginTop: "2px" }}
            />
            <span>I checked the final outcome with my email provider; no request is still in flight.</span>
          </label>
          {reviewError && <p role="alert" style={{ margin: 0, fontSize: "12px", color: "var(--danger, #d70015)" }}>{reviewError}</p>}
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "4px" }}>
            <Button type="button" variant="secondary" disabled={saving} onClick={() => setReview(null)}>
              Cancel
            </Button>
            <Button type="button" variant="primary" disabled={!confirmed || saving} onClick={() => void confirmReview()}>
              {saving ? "Saving…" : "Save confirmed outcome"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

import { useEffect, useState } from "react";
import { AlertTriangle, X } from "lucide-react";
import type { SubscriptionTier } from "../../domain/subscription";

interface SettingsViewProps {
  tier: SubscriptionTier;
  onSetTier: (tier: SubscriptionTier) => Promise<void>;
  onReset: () => Promise<void>;
}

export function SettingsView({ tier, onSetTier, onReset }: SettingsViewProps) {
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [isResetting, setIsResetting] = useState(false);

  useEffect(() => {
    if (!showConfirmModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowConfirmModal(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showConfirmModal]);

  function tierCopy(t: SubscriptionTier) {
    if (t === "free") return "Basic research and demo scenarios.";
    if (t === "builder") return "Pages, experiments, and deeper research.";
    if (t === "pro") return "Prospects, outreach, and replies.";
    return "Shared workspaces and advanced workflows.";
  }

  async function handleConfirmReset() {
    setIsResetting(true);
    try {
      await onReset();
    } finally {
      setIsResetting(false);
      setShowConfirmModal(false);
    }
  }

  return (
    <div className="workspace-stack">
      <section className="panel">
        <header className="panel-header">
          <h2>Plan</h2>
          <span>Demo entitlements</span>
        </header>
        <div className="tier-grid" style={{ padding: "16px 20px" }}>
          {(["free", "builder", "pro", "team"] as SubscriptionTier[]).map((item) => (
            <button
              key={item}
              type="button"
              className={tier === item ? "tier-card is-active" : "tier-card"}
              onClick={() => void onSetTier(item)}
            >
              <strong style={{ textTransform: "capitalize" }}>{item} Plan</strong>
              <span>{tierCopy(item)}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="panel" style={{ padding: "20px" }}>
        <header className="panel-header" style={{ padding: 0, border: "none", marginBottom: "12px" }}>
          <h2>Workspace data</h2>
          <span>Demo state</span>
        </header>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <strong style={{ fontSize: "14px" }}>Reset demo workspace</strong>
            <p style={{ fontSize: "13px", color: "var(--muted)", margin: "4px 0 0 0" }}>
              Restore seeded scenarios and clear created projects.
            </p>
          </div>
          <button
            type="button"
            style={{
              background: "var(--bad-soft)",
              color: "var(--bad)",
              border: "1px solid rgba(255, 59, 48, 0.3)",
              padding: "8px 16px",
              borderRadius: "6px",
              fontWeight: 600,
              cursor: "pointer",
            }}
            onClick={() => setShowConfirmModal(true)}
          >
            Reset demo
          </button>
        </div>
      </section>

      {showConfirmModal && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-title"
        >
          <button
            type="button"
            className="nav-scrim"
            aria-label="Close modal backdrop"
            onClick={() => setShowConfirmModal(false)}
          />
          <div className="modal-dialog">
            <div className="modal-dialog-header">
              <div
                style={{
                  background: "var(--bad-soft)",
                  color: "var(--bad)",
                  padding: "8px",
                  borderRadius: "10px",
                  display: "flex",
                }}
              >
                <AlertTriangle size={20} />
              </div>
              <h3 id="modal-title">Reset demo workspace?</h3>
              <button
                type="button"
                style={{ background: "none", border: "none", color: "var(--muted)", cursor: "pointer", marginLeft: "auto" }}
                onClick={() => setShowConfirmModal(false)}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            <div className="modal-dialog-body">
              This action will restore all seeded scenarios and wipe your custom projects, evidence logs, and branch hypotheses. This action cannot be undone.
            </div>

            <div className="modal-dialog-actions">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setShowConfirmModal(false)}
                disabled={isResetting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-danger"
                onClick={() => void handleConfirmReset()}
                disabled={isResetting}
              >
                {isResetting ? "Resetting..." : "Reset Workspace"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

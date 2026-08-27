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
    if (t === "free") return "Basic research and limited synthetic scenarios.";
    if (t === "builder") return "Landing pages, experiments, and deeper research.";
    if (t === "pro") return "Demand validation, prospects, outreach, and reply analysis.";
    return "Shared team workspaces and advanced workflows.";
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
          <h2>Plan &amp; Subscription</h2>
          <span>Frontend tier entitlement preview</span>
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
          <h2>Workspace &amp; Data</h2>
          <span>Manage mock state</span>
        </header>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <strong style={{ fontSize: "14px" }}>Reset Demo Workspace State</strong>
            <p style={{ fontSize: "13px", color: "var(--muted)", margin: "4px 0 0 0" }}>
              Restore original seeded scenarios and clear created projects.
            </p>
          </div>
          <button
            type="button"
            style={{
              background: "var(--accent-red-bg, rgba(239, 68, 68, 0.1))",
              color: "var(--accent-red, #ef4444)",
              border: "1px solid var(--accent-red-border, rgba(239, 68, 68, 0.3))",
              padding: "8px 16px",
              borderRadius: "6px",
              fontWeight: 600,
              cursor: "pointer",
            }}
            onClick={() => setShowConfirmModal(true)}
          >
            Reset Demo Data
          </button>
        </div>
      </section>

      {showConfirmModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-title"
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "rgba(0, 0, 0, 0.6)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
            padding: "20px",
          }}
        >
          <button
            type="button"
            aria-label="Close modal backdrop"
            style={{
              position: "fixed",
              inset: 0,
              background: "transparent",
              border: "none",
              cursor: "default",
            }}
            onClick={() => setShowConfirmModal(false)}
          />
          <div
            style={{
              position: "relative",
              background: "var(--bg, #111827)",
              border: "1px solid var(--border, #374151)",
              borderRadius: "12px",
              padding: "24px",
              maxWidth: "440px",
              width: "100%",
              boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.3)",
              zIndex: 1001,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "16px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                <div
                  style={{
                    background: "rgba(239, 68, 68, 0.15)",
                    color: "#ef4444",
                    padding: "8px",
                    borderRadius: "8px",
                    display: "flex",
                  }}
                >
                  <AlertTriangle size={20} />
                </div>
                <h3 id="modal-title" style={{ fontSize: "16px", margin: 0, fontWeight: 700 }}>
                  Reset Demo Workspace?
                </h3>
              </div>
              <button
                type="button"
                style={{ background: "none", border: "none", color: "var(--muted)", cursor: "pointer", padding: "4px" }}
                onClick={() => setShowConfirmModal(false)}
              >
                <X size={18} />
              </button>
            </div>

            <p style={{ fontSize: "14px", color: "var(--muted)", lineHeight: 1.5, margin: "0 0 20px 0" }}>
              This action will clear all user-created projects, custom evidence, and branch hypotheses, resetting the workspace back to original seeded scenario defaults.
            </p>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "12px" }}>
              <button
                type="button"
                style={{
                  background: "var(--surface, #1f2937)",
                  color: "var(--fg, #f3f4f6)",
                  border: "1px solid var(--border, #374151)",
                  padding: "8px 16px",
                  borderRadius: "6px",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
                onClick={() => setShowConfirmModal(false)}
                disabled={isResetting}
              >
                Cancel
              </button>
              <button
                type="button"
                style={{
                  background: "#ef4444",
                  color: "#ffffff",
                  border: "none",
                  padding: "8px 16px",
                  borderRadius: "6px",
                  fontWeight: 600,
                  cursor: isResetting ? "not-allowed" : "pointer",
                  opacity: isResetting ? 0.7 : 1,
                }}
                onClick={() => void handleConfirmReset()}
                disabled={isResetting}
              >
                {isResetting ? "Resetting..." : "Confirm Reset"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import { useEffect, useState } from "react";
import { LogOut, AlertTriangle, Bot, CheckCircle2, CreditCard, Lock, Network, User } from "lucide-react";
import type { SubscriptionTier } from "../../domain/subscription";
import type { AuthUser } from "../../domain/auth";
import { Modal } from "../../components/ui/Modal";
import { SubscriptionCheckoutModal } from "./SubscriptionCheckoutModal";

interface SettingsViewProps {
  tier: SubscriptionTier;
  user?: AuthUser | null;
  onSetTier?: (tier: SubscriptionTier) => Promise<unknown>;
  onBeginCheckout?: (tier: SubscriptionTier, interval: "monthly" | "yearly") => Promise<unknown>;
  onReset: () => Promise<void>;
  onLogout?: () => Promise<void>;
  onNotice?: (msg: string) => void;
}

export function SettingsView({ tier, user, onSetTier, onBeginCheckout, onReset, onLogout, onNotice }: SettingsViewProps) {
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [isCheckoutModalOpen, setIsCheckoutModalOpen] = useState(false);
  const [targetCheckoutTier, setTargetCheckoutTier] = useState<SubscriptionTier>("builder");

  useEffect(() => {
    if (!showConfirmModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowConfirmModal(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showConfirmModal]);

  function tierCopy(t: SubscriptionTier) {
    if (t === "free") return "Basic research and demo scenarios. 25 credits.";
    if (t === "builder") return "Pages, experiments, and deeper research. 100 credits/mo.";
    if (t === "pro") return "Prospects, outreach, and replies. 500 credits/mo.";
    return "Shared workspaces and advanced workflows. 2,500 credits/mo.";
  }

  async function handleConfirmReset() {
    setIsResetting(true);
    try {
      await onReset();
      onNotice?.("Workspace reset to initial seed state.");
    } finally {
      setIsResetting(false);
      setShowConfirmModal(false);
    }
  }

  function handleOpenUpgrade(t: SubscriptionTier) {
    setTargetCheckoutTier(t);
    setIsCheckoutModalOpen(true);
  }

  return (
    <div className="workspace-stack">
      <header className="page-heading">
        <h1>Settings & Subscription</h1>
        <p>Manage workspace plan tier, feature entitlements, future integrations, and data reset.</p>
      </header>

      {/* Plan & Entitlements Section */}
      <section className="panel">
        <header className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <h2>Subscription Plan</h2>
            <span>Current tier: <strong style={{ textTransform: "uppercase" }}>{tier}</strong></span>
          </div>
          <button
            type="button"
            className="primary-action"
            style={{ fontSize: "12px", padding: "6px 14px", gap: "6px" }}
            onClick={() => handleOpenUpgrade("builder")}
          >
            <CreditCard size={14} /> Upgrade Plan
          </button>
        </header>

        <div className="tier-grid" style={{ padding: "16px 20px" }}>
          {(["free", "builder", "pro", "team"] as SubscriptionTier[]).map((item) => (
            <button
              key={item}
              type="button"
              className={tier === item ? "tier-card is-active" : "tier-card"}
              onClick={() => handleOpenUpgrade(item)}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <strong style={{ textTransform: "capitalize" }}>{item} Plan</strong>
                {tier === item && (
                  <span className="status status-promising" style={{ fontSize: "10px" }}>ACTIVE</span>
                )}
              </div>
              <span>{tierCopy(item)}</span>
            </button>
          ))}
        </div>
      </section>

      {/* AI Integrations Section */}
      <section className="panel">
        <header className="panel-header">
          <div>
            <h2>AI Integrations</h2>
            <span>Use Analyzr from your AI assistant</span>
          </div>
          <span className="status status-unknown">Coming soon</span>
        </header>
        <div className="panel-body">
          <p style={{ fontSize: "13px", color: "var(--muted)", margin: 0 }}>
            Use Analyzr projects and validation workflows from compatible AI assistants. MCP availability requires the Analyzr backend and authentication layer and is not active in this frontend preview.
          </p>
          <article className="data-card" aria-label="Analyzr MCP integration preview">
            <div className="row-between">
              <div>
                <strong style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
                  <Network size={16} color="var(--accent)" /> Analyzr MCP
                </strong>
                <p>Authorized assistants will be able to read and operate your Analyzr workspace after backend support exists.</p>
              </div>
              <span className="status status-promising">Backend required</span>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "12px" }}>
              <div className="metric">
                <span>Assistant</span>
                <strong>External AI assistant</strong>
              </div>
              <div className="metric">
                <span>Future bridge</span>
                <strong>Analyzr MCP</strong>
              </div>
              <div className="metric">
                <span>Workspace</span>
                <strong>Projects and validation workflows</strong>
              </div>
            </div>
            <div className="chip-row">
              {["ChatGPT", "Claude", "Codex", "Cursor", "Other MCP-compatible clients"].map((client) => (
                <span key={client}><Bot size={12} /> {client}</span>
              ))}
            </div>
          </article>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "12px" }}>
            <div className="data-card">
              <strong><CheckCircle2 size={14} color="var(--accent)" /> Read preview</strong>
              <p>List projects, read hypotheses and evidence, review experiments, and get verdict rationale.</p>
            </div>
            <div className="data-card">
              <strong><CheckCircle2 size={14} color="var(--accent)" /> Write preview</strong>
              <p>Create projects, add evidence, create experiments, record results, and create branches.</p>
            </div>
            <div className="data-card">
              <strong><Lock size={14} color="var(--warn)" /> Workflow preview</strong>
              <p>Start autonomous validation, check run progress, and review recommended adaptations after backend support exists.</p>
            </div>
          </div>
        </div>
      </section>

      {/* Account & Session Section */}
      <section className="panel" style={{ padding: "20px" }}>
        <header className="panel-header" style={{ padding: 0, border: "none", marginBottom: "12px" }}>
          <h2>User Account & Session</h2>
          <span>Authentication state</span>
        </header>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <div
              style={{
                width: "40px",
                height: "40px",
                borderRadius: "50%",
                background: "var(--accent-soft)",
                color: "var(--accent)",
                display: "grid",
                placeItems: "center",
                fontWeight: 700,
              }}
            >
              <User size={20} />
            </div>
            <div>
              <strong style={{ fontSize: "14px", display: "block" }}>{user?.name ?? "Founder"}</strong>
              <span style={{ fontSize: "12px", color: "var(--muted)" }}>
                {user?.email ?? "alex@analyzr.dev"} · Role: <strong style={{ textTransform: "capitalize" }}>{user?.role ?? "founder"}</strong>
              </span>
            </div>
          </div>
          {onLogout && (
            <button
              type="button"
              style={{
                background: "var(--surface-subtle)",
                color: "var(--ink)",
                border: "1px solid var(--line)",
                padding: "8px 16px",
                borderRadius: "6px",
                fontWeight: 600,
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
              }}
              onClick={() => void onLogout().then(() => onNotice?.("Logged out of session."))}
            >
              <LogOut size={14} /> Log out
            </button>
          )}
        </div>
      </section>

      {/* Workspace Reset Section */}
      <section className="panel" style={{ padding: "20px" }}>
        <header className="panel-header" style={{ padding: 0, border: "none", marginBottom: "12px" }}>
          <h2>Workspace Data</h2>
          <span>Demo state</span>
        </header>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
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

      {/* Reset Confirmation Modal */}
      {showConfirmModal && (
        <Modal
          isOpen={showConfirmModal}
          title="Reset demo workspace?"
          onClose={() => setShowConfirmModal(false)}
          maxWidth="460px"
          headerAction={
            <div
              style={{
                background: "var(--bad-soft)",
                color: "var(--bad)",
                padding: "6px",
                borderRadius: "8px",
                display: "flex",
              }}
            >
              <AlertTriangle size={16} />
            </div>
          }
        >
          <div className="modal-dialog-body" style={{ padding: "0 0 20px 0" }}>
            This action will restore all seeded scenarios and wipe your custom projects, evidence logs, and branch hypotheses. This action cannot be undone.
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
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
        </Modal>
      )}

      {/* Subscription Checkout Modal */}
      <SubscriptionCheckoutModal
        isOpen={isCheckoutModalOpen}
        currentTier={tier}
        initialSelectedTier={targetCheckoutTier}
        onClose={() => setIsCheckoutModalOpen(false)}
        onUpgrade={async (newTier, interval) => {
          if (onBeginCheckout) {
            await onBeginCheckout(newTier, interval);
          } else if (onSetTier) {
            await onSetTier(newTier);
          }
        }}
        onNotice={onNotice}
      />
    </div>
  );
}

import { useEffect, useState } from "react";
import { LogOut, AlertTriangle, CreditCard, User, CheckCircle2, ExternalLink, Loader2, X } from "lucide-react";
import type { SubscriptionTier } from "../../domain/subscription";
import type { AuthUser } from "../../domain/auth";
import { Modal } from "../../components/ui/Modal";
import { SubscriptionCheckoutModal } from "./SubscriptionCheckoutModal";
import { McpConfiguratorSection } from "./components/McpConfiguratorSection";
import { TavilyConfiguratorSection } from "./components/TavilyConfiguratorSection";
import { OutreachConfiguratorSection } from "./components/OutreachConfiguratorSection";
import { TeamWorkspaceSection } from "./components/TeamWorkspaceSection";
import { IntegrationsConfigPanel } from "./components/IntegrationsDrawer";
import { useDeploymentCapabilities } from "../../hooks/useDeploymentCapabilities";

interface SettingsViewProps {
  tier: SubscriptionTier;
  user?: AuthUser | null;
  onSetTier?: (tier: SubscriptionTier) => Promise<unknown>;
  onBeginCheckout?: (tier: SubscriptionTier, interval: "monthly" | "yearly") => Promise<unknown>;
  onOpenCustomerPortal?: () => Promise<{ portalUrl: string }>;
  onRefreshSubscription?: () => Promise<void>;
  onReset?: () => Promise<void>;
  onLogout?: () => Promise<void>;
  onNotice?: (msg: string) => void;
  onWorkspaceChanged?: () => Promise<void>;
  initialUpgradeTier?: SubscriptionTier;
}

export function SettingsView({
  tier,
  user,
  onSetTier,
  onBeginCheckout,
  onOpenCustomerPortal,
  onRefreshSubscription,
  onReset,
  onLogout,
  onNotice,
  onWorkspaceChanged,
  initialUpgradeTier,
}: SettingsViewProps) {
  const { billingEnabled, emailFlowsEnabled } = useDeploymentCapabilities();
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [isCheckoutModalOpen, setIsCheckoutModalOpen] = useState(false);
  const [isOpeningPortal, setIsOpeningPortal] = useState(false);
  const [targetCheckoutTier, setTargetCheckoutTier] = useState<SubscriptionTier>(initialUpgradeTier || "builder");
  const [checkoutBanner, setCheckoutBanner] = useState<{ type: "pending" | "confirmed" | "unconfirmed" | "cancel"; message: string } | null>(null);
  const [checkoutReturn, setCheckoutReturn] = useState<{ tier: SubscriptionTier; accountId: string } | null>(null);
  const [returnChecks, setReturnChecks] = useState(0);

  useEffect(() => {
    let target = initialUpgradeTier;
    let checkoutStatus: string | null = null;
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const upgradeParam = params.get("upgrade");
      if (!target && (upgradeParam === "builder" || upgradeParam === "pro" || upgradeParam === "team")) {
        target = upgradeParam as SubscriptionTier;
      }

      checkoutStatus = params.get("checkout");
      if (checkoutStatus === "success") {
        let intent: { tier?: SubscriptionTier; sessionId?: string; accountId?: string } | null = null;
        try {
          intent = JSON.parse(sessionStorage.getItem("anlyzr_checkout_intent") || "null");
        } catch {
          // A damaged intent cannot identify the checkout account.
        }
        const matchingReturn = intent?.accountId && intent.accountId === user?.id &&
          intent.sessionId && intent.sessionId === params.get("session_id") &&
          (intent.tier === "builder" || intent.tier === "pro" || intent.tier === "team");
        if (matchingReturn && intent?.tier && intent.accountId) {
          setCheckoutReturn({ tier: intent.tier, accountId: intent.accountId });
          setReturnChecks(0);
          setCheckoutBanner({ type: "pending", message: "Checkout returned. Waiting for your subscription to update..." });
        } else {
          setCheckoutBanner({ type: "unconfirmed", message: "This checkout return could not be matched to this account. Review your current plan or contact support if you were charged." });
          sessionStorage.removeItem("anlyzr_checkout_intent");
        }
      } else if (checkoutStatus === "cancel") {
        setCheckoutBanner({
          type: "cancel",
          message: "Checkout was cancelled. Your current plan is shown below.",
        });
        sessionStorage.removeItem("anlyzr_checkout_intent");
      }
      if (checkoutStatus) {
        params.delete("checkout");
        params.delete("session_id");
        params.delete("mock_tier");
        params.delete("upgrade");
        const newQuery = params.toString();
        window.history.replaceState({}, "", window.location.pathname + (newQuery ? `?${newQuery}` : ""));
      }
    }
    if (target && !checkoutStatus) {
      setTargetCheckoutTier(target);
      setIsCheckoutModalOpen(true);
    }
  }, [initialUpgradeTier, user?.id]);

  useEffect(() => {
    if (!checkoutReturn) return;
    if (checkoutReturn.accountId !== user?.id) {
      setCheckoutBanner({ type: "unconfirmed", message: "The account changed during checkout. Review this account's plan before continuing." });
      setCheckoutReturn(null);
      sessionStorage.removeItem("anlyzr_checkout_intent");
      return;
    }
    if (returnChecks > 0 && tier === checkoutReturn.tier) {
      setCheckoutBanner({ type: "confirmed", message: `Your account now shows the ${tier.toUpperCase()} plan. Your current credits and features are shown below.` });
      setCheckoutReturn(null);
      sessionStorage.removeItem("anlyzr_checkout_intent");
      return;
    }
    if (!onRefreshSubscription || returnChecks >= 5) {
      setCheckoutBanner({ type: "unconfirmed", message: "The subscription has not updated yet. Check again shortly, or contact support if you were charged." });
      setCheckoutReturn(null);
      sessionStorage.removeItem("anlyzr_checkout_intent");
      return;
    }
    const timer = window.setTimeout(() => {
      void onRefreshSubscription()
        .catch(() => undefined)
        .finally(() => setReturnChecks((checks) => checks + 1));
    }, returnChecks === 0 ? 0 : 1500);
    return () => window.clearTimeout(timer);
  }, [checkoutReturn, returnChecks, tier, user?.id, onRefreshSubscription]);

  useEffect(() => {
    if (!showConfirmModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowConfirmModal(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showConfirmModal]);

  function tierCopy(t: SubscriptionTier) {
    if (t === "free") return "Basic research and demo scenarios. 25 credits/day.";
    if (t === "builder") return "Pages, experiments, and deeper research. 100 credits/day.";
    if (t === "pro") return "Prospects, outreach, and replies. 500 credits/day.";
    return "Shared Team workspace, Pro workflows, and 2,500 validation credits/day.";
  }

  async function handleConfirmReset() {
    if (!onReset) return;
    setIsResetting(true);
    try {
      await onReset();
      onNotice?.("Workspace reset to initial seed state.");
    } catch (error) {
      onNotice?.(`Could not reset demo workspace: ${error instanceof Error ? error.message : "Try again."}`);
      return;
    } finally {
      setIsResetting(false);
    }
    setShowConfirmModal(false);
  }

  function handleOpenUpgrade(t: SubscriptionTier) {
    if (!billingEnabled) return;
    setTargetCheckoutTier(t);
    setIsCheckoutModalOpen(true);
  }

  return (
    <div className="workspace-stack">
      <header className="page-heading">
        <h1>Settings & Subscription</h1>
        <p>Manage workspace plan tier, feature entitlements, future integrations, and data reset.</p>
      </header>

      {/* Checkout Status Notification Banner */}
      {checkoutBanner && (
        <div
          role="alert"
          style={{
            padding: "12px 18px",
            borderRadius: "12px",
            marginBottom: "16px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            background: checkoutBanner.type === "confirmed" ? "rgba(52, 199, 89, 0.12)" : "rgba(255, 149, 0, 0.12)",
            border: checkoutBanner.type === "confirmed" ? "1px solid rgba(52, 199, 89, 0.3)" : "1px solid rgba(255, 149, 0, 0.3)",
            color: checkoutBanner.type === "confirmed" ? "#1b7d34" : "#b25e00",
            fontSize: "13.5px",
            fontWeight: 500,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            {checkoutBanner.type === "confirmed" ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}
            <span>{checkoutBanner.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setCheckoutBanner(null)}
            aria-label="Dismiss checkout notice"
            style={{ background: "transparent", border: "none", cursor: "pointer", color: "inherit", fontWeight: 700, display: "inline-flex", alignItems: "center" }}
          >
            <X size={14} />
          </button>
          {checkoutBanner.type === "unconfirmed" && onRefreshSubscription && (
            <button type="button" onClick={() => void onRefreshSubscription()}>
              Check plan again
            </button>
          )}
        </div>
      )}

      {/* Plan & Entitlements Section */}
      <section className="panel">
        <header className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
          <div>
            <h2>Subscription Plan</h2>
            <span>Current tier: <strong style={{ textTransform: "uppercase" }}>{tier}</strong></span>
          </div>
          <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
            {billingEnabled && tier !== "free" && onOpenCustomerPortal && (
              <button
                type="button"
                className="btn-secondary"
                style={{ fontSize: "12px", padding: "6px 14px", gap: "6px" }}
                disabled={isOpeningPortal}
                onClick={async () => {
                  setIsOpeningPortal(true);
                  try {
                    const res = await onOpenCustomerPortal();
                    if (res?.portalUrl) {
                      window.location.assign(res.portalUrl);
                    }
                  } catch (e) {
                    onNotice?.(e instanceof Error ? e.message : "Failed to open customer billing portal");
                  } finally {
                    setIsOpeningPortal(false);
                  }
                }}
              >
                {isOpeningPortal ? <Loader2 className="spin" size={14} /> : <ExternalLink size={14} />}
                Manage Billing & Invoices
              </button>
            )}
            <button
              type="button"
              className="primary-action"
              disabled={!billingEnabled}
              style={{ fontSize: "12px", padding: "6px 14px", gap: "6px" }}
              onClick={() => handleOpenUpgrade(tier === "free" ? "builder" : tier === "builder" ? "pro" : "team")}
            >
              <CreditCard size={14} /> {tier === "free" ? "Upgrade Plan" : "Change Plan"}
            </button>
          </div>
        </header>

        <div className="tier-grid" style={{ padding: "16px 20px" }}>
          {(["free", "builder", "pro", "team"] as SubscriptionTier[]).map((item) => (
            <button
              key={item}
              type="button"
              className={tier === item ? "tier-card is-active" : "tier-card"}
              disabled={!billingEnabled}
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

      {!billingEnabled && <p>Billing is unavailable in this deployment. Test access is managed by the operator.</p>}
      <TeamWorkspaceSection accountId={user?.id} onNotice={onNotice} onUpgrade={billingEnabled ? () => handleOpenUpgrade("team") : undefined} onWorkspaceChanged={onWorkspaceChanged} emailFlowsEnabled={emailFlowsEnabled} />

      {/* AI Integrations Section (Production MCP Configurator) */}
      <McpConfiguratorSection onNotice={onNotice} />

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
                {user?.email ?? "alex@anlyzr.dev"} · Role: <strong style={{ textTransform: "capitalize" }}>{user?.role ?? "founder"}</strong>
              </span>
            </div>
          </div>
          {onLogout && (
            <button
              type="button"
              className="btn-secondary"
              onClick={() => void onLogout().then(() => onNotice?.("Logged out of session."))}
            >
              <LogOut size={14} /> Log out
            </button>
          )}
        </div>
      </section>

      {/* Workspace Reset Section */}
      {onReset && <section className="panel" style={{ padding: "20px" }}>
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
            className="btn-subtle-danger"
            onClick={() => setShowConfirmModal(true)}
          >
            Reset demo
          </button>
        </div>
      </section>}

      {/* Server Infrastructure & Operator Diagnostics (Read-only) */}
      <details
        className="panel"
        style={{
          padding: "16px 20px",
          borderRadius: "14px",
          border: "1px solid var(--line)",
          background: "var(--surface-subtle, rgba(0,0,0,0.02))",
        }}
      >
        <summary
          style={{
            cursor: "pointer",
            fontSize: "13.5px",
            fontWeight: 700,
            color: "var(--muted)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <span>Server Infrastructure &amp; Operator Diagnostics (Read-only)</span>
          <span style={{ fontSize: "11.5px", fontWeight: 500 }}>External Market Intelligence &amp; Outreach</span>
        </summary>
        <div className="workspace-stack" style={{ marginTop: "16px", gap: "16px" }}>
          <IntegrationsConfigPanel />
          <TavilyConfiguratorSection />
          <OutreachConfiguratorSection />
        </div>
      </details>

      {/* Reset Confirmation Modal */}
      {onReset && showConfirmModal && (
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
        isOpen={billingEnabled && isCheckoutModalOpen}
        checkoutAccountId={user?.id}
        currentTier={tier}
        initialSelectedTier={targetCheckoutTier}
        onClose={() => setIsCheckoutModalOpen(false)}
        onUpgrade={async (newTier, interval) => {
          if (onBeginCheckout) {
            return await onBeginCheckout(newTier, interval);
          } else if (onSetTier) {
            return await onSetTier(newTier);
          }
        }}
        onNotice={onNotice}
      />
    </div>
  );
}

import { Lock, Sparkles } from "lucide-react";
import type { SubscriptionTier } from "../../domain/subscription";
import { FEATURE_ENTITLEMENTS, FeatureKey, getTierName } from "../../domain/entitlements";
import { Modal } from "./Modal";
import { Button } from "./Button";

interface FeatureGateModalProps {
  isOpen: boolean;
  feature: FeatureKey;
  currentTier?: SubscriptionTier;
  onClose: () => void;
  onOpenUpgrade: (targetTier: SubscriptionTier) => void;
}

export function FeatureGateModal({
  isOpen,
  feature,
  onClose,
  onOpenUpgrade,
}: FeatureGateModalProps) {
  if (!isOpen) return null;

  const entitlement = FEATURE_ENTITLEMENTS[feature];
  const unavailable = entitlement.available === false;
  const requiredTierName = getTierName(entitlement.requiredTier);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="460px"
      hideHeader
      ariaLabel={unavailable ? `${entitlement.label} unavailable` : `Upgrade required for ${entitlement.label}`}
    >
      <div style={{ textAlign: "center", padding: "8px 4px 4px" }}>
        <div
          style={{
            width: "48px",
            height: "48px",
            borderRadius: "14px",
            background: "var(--accent-soft, rgba(0, 113, 227, 0.12))",
            color: "var(--accent, #0071e3)",
            display: "grid",
            placeItems: "center",
            margin: "0 auto 16px auto",
          }}
        >
          <Lock size={24} />
        </div>

        <h3 style={{ fontSize: "18px", fontWeight: 800, margin: "0 0 8px 0", color: "var(--ink)" }}>
          {entitlement.label}
        </h3>

        <p style={{ fontSize: "13.5px", color: "var(--muted)", lineHeight: 1.5, margin: "0 0 20px 0" }}>
          {entitlement.description}
        </p>

        {!unavailable && <div
          style={{
            background: "var(--surface-subtle, #f5f5f7)",
            padding: "12px 16px",
            borderRadius: "12px",
            border: "1px solid var(--line)",
            fontSize: "12.5px",
            marginBottom: "24px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <span style={{ color: "var(--muted)" }}>Required Plan:</span>
          <strong style={{ color: "var(--accent)", fontWeight: 700 }}>{requiredTierName}</strong>
        </div>}

        <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end" }}>
          <button type="button" className="btn-secondary" onClick={onClose} style={{ flex: 1, padding: "10px" }}>
            {unavailable ? "Close" : "Maybe later"}
          </button>
          {!unavailable && <button
            type="button"
            className="primary-action"
            onClick={() => {
              onClose();
              onOpenUpgrade(entitlement.requiredTier);
            }}
            style={{ flex: 1.5, justifyContent: "center", padding: "10px", gap: "6px" }}
          >
            <Sparkles size={14} /> Upgrade to {requiredTierName}
          </button>}
        </div>
      </div>
    </Modal>
  );
}

interface LockedFeatureCardProps {
  title: string;
  description: string;
  requiredTier?: SubscriptionTier;
  onUpgrade?: (tier: SubscriptionTier) => void;
}

export function LockedFeatureCard({
  title,
  description,
  requiredTier = "pro",
  onUpgrade,
}: LockedFeatureCardProps) {
  const tierName = getTierName(requiredTier);

  return (
    <div
      style={{
        padding: "24px",
        borderRadius: "14px",
        background: "var(--surface)",
        border: "1px solid var(--line)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        textAlign: "center",
        maxWidth: "460px",
        margin: "16px auto",
      }}
    >
      <div
        style={{
          width: "40px",
          height: "40px",
          borderRadius: "10px",
          background: "var(--surface-subtle)",
          color: "var(--muted)",
          display: "grid",
          placeItems: "center",
          marginBottom: "12px",
        }}
      >
        <Lock size={20} />
      </div>

      <h4 style={{ fontSize: "16px", fontWeight: 700, margin: "0 0 6px 0", color: "var(--ink)" }}>
        {title}
      </h4>

      <p style={{ fontSize: "13px", color: "var(--muted)", margin: "0 0 16px 0", lineHeight: 1.5 }}>
        {description}
      </p>

      <span
        style={{
          fontSize: "11px",
          fontWeight: 700,
          color: "var(--accent)",
          textTransform: "uppercase",
          letterSpacing: "0.5px",
          marginBottom: "16px",
        }}
      >
        Available on {tierName}
      </span>

      {onUpgrade && (
        <Button
          type="button"
          variant="primary"
          icon={<Sparkles size={14} />}
          onClick={() => onUpgrade(requiredTier)}
          style={{ fontSize: "13px", padding: "8px 18px" }}
        >
          Upgrade to {tierName}
        </Button>
      )}
    </div>
  );
}

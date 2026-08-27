import { useState } from "react";
import type { IcpProfile } from "../../../domain/demand";
import { Modal } from "../../../components/ui/Modal";

interface EditIcpModalProps {
  isOpen: boolean;
  icp?: IcpProfile;
  isWorking: boolean;
  onClose: () => void;
  onSubmit: (updates: Partial<IcpProfile>) => Promise<void>;
}

export function EditIcpModal({
  isOpen,
  icp,
  isWorking,
  onClose,
  onSubmit,
}: EditIcpModalProps) {
  const [companySize, setCompanySize] = useState(icp?.companySize || "50-500 employees");
  const [geography, setGeography] = useState(icp?.geography || "US Regional");
  const [buyerRole, setBuyerRole] = useState(icp?.buyerRole || "VP of Finance / Controller");
  const [revenueRange, setRevenueRange] = useState(icp?.revenueRange || "$10M-$150M");
  const [likelyPain, setLikelyPain] = useState(icp?.likelyPain || "Manual reconciliation and missing documentation delay month-end close.");

  return (
    <Modal
      isOpen={isOpen}
      title="Edit Target Customer Profile (ICP)"
      subtitle="Refine targeting criteria and pain points for validation"
      onClose={onClose}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await onSubmit({
            companySize: companySize.trim(),
            geography: geography.trim(),
            buyerRole: buyerRole.trim(),
            revenueRange: revenueRange.trim(),
            likelyPain: likelyPain.trim(),
          });
        }}
        className="form-grid"
      >
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
          <label>
            <span>Target Company Size / Demographics</span>
            <input
              required
              value={companySize}
              onChange={(e) => setCompanySize(e.target.value)}
            />
          </label>

          <label>
            <span>Geography / Region</span>
            <input
              required
              value={geography}
              onChange={(e) => setGeography(e.target.value)}
            />
          </label>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
          <label>
            <span>Buyer / Decision Maker Role</span>
            <input
              required
              value={buyerRole}
              onChange={(e) => setBuyerRole(e.target.value)}
            />
          </label>

          <label>
            <span>Target Revenue Range</span>
            <input
              required
              value={revenueRange}
              onChange={(e) => setRevenueRange(e.target.value)}
            />
          </label>
        </div>

        <label>
          <span>Core Pain Point / Validation Trigger</span>
          <textarea
            rows={3}
            required
            value={likelyPain}
            onChange={(e) => setLikelyPain(e.target.value)}
          />
        </label>

        <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", marginTop: "12px" }}>
          <button type="button" onClick={onClose} disabled={isWorking}>
            Cancel
          </button>
          <button type="submit" className="primary-action" disabled={isWorking}>
            Save Profile Changes
          </button>
        </div>
      </form>
    </Modal>
  );
}

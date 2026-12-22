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
  const [companySize, setCompanySize] = useState(icp?.companySize ?? "");
  const [geography, setGeography] = useState(icp?.geography ?? "");
  const [buyerRole, setBuyerRole] = useState(icp?.buyerRole ?? "");
  const [revenueRange, setRevenueRange] = useState(icp?.revenueRange ?? "");
  const [likelyPain, setLikelyPain] = useState(icp?.likelyPain ?? "");

  return (
    <Modal
      isOpen={isOpen}
      title="Edit ICP"
      subtitle="Record known target details. Leave unverified fields blank."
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
            <span>Company size</span>
            <input
              value={companySize}
              onChange={(e) => setCompanySize(e.target.value)}
              placeholder="Unknown until validated"
            />
          </label>

          <label>
            <span>Region</span>
            <input
              value={geography}
              onChange={(e) => setGeography(e.target.value)}
              placeholder="Unknown until validated"
            />
          </label>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
          <label>
            <span>Buyer role</span>
            <input
              value={buyerRole}
              onChange={(e) => setBuyerRole(e.target.value)}
              placeholder="Unknown until validated"
            />
          </label>

          <label>
            <span>Revenue</span>
            <input
              value={revenueRange}
              onChange={(e) => setRevenueRange(e.target.value)}
              placeholder="Unknown until validated"
            />
          </label>
        </div>

        <label>
          <span>Core pain</span>
          <textarea
            rows={3}
            value={likelyPain}
            onChange={(e) => setLikelyPain(e.target.value)}
            placeholder="Unknown until validated"
          />
        </label>

        <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", marginTop: "12px" }}>
          <button type="button" className="btn-secondary" onClick={onClose} disabled={isWorking}>
            Cancel
          </button>
          <button type="submit" className="primary-action" disabled={isWorking}>
            Save ICP
          </button>
        </div>
      </form>
    </Modal>
  );
}

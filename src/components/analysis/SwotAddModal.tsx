import { Plus, X } from "lucide-react";
import { useState } from "react";
import type { SwotCategory, SwotItem } from "../../types/analysis";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";

interface SwotAddModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAdd: (item: Omit<SwotItem, "id">) => void;
}

export function SwotAddModal({ isOpen, onClose, onAdd }: SwotAddModalProps) {
  const [category, setCategory] = useState<SwotCategory>("strengths");
  const [title, setTitle] = useState("");
  const [detail, setDetail] = useState("");
  const [evidenceLevel, setEvidenceLevel] = useState<"high" | "medium" | "low">("high");

  if (!isOpen) return null;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !detail.trim()) return;
    onAdd({
      category,
      title: title.trim(),
      detail: detail.trim(),
      evidenceLevel,
      isCustom: true,
    });
    setTitle("");
    setDetail("");
    onClose();
  }

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-labelledby="modal-swot-add-title" onClick={onClose}>
      <div className="modal-content swot-add-modal" onClick={(e) => e.stopPropagation()}>
        <header className="modal-header">
          <div>
            <Badge tone="blue">SWOT Custom Signal</Badge>
            <h2 id="modal-swot-add-title">Add custom market observation</h2>
          </div>
          <button className="modal-close" onClick={onClose} aria-label="Close modal">
            <X size={18} />
          </button>
        </header>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            <label className="form-field">
              <span>Category</span>
              <select value={category} onChange={(e) => setCategory(e.target.value as SwotCategory)}>
                <option value="strengths">Strength</option>
                <option value="weaknesses">Weakness</option>
                <option value="opportunities">Opportunity</option>
                <option value="threats">Threat</option>
              </select>
            </label>

            <label className="form-field">
              <span>Signal Headline / Title</span>
              <input
                type="text"
                placeholder="e.g. Founder has direct regulatory experience"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </label>

            <label className="form-field">
              <span>Supporting Evidence / Context</span>
              <textarea
                rows={3}
                placeholder="e.g. Conducted 5 customer discovery calls with clinic practice managers confirming budget availability."
                value={detail}
                onChange={(e) => setDetail(e.target.value)}
                required
              />
            </label>

            <label className="form-field">
              <span>Evidence Confidence Level</span>
              <div className="radio-pill-group">
                {(["high", "medium", "low"] as const).map((lvl) => (
                  <button
                    type="button"
                    key={lvl}
                    className={`radio-pill ${evidenceLevel === lvl ? "is-active" : ""}`}
                    onClick={() => setEvidenceLevel(lvl)}
                  >
                    {lvl.toUpperCase()}
                  </button>
                ))}
              </div>
            </label>
          </div>

          <footer className="modal-footer">
            <Button variant="primary" icon={<Plus size={15} />} type="submit" disabled={!title.trim() || !detail.trim()}>
              Add Signal
            </Button>
            <Button variant="secondary" type="button" onClick={onClose}>
              Cancel
            </Button>
          </footer>
        </form>
      </div>
    </div>
  );
}

import { Check, Crown, Sparkles, X, Zap } from "lucide-react";
import { useState } from "react";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";

interface UpgradeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUpgrade: (tier: "pro" | "enterprise") => void;
}

export function UpgradeModal({ isOpen, onClose, onUpgrade }: UpgradeModalProps) {
  const [upgraded, setUpgraded] = useState(false);

  if (!isOpen) return null;

  function handleSelectTier(tier: "pro" | "enterprise") {
    setUpgraded(true);
    setTimeout(() => {
      onUpgrade(tier);
      setUpgraded(false);
      onClose();
    }, 1200);
  }

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-labelledby="modal-upgrade-title" onClick={onClose}>
      <div className="modal-content upgrade-modal" onClick={(e) => e.stopPropagation()}>
        <header className="modal-header">
          <div>
            <Badge tone="blue"><Crown size={12} /> Analyzr Subscription</Badge>
            <h2 id="modal-upgrade-title">Upgrade Workspace Capacity</h2>
          </div>
          <button className="modal-close" onClick={onClose} aria-label="Close modal">
            <X size={18} />
          </button>
        </header>

        <div className="modal-body">
          <p className="upgrade-lead">
            Unlock deep competitor matrices, pitch deck document parsing, and specialized research focus modes.
          </p>

          <div className="tier-cards-grid">
            <div className="tier-card free-tier">
              <div className="tier-card-header">
                <h3>Starter Free</h3>
                <strong>$0 <span>/ month</span></strong>
              </div>
              <ul className="tier-features">
                <li><Check size={14} /> 3 Research Credits / Month</li>
                <li><Check size={14} /> General Validation Mode</li>
                <li><Check size={14} /> Standard SWOT Synthesis</li>
                <li className="is-disabled"><X size={14} /> Competitor Feature Matrices</li>
                <li className="is-disabled"><X size={14} /> Pitch Deck File Uploads</li>
              </ul>
              <Button variant="secondary" disabled>Current Plan</Button>
            </div>

            <div className="tier-card pro-tier is-highlighted">
              <div className="popular-badge"><Sparkles size={11} /> Recommended</div>
              <div className="tier-card-header">
                <h3>Research Pro</h3>
                <strong>$49 <span>/ month</span></strong>
              </div>
              <ul className="tier-features">
                <li><Check size={14} /> 25 Research Credits / Month</li>
                <li><Check size={14} /> All Focus Modes (Competitors, Pricing, Compliance)</li>
                <li><Check size={14} /> Deep Feature Support Matrix</li>
                <li><Check size={14} /> Pitch Deck & Evidence Uploads</li>
                <li><Check size={14} /> Export Brief Markdown & PDF</li>
              </ul>
              <Button
                variant="primary"
                icon={upgraded ? <Check size={15} /> : <Zap size={15} />}
                onClick={() => handleSelectTier("pro")}
              >
                {upgraded ? "Upgrading Plan..." : "Upgrade to Pro"}
              </Button>
            </div>

            <div className="tier-card enterprise-tier">
              <div className="tier-card-header">
                <h3>Venture Studio</h3>
                <strong>$199 <span>/ month</span></strong>
              </div>
              <ul className="tier-features">
                <li><Check size={14} /> Unlimited Research Credits</li>
                <li><Check size={14} /> Custom Regulatory & Legal Modals</li>
                <li><Check size={14} /> Live Competitor Web Scraping</li>
                <li><Check size={14} /> Team Collaboration Workspace</li>
              </ul>
              <Button variant="secondary" onClick={() => handleSelectTier("enterprise")}>
                Select Venture Plan
              </Button>
            </div>
          </div>
        </div>

        <footer className="modal-footer">
          <Button variant="ghost" onClick={onClose}>Continue with Free Credits</Button>
        </footer>
      </div>
    </div>
  );
}

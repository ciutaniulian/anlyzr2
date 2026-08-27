import { useEffect } from "react";
import { CheckCircle2, ExternalLink, MinusCircle, X, XCircle } from "lucide-react";
import type { Competitor } from "../../types/analysis";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";

interface CompetitorDetailModalProps {
  competitor: Competitor | null;
  onClose: () => void;
}

export function CompetitorDetailModal({ competitor, onClose }: CompetitorDetailModalProps) {
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    if (competitor) {
      window.addEventListener("keydown", handleKeyDown);
    }
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [competitor, onClose]);

  if (!competitor) return null;

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-labelledby="modal-competitor-title" onClick={onClose}>
      <div className="modal-content competitor-modal" onClick={(e) => e.stopPropagation()}>
        <header className="modal-header">
          <div>
            <Badge tone="blue">Competitor Profile</Badge>
            <h2 id="modal-competitor-title">{competitor.name}</h2>
          </div>
          <button className="modal-close" onClick={onClose} aria-label="Close modal">
            <X size={18} />
          </button>
        </header>

        <div className="modal-body">
          <div className="competitor-summary-block">
            <p>{competitor.summary}</p>
            <div className="competitor-meta-grid">
              <div>
                <span>Market Overlap</span>
                <strong>{competitor.overlapScore ?? competitor.relevance}%</strong>
              </div>
              <div>
                <span>Target Audience</span>
                <strong>{competitor.targetAudience ?? "General market"}</strong>
              </div>
              <div>
                <span>Est. Pricing</span>
                <strong>{competitor.pricingEstimate ?? "Undisclosed / Custom quote"}</strong>
              </div>
            </div>
          </div>

          {competitor.features && competitor.features.length > 0 && (
            <div className="feature-matrix-block">
              <h3>Feature Support Matrix</h3>
              <div className="feature-matrix-table">
                {competitor.features.map((feat) => (
                  <div className="matrix-row" key={feat.feature}>
                    <span>{feat.feature}</span>
                    <div className={`status-badge status-${feat.status}`}>
                      {feat.status === "supported" && <><CheckCircle2 size={13} /> Full</>}
                      {feat.status === "partial" && <><MinusCircle size={13} /> Partial</>}
                      {feat.status === "missing" && <><XCircle size={13} /> Missing</>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="pros-cons-grid">
            <div className="pro-box">
              <h4>Key Strengths</h4>
              <ul>
                {competitor.strengths.map((str) => (
                  <li key={str}>{str}</li>
                ))}
              </ul>
            </div>
            <div className="con-box">
              <h4>Key Vulnerabilities</h4>
              <ul>
                {competitor.weaknesses.map((wk) => (
                  <li key={wk}>{wk}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        <footer className="modal-footer">
          <a href={competitor.website} target="_blank" rel="noreferrer" className="button button-primary">
            Visit official site <ExternalLink size={14} />
          </a>
          <Button variant="secondary" onClick={onClose}>Close</Button>
        </footer>
      </div>
    </div>
  );
}

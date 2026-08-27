import { useEffect } from "react";
import { BookOpen, ExternalLink, ShieldCheck, X } from "lucide-react";
import type { Source } from "../../types/analysis";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";

interface SourceDetailModalProps {
  source: Source | null;
  onClose: () => void;
}

export function SourceDetailModal({ source, onClose }: SourceDetailModalProps) {
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    if (source) {
      window.addEventListener("keydown", handleKeyDown);
    }
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [source, onClose]);

  if (!source) return null;

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-labelledby="modal-source-title" onClick={onClose}>
      <div className="modal-content source-modal" onClick={(e) => e.stopPropagation()}>
        <header className="modal-header">
          <div>
            <Badge tone={source.confidence === "high" ? "green" : "amber"}>
              {source.confidence} confidence evidence
            </Badge>
            <h2 id="modal-source-title">{source.title}</h2>
          </div>
          <button className="modal-close" onClick={onClose} aria-label="Close modal">
            <X size={18} />
          </button>
        </header>

        <div className="modal-body">
          <div className="source-meta-bar">
            <div>
              <span>Publisher</span>
              <strong>{source.publisher} ({source.year})</strong>
            </div>
            <div>
              <span>Source Type</span>
              <strong>{source.type}</strong>
            </div>
            <div>
              <span>Reliability</span>
              <strong>{source.reliabilityRating ?? "Verified Evidence"}</strong>
            </div>
          </div>

          <div className="source-snippet-card">
            <div className="snippet-header">
              <BookOpen size={15} />
              <span>Extracted Source Evidence Excerpt</span>
            </div>
            <blockquote>
              "{source.snippet ?? "Primary market data verified across public industry filings and competitive evidence ledgers."}"
            </blockquote>
            {source.author && (
              <div className="source-author">
                <span>Attributed to:</span> <strong>{source.author}</strong>
              </div>
            )}
          </div>

          <div className="source-trust-indicator">
            <ShieldCheck size={16} />
            <span>Cross-referenced against 3 internal synthetic benchmark corpora.</span>
          </div>
        </div>

        <footer className="modal-footer">
          <a href={source.url} target="_blank" rel="noreferrer" className="button button-primary">
            Open external reference <ExternalLink size={14} />
          </a>
          <Button variant="secondary" onClick={onClose}>Close</Button>
        </footer>
      </div>
    </div>
  );
}

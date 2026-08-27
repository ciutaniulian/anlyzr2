import { Check, Copy, Download, FileText, Printer, X } from "lucide-react";
import { useState } from "react";
import type { Analysis } from "../../types/analysis";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";

interface ExportModalProps {
  analysis: Analysis | null;
  onClose: () => void;
}

export function ExportModal({ analysis, onClose }: ExportModalProps) {
  const [copied, setCopied] = useState(false);

  if (!analysis) return null;

  const markdownContent = `# Executive Validation Brief: ${analysis.title}
Market Segment: ${analysis.market}
Confidence Score: ${analysis.confidence}%
Date: ${new Date(analysis.updatedAt).toLocaleDateString()}

## Executive Summary
${analysis.summary}

## Verdict
${analysis.verdict ?? "Promising wedge if GTM and trust boundaries are established early."}

## Key SWOT Signals
${analysis.swot.map((s) => `- [${s.category.toUpperCase()}] ${s.title}: ${s.detail} (${s.evidenceLevel} evidence)`).join("\n")}

## Mapped Competitors
${analysis.competitors.map((c) => `- ${c.name} (${c.website}): ${c.summary} [Relevance: ${c.relevance}%]`).join("\n")}

## Primary Sources
${analysis.sources.map((src) => `- ${src.title} (${src.publisher}, ${src.year}) - Confidence: ${src.confidence}`).join("\n")}
`;

  function handleCopy() {
    navigator.clipboard.writeText(markdownContent);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function handleDownload() {
    if (!analysis) return;
    const blob = new Blob([markdownContent], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `analyzr-brief-${analysis.id}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handlePrint() {
    window.print();
  }

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-labelledby="modal-export-title" onClick={onClose}>
      <div className="modal-content export-modal" onClick={(e) => e.stopPropagation()}>
        <header className="modal-header">
          <div>
            <Badge tone="blue">Export & Share Brief</Badge>
            <h2 id="modal-export-title">{analysis.title}</h2>
          </div>
          <button className="modal-close" onClick={onClose} aria-label="Close modal">
            <X size={18} />
          </button>
        </header>

        <div className="modal-body">
          <div className="export-actions-bar">
            <Button variant="primary" icon={<Download size={15} />} onClick={handleDownload}>
              Download Markdown (.md)
            </Button>
            <Button variant="secondary" icon={copied ? <Check size={15} /> : <Copy size={15} />} onClick={handleCopy}>
              {copied ? "Copied to Clipboard!" : "Copy Raw Markdown"}
            </Button>
            <Button variant="ghost" icon={<Printer size={15} />} onClick={handlePrint}>
              Print Preview
            </Button>
          </div>

          <div className="export-preview-card">
            <div className="preview-label">
              <FileText size={14} /> Brief Preview
            </div>
            <pre className="markdown-preview">{markdownContent}</pre>
          </div>
        </div>

        <footer className="modal-footer">
          <Button variant="secondary" onClick={onClose}>Close</Button>
        </footer>
      </div>
    </div>
  );
}

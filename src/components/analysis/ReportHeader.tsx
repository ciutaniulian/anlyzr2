import { Check, Clock3, Download, ExternalLink, RotateCcw } from "lucide-react";
import { useState } from "react";
import type { Analysis } from "../../types/analysis";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";

interface ReportHeaderProps {
  analysis: Analysis;
  onReset: () => void;
  onOpenExport?: () => void;
}

export function ReportHeader({ analysis, onReset, onOpenExport }: ReportHeaderProps) {
  const [copiedShare, setCopiedShare] = useState(false);

  const updated = new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(analysis.updatedAt));

  function handleShare() {
    const summaryText = `[Analyzr Brief] ${analysis.title} (Confidence: ${analysis.confidence}%) - ${analysis.summary}`;
    navigator.clipboard.writeText(summaryText);
    setCopiedShare(true);
    setTimeout(() => setCopiedShare(false), 2000);
  }

  return (
    <section className="report-header">
      <div className="report-title">
        <Badge tone="blue">Synthetic preview</Badge>
        <h1>{analysis.title}</h1>
        <p>{analysis.summary}</p>
        <div className="verdict-strip">
          <strong>Verdict</strong>
          <span>{analysis.verdict ?? "Promising wedge if trust, liability boundaries, and channel strategy are solved first."}</span>
        </div>
      </div>
      <div className="report-actions">
        <div className="confidence-meter" aria-label={`Confidence ${analysis.confidence}%`}>
          <span>Confidence</span>
          <strong className="num-tabular">{analysis.confidence}%</strong>
          <div><i style={{ width: `${analysis.confidence}%` }} /></div>
        </div>
        <Button icon={<RotateCcw size={15} />} onClick={onReset}>New</Button>
        <Button icon={<Download size={15} />} onClick={onOpenExport}>Export</Button>
        <Button icon={copiedShare ? <Check size={15} /> : <ExternalLink size={15} />} onClick={handleShare}>
          {copiedShare ? "Copied Link" : "Share"}
        </Button>
      </div>
      <dl className="report-meta">
        <div>
          <dt>Market</dt>
          <dd>{analysis.market}</dd>
        </div>
        <div>
          <dt>Sources</dt>
          <dd className="num-tabular">{analysis.sources.length} reviewed</dd>
        </div>
        <div>
          <dt>Competitors</dt>
          <dd className="num-tabular">{analysis.competitors.length} mapped</dd>
        </div>
        <div>
          <dt><Clock3 size={13} /> Updated</dt>
          <dd className="num-tabular">{updated}</dd>
        </div>
      </dl>
    </section>
  );
}


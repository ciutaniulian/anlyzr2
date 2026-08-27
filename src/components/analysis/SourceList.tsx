import { BookOpen, ExternalLink, Search } from "lucide-react";
import type { Analysis, Source } from "../../types/analysis";
import { Badge } from "../ui/Badge";
import { Panel } from "../ui/Panel";

interface SourceListProps {
  analysis: Analysis;
  onSelectSource?: (source: Source) => void;
}

export function SourceList({ analysis, onSelectSource }: SourceListProps) {
  return (
    <Panel title="Evidence ledger" meta={<BookOpen size={15} />}>
      <div className="source-list">
        {analysis.sources.map((source) => (
          <div
            className="source-row is-clickable"
            key={source.id}
            onClick={() => onSelectSource?.(source)}
          >
            <div>
              <strong>{source.title}</strong>
              <span>{source.publisher} · {source.year}</span>
            </div>
            <div className="source-row-right">
              <Badge tone={source.confidence === "high" ? "green" : "amber"}>{source.confidence}</Badge>
              <button
                type="button"
                className="source-inspect-icon"
                title="Inspect Evidence Excerpt"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectSource?.(source);
                }}
              >
                <Search size={13} />
              </button>
              <a
                href={source.url}
                target="_blank"
                rel="noreferrer"
                title="Open Source URL"
                onClick={(e) => e.stopPropagation()}
              >
                <ExternalLink size={13} />
              </a>
            </div>
          </div>
        ))}
      </div>
    </Panel>
  );
}


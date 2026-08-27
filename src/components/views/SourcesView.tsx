import { BookOpen, ExternalLink, Filter, Search } from "lucide-react";
import { useState } from "react";
import type { Analysis, Source, SourceType } from "../../types/analysis";
import { Badge } from "../ui/Badge";
import { Panel } from "../ui/Panel";

interface SourcesViewProps {
  analyses: Analysis[];
  onSelectSource: (source: Source) => void;
}

export function SourcesView({ analyses, onSelectSource }: SourcesViewProps) {
  const [filterType, setFilterType] = useState<"all" | SourceType>("all");
  const [searchTerm, setSearchTerm] = useState("");

  // Aggregate all sources from all analyses
  const allSources: Array<Source & { reportTitle: string }> = analyses.flatMap((analysis) =>
    analysis.sources.map((src) => ({
      ...src,
      reportTitle: analysis.title,
    }))
  );

  const filteredSources = allSources.filter((src) => {
    if (filterType !== "all" && src.type !== filterType) return false;
    if (!searchTerm.trim()) return true;
    const term = searchTerm.toLowerCase();
    return (
      src.title.toLowerCase().includes(term) ||
      src.publisher.toLowerCase().includes(term) ||
      src.reportTitle.toLowerCase().includes(term)
    );
  });

  return (
    <div className="view-container sources-view" key="sources-view">
      <header className="view-header">
        <div>
          <Badge tone="blue">Evidence Repository</Badge>
          <h1>Evidence & Citation Ledger</h1>
          <p>Browse verified market reports, public regulatory filings, and industry datasets across all validation briefs.</p>
        </div>
      </header>

      <div className="view-toolbar">
        <label className="view-search-box">
          <Search size={16} />
          <input
            type="text"
            placeholder="Search sources by publisher, title, or brief..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </label>

        <div className="source-filter-pills">
          <span className="pill-label"><Filter size={13} /> Source Type:</span>
          {(["all", "industry article", "market report", "competitor site", "public filing"] as const).map((type) => (
            <button
              type="button"
              key={type}
              className={`filter-pill ${filterType === type ? "is-active" : ""}`}
              onClick={() => setFilterType(type)}
            >
              {type === "all" ? "All Sources" : type}
            </button>
          ))}
        </div>
      </div>

      <Panel title="Master Sources Ledger" meta={<Badge>{filteredSources.length} sources</Badge>}>
        <div className="sources-table-container">
          <div className="sources-table-header">
            <span>Title / Document</span>
            <span>Publisher & Year</span>
            <span>Type</span>
            <span>Confidence</span>
            <span>Associated Brief</span>
            <span>Inspect</span>
          </div>

          <div className="sources-table-body">
            {filteredSources.map((src) => (
              <div
                className="sources-table-row"
                key={src.id}
                onClick={() => onSelectSource(src)}
              >
                <div className="col-title">
                  <strong>{src.title}</strong>
                  {src.snippet && <p className="snippet-preview">"{src.snippet}"</p>}
                </div>
                <div className="col-publisher">
                  <span>{src.publisher} ({src.year})</span>
                </div>
                <div className="col-type">
                  <Badge>{src.type}</Badge>
                </div>
                <div className="col-confidence">
                  <Badge tone={src.confidence === "high" ? "green" : "amber"}>
                    {src.confidence}
                  </Badge>
                </div>
                <div className="col-brief">
                  <span>{src.reportTitle}</span>
                </div>
                <div className="col-action">
                  <button
                    type="button"
                    className="inspect-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectSource(src);
                    }}
                  >
                    <BookOpen size={13} /> Excerpt
                  </button>
                  <a
                    href={src.url}
                    target="_blank"
                    rel="noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="icon-link"
                    title="Open Source Link"
                  >
                    <ExternalLink size={13} />
                  </a>
                </div>
              </div>
            ))}

            {filteredSources.length === 0 && (
              <div className="empty-view-state">
                <BookOpen size={24} />
                <h3>No evidence sources match current filters</h3>
                <p>Try clearing your search query or selecting "All Sources".</p>
              </div>
            )}
          </div>
        </div>
      </Panel>
    </div>
  );
}

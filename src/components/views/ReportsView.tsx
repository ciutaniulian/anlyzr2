import { ArrowRight, Calendar, Clock3, FileSearch, Search, ShieldCheck } from "lucide-react";
import { useState } from "react";
import type { Analysis } from "../../types/analysis";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Panel } from "../ui/Panel";

interface ReportsViewProps {
  analyses: Analysis[];
  onOpenAnalysis: (analysis: Analysis) => void;
  onNew: () => void;
}

export function ReportsView({ analyses, onOpenAnalysis, onNew }: ReportsViewProps) {
  const [searchTerm, setSearchTerm] = useState("");

  const filteredAnalyses = analyses.filter((item) => {
    if (!searchTerm.trim()) return true;
    const term = searchTerm.toLowerCase();
    return (
      item.title.toLowerCase().includes(term) ||
      item.market.toLowerCase().includes(term) ||
      item.idea.toLowerCase().includes(term)
    );
  });

  return (
    <div className="view-container reports-view" key="reports-view">
      <header className="view-header">
        <div>
          <Badge tone="blue">Validation Asset Library</Badge>
          <h1>Reports & Research Briefs</h1>
          <p>Search, review, and reopen past validation briefs and competitive analyses.</p>
        </div>
        <Button variant="primary" icon={<FileSearch size={15} />} onClick={onNew}>
          New Brief Prompt
        </Button>
      </header>

      <div className="view-toolbar">
        <label className="view-search-box">
          <Search size={16} />
          <input
            type="text"
            placeholder="Filter reports by idea, market, or key domain..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </label>
        <span className="results-count">{filteredAnalyses.length} reports saved</span>
      </div>

      <div className="reports-grid">
        {filteredAnalyses.map((item) => {
          const dateFormatted = new Intl.DateTimeFormat(undefined, {
            month: "short",
            day: "numeric",
            year: "numeric",
          }).format(new Date(item.createdAt));

          return (
            <Panel className="report-card" key={item.id}>
              <div className="report-card-body">
                <div className="report-card-header">
                  <Badge tone={item.confidence >= 75 ? "green" : "amber"}>
                    {item.confidence}% Confidence
                  </Badge>
                  <span className="date-tag">
                    <Calendar size={12} /> {dateFormatted}
                  </span>
                </div>

                <h2 className="report-card-title">{item.title}</h2>
                <p className="report-card-idea">{item.idea}</p>

                <div className="report-card-meta">
                  <div>
                    <span>Target Market</span>
                    <strong>{item.market}</strong>
                  </div>
                  <div className="stats-row">
                    <span>
                      <ShieldCheck size={13} /> {item.swot.length} signals
                    </span>
                    <span>{item.competitors.length} competitors</span>
                    <span>{item.sources.length} sources</span>
                  </div>
                </div>
              </div>

              <footer className="report-card-footer">
                <Button
                  variant="primary"
                  className="open-report-btn"
                  icon={<ArrowRight size={14} />}
                  onClick={() => onOpenAnalysis(item)}
                >
                  Open Dashboard
                </Button>
              </footer>
            </Panel>
          );
        })}

        {filteredAnalyses.length === 0 && (
          <div className="empty-view-state">
            <Clock3 size={24} />
            <h3>No validation reports match your search</h3>
            <p>Try searching for a different keyword or start a new validation brief.</p>
          </div>
        )}
      </div>
    </div>
  );
}

import { ExternalLink, Eye } from "lucide-react";
import type { Analysis, Competitor } from "../../types/analysis";
import { Badge } from "../ui/Badge";
import { Panel } from "../ui/Panel";

interface CompetitorListProps {
  analysis: Analysis;
  onSelectCompetitor?: (competitor: Competitor) => void;
}

export function CompetitorList({ analysis, onSelectCompetitor }: CompetitorListProps) {
  return (
    <Panel title="Competitor map" meta={<Badge>{analysis.competitors.length} profiles</Badge>}>
      <div className="competitor-list">
        {analysis.competitors.map((competitor) => (
          <article
            className="competitor-row is-clickable"
            key={competitor.id}
            onClick={() => onSelectCompetitor?.(competitor)}
          >
            <div className="competitor-main">
              <div className="competitor-name">
                <h3>{competitor.name}</h3>
                <div className="competitor-links">
                  <button
                    type="button"
                    className="inspect-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectCompetitor?.(competitor);
                    }}
                  >
                    <Eye size={12} /> Inspect
                  </button>
                  <a
                    href={competitor.website}
                    target="_blank"
                    rel="noreferrer"
                    onClick={(e) => e.stopPropagation()}
                  >
                    Website <ExternalLink size={12} />
                  </a>
                </div>
              </div>
              <p>{competitor.summary}</p>
              <div className="competitor-tags">
                {competitor.strengths.slice(0, 2).map((strength) => (
                  <Badge tone="green" key={strength}>{strength}</Badge>
                ))}
                {competitor.weaknesses.slice(0, 1).map((weakness) => (
                  <Badge tone="amber" key={weakness}>{weakness}</Badge>
                ))}
              </div>
            </div>
            <div className="relevance">
              <span>Relevance</span>
              <strong>{competitor.relevance}%</strong>
            </div>
          </article>
        ))}
      </div>
    </Panel>
  );
}


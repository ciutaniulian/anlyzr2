import { Filter, Plus } from "lucide-react";
import { useState } from "react";
import type { Analysis, SwotCategory } from "../../types/analysis";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Panel } from "../ui/Panel";

const categories: Array<{ id: SwotCategory; label: string; tone: "green" | "amber" | "blue" | "red" }> = [
  { id: "strengths", label: "Strengths", tone: "green" },
  { id: "weaknesses", label: "Weaknesses", tone: "amber" },
  { id: "opportunities", label: "Opportunities", tone: "blue" },
  { id: "threats", label: "Threats", tone: "red" },
];

interface SwotGridProps {
  analysis: Analysis;
  onOpenAddSwot?: () => void;
}

export function SwotGrid({ analysis, onOpenAddSwot }: SwotGridProps) {
  const [filterLevel, setFilterLevel] = useState<"all" | "high" | "medium" | "low">("all");

  const filteredSwot = analysis.swot.filter((item) => {
    if (filterLevel === "all") return true;
    return item.evidenceLevel === filterLevel;
  });

  return (
    <Panel
      title="SWOT analysis"
      meta={
        <div className="panel-header-actions">
          <Badge>{filteredSwot.length} signals</Badge>
          <Button variant="ghost" className="btn-sm" icon={<Plus size={13} />} onClick={onOpenAddSwot}>
            Add signal
          </Button>
        </div>
      }
    >
      <div className="swot-toolbar">
        <span className="toolbar-label"><Filter size={13} /> Filter evidence:</span>
        <div className="filter-pill-group">
          {(["all", "high", "medium", "low"] as const).map((lvl) => (
            <button
              type="button"
              key={lvl}
              className={`filter-pill ${filterLevel === lvl ? "is-active" : ""}`}
              onClick={() => setFilterLevel(lvl)}
            >
              {lvl === "all" ? "All levels" : `${lvl} evidence`}
            </button>
          ))}
        </div>
      </div>

      <div className="swot-grid">
        {categories.map((category) => {
          const items = filteredSwot.filter((item) => item.category === category.id);
          return (
            <div className="swot-column" key={category.id}>
              <header>
                <Badge tone={category.tone}>{category.label}</Badge>
                <span className="count-tag num-tabular">{items.length}</span>
              </header>
              {items.map((item) => (
                <article className={`swot-item ${item.isCustom ? "is-custom-signal" : ""}`} key={item.id}>
                  <div>
                    <h3>{item.title}</h3>
                    <div className="item-meta-badges">
                      {item.isCustom && <Badge tone="blue">Custom</Badge>}
                      <span className={`evidence-tag level-${item.evidenceLevel}`}>{item.evidenceLevel} evidence</span>
                    </div>
                  </div>
                  <p>{item.detail}</p>
                </article>
              ))}
              {items.length === 0 && (
                <button
                  type="button"
                  className="empty-swot-dropzone"
                  onClick={onOpenAddSwot}
                  title={`Add custom ${category.label.toLowerCase()} signal`}
                >
                  <Plus size={13} />
                  <span>Add {category.label.slice(0, -1)} signal</span>
                </button>
              )}
            </div>
          );
        })}
      </div>
    </Panel>
  );
}


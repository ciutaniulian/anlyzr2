import { Archive, BarChart3, CheckCircle2, ChevronDown, Circle, Crown, FileSearch, History, Home, Moon, Plus, Settings, Sun, Zap } from "lucide-react";
import type { Analysis, PageView, UserSubscription } from "../../types/analysis";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";

interface SidebarProps {
  analyses: Analysis[];
  activeId: string | null;
  activePage?: PageView;
  subscription?: UserSubscription;
  onSelect: (analysis: Analysis) => void;
  onNavigate?: (page: PageView) => void;
  onNew: () => void;
  onOpenUpgrade?: () => void;
  onToggleTheme?: () => void;
  currentTheme?: "dark" | "light";
}

export function Sidebar({
  analyses,
  activeId,
  activePage = "workspace",
  subscription = { tier: "free", creditsRemaining: 18, totalCredits: 25 },
  onSelect,
  onNavigate,
  onNew,
  onOpenUpgrade,
  onToggleTheme,
  currentTheme = "dark",
}: SidebarProps) {
  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-mark">A</div>
        <strong>Analyzr</strong>
      </div>
      <button className="workspace-switcher" type="button">
        <span>Validation Desk</span>
        <ChevronDown size={15} />
      </button>
      <Button variant="primary" icon={<Plus size={16} />} onClick={onNew}>New analysis</Button>

      {/* Subscription Credits Box */}
      <div className="sidebar-credits-card">
        <div className="credits-header">
          <div className="tier-badge-row">
            <Badge tone={subscription.tier === "free" ? "neutral" : "blue"}>
              <Crown size={11} /> {subscription.tier.toUpperCase()} TIER
            </Badge>
            <span className="credits-count">{subscription.creditsRemaining}/{subscription.totalCredits} Credits</span>
          </div>
          <div className="credits-progress">
            <i style={{ width: `${(subscription.creditsRemaining / subscription.totalCredits) * 100}%` }} />
          </div>
        </div>
        <button type="button" className="credits-upgrade-btn" onClick={onOpenUpgrade}>
          <Zap size={13} /> Upgrade Plan
        </button>
      </div>

      <nav className="nav-list" aria-label="Workspace">
        <button
          type="button"
          className={`nav-item ${activePage === "workspace" ? "is-active" : ""}`}
          onClick={() => onNavigate?.("workspace")}
        >
          <Home size={17} /> Workspace
        </button>
        <button
          type="button"
          className={`nav-item ${activePage === "reports" ? "is-active" : ""}`}
          onClick={() => onNavigate?.("reports")}
        >
          <FileSearch size={17} /> Reports
        </button>
        <button
          type="button"
          className={`nav-item ${activePage === "sources" ? "is-active" : ""}`}
          onClick={() => onNavigate?.("sources")}
        >
          <Archive size={17} /> Sources
        </button>
        <button
          type="button"
          className={`nav-item ${activePage === "settings" ? "is-active" : ""}`}
          onClick={() => onNavigate?.("settings")}
        >
          <Settings size={17} /> Settings
        </button>
      </nav>

      <section className="history-block" aria-label="Analysis history">
        <header>
          <span><History size={15} /> History</span>
          <small className="num-tabular">{analyses.length}</small>
        </header>
        <div className="history-list">
          {analyses.map((analysis) => (
            <button
              className={`history-item ${analysis.id === activeId ? "is-selected" : ""}`}
              key={analysis.id}
              onClick={() => onSelect(analysis)}
            >
              <span>{analysis.title}</span>
              <small className="num-tabular">{analysis.confidence}% confidence</small>
            </button>
          ))}
        </div>
      </section>
      
      <section className="sidebar-checklist" aria-label="Research setup">
        <header>
          <strong>Research setup</strong>
          <span className="num-tabular">3 of 5</span>
        </header>
        <div className="mini-progress"><i style={{ width: "60%" }} /></div>
        <p><CheckCircle2 size={14} /> Define idea</p>
        <p><CheckCircle2 size={14} /> Select market</p>
        <p><CheckCircle2 size={14} /> Map competitors</p>
        <p><Circle size={14} /> Add citations</p>
        <p><Circle size={14} /> Export brief</p>
      </section>



      <div className="sidebar-status">
        <BarChart3 size={16} />
        <div>
          <strong>Validation Engine v2.1</strong>
          <span>Mock telemetry active</span>
        </div>
      </div>
    </aside>
  );
}

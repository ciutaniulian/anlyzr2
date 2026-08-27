import { useEffect, useState } from "react";
import { Archive, ArrowRight, FileSearch, Home, Plus, Search, Settings, Moon, Sun, Laptop } from "lucide-react";
import type { Analysis, PageView } from "../../types/analysis";

interface CommandPaletteProps {
  isOpen: boolean;
  analyses: Analysis[];
  onClose: () => void;
  onSelectAnalysis: (analysis: Analysis) => void;
  onNavigate: (page: PageView) => void;
  onNew: () => void;
}

export function CommandPalette({
  isOpen,
  analyses,
  onClose,
  onSelectAnalysis,
  onNavigate,
  onNew,
}: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (!isOpen) return;
      if (e.key === "Escape") {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const filteredAnalyses = analyses.filter(
    (a) =>
      a.title.toLowerCase().includes(query.toLowerCase()) ||
      a.market.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div
      className="cmd-palette-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Command Palette"
    >
      <div className="cmd-palette-card">
        <div className="cmd-palette-input-wrap">
          <Search size={18} />
          <input
            autoFocus
            placeholder="Type a command or search reports..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <kbd>ESC to close</kbd>
        </div>

        <div className="cmd-palette-results">
          {/* NAVIGATION SECTION */}
          <div className="cmd-group-label">Quick Actions & Navigation</div>
          <button
            type="button"
            className="cmd-item"
            onClick={() => {
              onNew();
              onClose();
            }}
          >
            <div className="cmd-item-left">
              <Plus size={15} />
              <span>Create New Analysis Brief</span>
            </div>
            <span className="cmd-item-meta">Action</span>
          </button>
          <button
            type="button"
            className="cmd-item"
            onClick={() => {
              onNavigate("workspace");
              onClose();
            }}
          >
            <div className="cmd-item-left">
              <Home size={15} />
              <span>Go to Workspace</span>
            </div>
            <span className="cmd-item-meta">View</span>
          </button>
          <button
            type="button"
            className="cmd-item"
            onClick={() => {
              onNavigate("reports");
              onClose();
            }}
          >
            <div className="cmd-item-left">
              <FileSearch size={15} />
              <span>Browse Reports Library</span>
            </div>
            <span className="cmd-item-meta">View</span>
          </button>
          <button
            type="button"
            className="cmd-item"
            onClick={() => {
              onNavigate("sources");
              onClose();
            }}
          >
            <div className="cmd-item-left">
              <Archive size={15} />
              <span>View Citation Ledger</span>
            </div>
            <span className="cmd-item-meta">View</span>
          </button>



          {/* REPORTS SECTION */}
          {filteredAnalyses.length > 0 && (
            <>
              <div className="cmd-group-label">Recent Reports ({filteredAnalyses.length})</div>
              {filteredAnalyses.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="cmd-item"
                  onClick={() => {
                    onSelectAnalysis(item);
                    onClose();
                  }}
                >
                  <div className="cmd-item-left">
                    <ArrowRight size={14} />
                    <span>{item.title}</span>
                  </div>
                  <span className="cmd-item-meta">{item.confidence}% confidence</span>
                </button>
              ))}
            </>
          )}
        </div>

        <div className="cmd-palette-footer">
          <span>Use <strong>↑</strong> <strong>↓</strong> to navigate</span>
          <span>Press <strong>⌘K</strong> anywhere to toggle command menu</span>
        </div>
      </div>
    </div>
  );
}

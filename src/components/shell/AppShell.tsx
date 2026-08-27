import { useState, useEffect, type ReactNode } from "react";
import { Bell, Cable, HelpCircle, Menu, Moon, Plus, Search, Sparkles, Sun, Zap } from "lucide-react";
import type { Analysis, PageView, UserSubscription } from "../../types/analysis";
import { Button } from "../ui/Button";
import { CommandPalette } from "../ui/CommandPalette";
import { ToastContainer, type ToastMessage } from "../ui/Toast";
import { ResearchBackdrop } from "./ResearchBackdrop";
import { Sidebar } from "./Sidebar";

interface AppShellProps {
  analyses: Analysis[];
  activeId: string | null;
  activePage?: PageView;
  isDashboardView?: boolean;
  subscription?: UserSubscription;
  onSelect: (analysis: Analysis) => void;
  onNavigate?: (page: PageView) => void;
  onNew: () => void;
  onOpenUpgrade?: () => void;
  children: ReactNode;
}

export function AppShell({
  analyses,
  activeId,
  activePage = "workspace",
  isDashboardView = false,
  subscription,
  onSelect,
  onNavigate,
  onNew,
  onOpenUpgrade,
  children,
}: AppShellProps) {
  const [isCmdOpen, setIsCmdOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    document.documentElement.removeAttribute("data-theme");
  }, []);

  // Global Cmd+K keyboard shortcut listener
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsCmdOpen((prev) => !prev);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  function addToast(type: "success" | "error" | "info", message: string) {
    const id = Date.now().toString();
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3500);
  }

  return (
    <div className={`app-shell ${isDashboardView ? "is-dashboard-mode" : "is-prompt-mode"}`}>
      <Sidebar
        analyses={analyses}
        activeId={activeId}
        activePage={activePage}
        subscription={subscription}
        onSelect={onSelect}
        onNavigate={onNavigate}
        onNew={onNew}
        onOpenUpgrade={onOpenUpgrade}
      />
      <header className="mobile-topbar">
        <div className="brand">
          <div className="brand-mark">A</div>
          <strong>Analyzr</strong>
        </div>
        <button aria-label="Open navigation"><Menu size={18} /></button>
      </header>

      <main className="workspace" id="workspace">
        <ResearchBackdrop />
        
        <div className="top-strip">
          <div className="top-strip-left">
            <span>Validation Desk</span>
            <strong>
              {activePage === "workspace" && (isDashboardView ? "Analysis Dashboard" : "Prompt Entry Context")}
              {activePage === "reports" && "Reports Library"}
              {activePage === "sources" && "Sources & Citations Ledger"}
              {activePage === "settings" && "Workspace Settings"}
            </strong>
          </div>
          <div className="top-actions" aria-label="Workspace utilities">
            {subscription && (
              <button type="button" className="topbar-credit-pill" onClick={onOpenUpgrade}>
                <Zap size={13} /> {subscription.creditsRemaining} credits
              </button>
            )}



            {(isDashboardView || activePage !== "workspace") && (
              <Button variant="primary" className="btn-sm" icon={<Plus size={13} />} onClick={onNew}>
                New Brief Prompt
              </Button>
            )}

            <button
              type="button"
              className="search-box"
              style={{ background: "none", border: "1px solid var(--line)", cursor: "pointer", textAlign: "left" }}
              onClick={() => setIsCmdOpen(true)}
            >
              <Search size={15} />
              <span style={{ fontSize: "13px", color: "var(--muted)", flex: 1 }}>Search reports, competitors...</span>
              <kbd style={{ fontSize: "11px", padding: "1px 5px", border: "1px solid var(--line)", borderRadius: "4px" }}>⌘K</kbd>
            </button>

            <button
              type="button"
              aria-label="What's new"
              onClick={() => addToast("info", "Analyzr v2.1: Modern UI/UX dark mode & Cmd+K palette active!")}
            >
              <Bell size={14} /> <span>What's new</span>
            </button>
            <button
              type="button"
              aria-label="Support"
              onClick={() => addToast("info", "Support desk is online. Press ⌘K for actions.")}
            >
              <HelpCircle size={14} /> <span>Support</span>
            </button>
          </div>
        </div>

        {activePage === "workspace" && !isDashboardView && (
          <section className="workspace-intro" aria-labelledby="workspace-title">
            <button
              type="button"
              className="source-connect"
              onClick={() => addToast("success", "Connected to global business registry & search telemetry")}
            >
              <Cable size={15} />
              Connect market sources
            </button>
            <p>Good afternoon.</p>
            <h1 id="workspace-title">Validate the idea before you build.</h1>
            <div className="signal-stack" aria-hidden="true">
              <span><Sparkles size={12} /> Market pressure</span>
              <span><Sparkles size={12} /> Competitor density</span>
              <span><Sparkles size={12} /> Source confidence</span>
            </div>
          </section>
        )}

        {children}

        {/* Global Overlays */}
        <CommandPalette
          isOpen={isCmdOpen}
          analyses={analyses}
          onClose={() => setIsCmdOpen(false)}
          onSelectAnalysis={onSelect}
          onNavigate={(page) => onNavigate?.(page)}
          onNew={onNew}
        />
        <ToastContainer toasts={toasts} onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))} />
      </main>
    </div>
  );
}

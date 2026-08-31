import { Menu, Search } from "lucide-react";
import { useState, type ReactNode } from "react";
import type { BusinessProject } from "../../domain/project";
import type { Subscription } from "../../domain/subscription";
import type { Route } from "../routes";
import { Sidebar } from "./Sidebar";
import { TopStrip } from "./TopStrip";

interface AppShellProps {
  route: Route;
  projects: BusinessProject[];
  activeProject?: BusinessProject;
  subscription: Subscription | null;
  onNavigate: (path: string) => void;
  onCommandOpen: () => void;
  onNewProject: () => void;
  children: ReactNode;
}

export function AppShell({
  route,
  projects,
  activeProject,
  subscription,
  onNavigate,
  onCommandOpen,
  onNewProject,
  children,
}: AppShellProps) {
  const [isNavOpen, setIsNavOpen] = useState(false);

  return (
    <>
      <div className="ambient-background-canvas" aria-hidden="true">
        <div className="ambient-orb orb-1" />
        <div className="ambient-orb orb-2" />
        <div className="ambient-orb orb-3" />
        <div className="ambient-orb orb-4" />
        <div className="ambient-orb orb-5" />
        <div className="ambient-grid-pattern" />
      </div>

      <div className="app-shell">

      <Sidebar
        route={route}
        projects={projects}
        activeProject={activeProject}
        subscription={subscription}
        isNavOpen={isNavOpen}
        onNavigate={(path) => {
          setIsNavOpen(false);
          onNavigate(path);
        }}
      />

      <div className="mobile-bar">
        <button type="button" aria-label="Open navigation" onClick={() => setIsNavOpen(true)}>
          <Menu size={18} />
        </button>
        <strong>Analyzr</strong>
        <button type="button" aria-label="Open command palette" onClick={onCommandOpen}>
          <Search size={18} />
        </button>
      </div>

      <main className="workspace">
        <TopStrip
          route={route}
          project={activeProject}
          onCommand={onCommandOpen}
          onCreate={onNewProject}
          onNavigate={onNavigate}
        />

        {children}
      </main>

      {isNavOpen && (
        <button type="button" className="nav-scrim" aria-label="Close navigation" onClick={() => setIsNavOpen(false)} />
      )}
    </div>
  </>
);
}

import { Menu, Search } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { BusinessProject } from "../../domain/project";
import type { AuthUser } from "../../domain/auth";
import type { Subscription } from "../../domain/subscription";
import type { Route } from "../routes";
import { Sidebar } from "./Sidebar";
import { TopStrip } from "./TopStrip";
import { useScrollLock } from "../../hooks/useScrollLock";
import { SettingsIntegrationsDrawer } from "../../features/settings/components/IntegrationsDrawer";

interface AppShellProps {
  route: Route;
  projects: BusinessProject[];
  activeProject?: BusinessProject;
  subscription: Subscription | null;
  user?: AuthUser | null;
  onNavigate: (path: string) => void;
  onCommandOpen: () => void;
  onNewProject: () => void;
  onShortcutsOpen?: () => void;
  children: ReactNode;
}

export function AppShell({
  route,
  projects,
  activeProject,
  subscription,
  user,
  onNavigate,
  onCommandOpen,
  onNewProject,
  onShortcutsOpen,
  children,
}: AppShellProps) {
  const [isNavOpen, setIsNavOpen] = useState(false);
  const [isIntegrationsOpen, setIsIntegrationsOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(() => window.matchMedia?.("(max-width: 1024px)").matches ?? false);
  const navRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const openRef = useRef<HTMLButtonElement>(null);
  const isDrawerOpen = isMobile && isNavOpen;
  useScrollLock(isDrawerOpen);

  useEffect(() => {
    const media = window.matchMedia?.("(max-width: 1024px)");
    if (!media) return;
    const onChange = () => {
      setIsMobile(media.matches);
      setIsNavOpen(false);
    };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    if (!isDrawerOpen) return;
    const previousFocus = openRef.current;
    const getFocusable = () => [
      ...Array.from(navRef.current?.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ) ?? []).filter((element) => {
        const style = window.getComputedStyle(element);
        return !element.closest('[inert], [hidden], [aria-hidden="true"]')
          && style.visibility !== "hidden" && style.display !== "none";
      }),
      ...(closeRef.current ? [closeRef.current] : []),
    ];
    getFocusable()[0]?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (event.key === "Escape") {
        event.preventDefault();
        setIsNavOpen(false);
      } else if (event.key === "Tab") {
        const focusable = getFocusable();
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      previousFocus?.focus();
    };
  }, [isDrawerOpen]);

  return (
    <>
      <div className="app-shell">

      <Sidebar
        route={route}
        projects={projects}
        activeProject={activeProject}
        subscription={subscription}
        user={user}
        isNavOpen={isNavOpen}
        isMobile={isMobile}
        navRef={navRef}
        onCommandOpen={() => {
          setIsNavOpen(false);
          onCommandOpen();
        }}
        onOpenIntegrations={() => {
          setIsNavOpen(false);
          setIsIntegrationsOpen(true);
        }}
        onNavigate={(path) => {
          setIsNavOpen(false);
          onNavigate(path);
        }}
      />

      <div className="mobile-bar" inert={isDrawerOpen}>
        <button ref={openRef} type="button" aria-label="Open navigation" aria-controls="workspace-navigation" aria-expanded={isDrawerOpen} onClick={() => setIsNavOpen(true)}>
          <Menu size={18} />
        </button>
        <strong>Anlyzr</strong>
        <button type="button" aria-label="Open command palette" onClick={onCommandOpen}>
          <Search size={18} />
        </button>
      </div>

      <main className="workspace" inert={isDrawerOpen}>
        <TopStrip
          route={route}
          project={activeProject}
          onCommand={onCommandOpen}
          onCreate={onNewProject}
          onNavigate={onNavigate}
          onShortcuts={onShortcutsOpen}
        />

        {children}
      </main>

      {isDrawerOpen && (
        <button ref={closeRef} type="button" className="nav-scrim" aria-label="Close navigation" onClick={() => setIsNavOpen(false)} />
      )}

      <SettingsIntegrationsDrawer
        isOpen={isIntegrationsOpen}
        onClose={() => setIsIntegrationsOpen(false)}
        onOpenFullSettings={() => {
          setIsIntegrationsOpen(false);
          onNavigate("/settings");
        }}
      />
    </div>
  </>
);
}

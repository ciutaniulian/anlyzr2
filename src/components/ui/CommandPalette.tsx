import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Activity,
  Boxes,
  CheckCircle2,
  ChevronRight,
  FileText,
  GitBranch,
  Home,
  Plus,
  Search,
  Settings,
  ShieldAlert,
  Sparkles,
  Users,
} from "lucide-react";
import type { BusinessProject } from "../../domain/project";
import { useScrollLock } from "../../hooks/useScrollLock";

interface CommandItem {
  id: string;
  label: string;
  category: "Quick Actions" | "Lifecycle Stages" | "Project Views" | "Active Project" | "Navigation" | "Projects" | "Actions";
  path: string;
  icon: React.ReactNode;
  shortcut?: string;
}

interface CommandPaletteProps {
  isOpen: boolean;
  projects: BusinessProject[];
  activeProject?: BusinessProject;
  onClose: () => void;
  onNavigate: (path: string) => void;
}

export function CommandPalette({
  isOpen,
  projects,
  activeProject,
  onClose,
  onNavigate,
}: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useScrollLock(isOpen);

  const allCommands = useMemo<CommandItem[]>(() => {
    const items: CommandItem[] = [];

    // 1. Lifecycle Stages for the active project with shortcuts 1-4
    if (activeProject) {
      items.push(
        {
          id: `p-${activeProject.id}-stage-strategy`,
          label: `${activeProject.name} — 1. Overview & Strategy`,
          category: "Lifecycle Stages",
          path: `/projects/${activeProject.id}`,
          icon: <Activity size={15} />,
          shortcut: "1",
        },
        {
          id: `p-${activeProject.id}-stage-discovery`,
          label: `${activeProject.name} — 2. Evidence & Market Discovery`,
          category: "Lifecycle Stages",
          path: `/projects/${activeProject.id}/evidence`,
          icon: <CheckCircle2 size={15} />,
          shortcut: "2",
        },
        {
          id: `p-${activeProject.id}-stage-validation`,
          label: `${activeProject.name} — 3. Validation & Experiments`,
          category: "Lifecycle Stages",
          path: `/projects/${activeProject.id}/board`,
          icon: <Users size={15} />,
          shortcut: "3",
        },
        {
          id: `p-${activeProject.id}-stage-verdict`,
          label: `${activeProject.name} — 4. Verdict & Dossier`,
          category: "Lifecycle Stages",
          path: `/projects/${activeProject.id}/dossier`,
          icon: <FileText size={15} />,
          shortcut: "4",
        }
      );

      // 2. Direct jumps for all 9 individual project views
      items.push(
        {
          id: `p-${activeProject.id}-view-overview`,
          label: `${activeProject.name} — Overview`,
          category: "Project Views",
          path: `/projects/${activeProject.id}`,
          icon: <Activity size={15} />,
        },
        {
          id: `p-${activeProject.id}-view-research`,
          label: `${activeProject.name} — Market Research`,
          category: "Project Views",
          path: `/projects/${activeProject.id}/research`,
          icon: <Sparkles size={15} />,
        },
        {
          id: `p-${activeProject.id}-view-evidence`,
          label: `${activeProject.name} — Evidence Ledger`,
          category: "Project Views",
          path: `/projects/${activeProject.id}/evidence`,
          icon: <CheckCircle2 size={15} />,
        },
        {
          id: `p-${activeProject.id}-view-validate`,
          label: `${activeProject.name} — Active Experiments & Studio`,
          category: "Project Views",
          path: `/projects/${activeProject.id}/validate`,
          icon: <Users size={15} />,
        },
        {
          id: `p-${activeProject.id}-view-board`,
          label: `${activeProject.name} — Validation Board Courtroom`,
          category: "Project Views",
          path: `/projects/${activeProject.id}/board`,
          icon: <Activity size={15} />,
        },
        {
          id: `p-${activeProject.id}-view-branches`,
          label: `${activeProject.name} — Hypothesis Branches`,
          category: "Project Views",
          path: `/projects/${activeProject.id}/branches`,
          icon: <GitBranch size={15} />,
        },
        {
          id: `p-${activeProject.id}-view-diagnosis`,
          label: `${activeProject.name} — Business Diagnosis`,
          category: "Project Views",
          path: `/projects/${activeProject.id}/diagnosis`,
          icon: <ShieldAlert size={15} />,
        },
        {
          id: `p-${activeProject.id}-view-dossier`,
          label: `${activeProject.name} — Audited Dossier Memo`,
          category: "Project Views",
          path: `/projects/${activeProject.id}/dossier`,
          icon: <FileText size={15} />,
        },
        {
          id: `p-${activeProject.id}-view-history`,
          label: `${activeProject.name} — Audit Timeline History`,
          category: "Project Views",
          path: `/projects/${activeProject.id}/history`,
          icon: <FileText size={15} />,
        }
      );
    }

    // 2. Global Navigation & Actions (grouped contiguously to prevent duplicate category headers)
    items.push(
      {
        id: "nav-home",
        label: "Go to Dashboard",
        category: "Navigation",
        path: "/",
        icon: <Home size={15} />,
      },
      {
        id: "nav-projects",
        label: "Go to Projects",
        category: "Navigation",
        path: "/projects",
        icon: <Boxes size={15} />,
      },
      {
        id: "nav-settings",
        label: "Go to Settings & Subscription",
        category: "Navigation",
        path: "/settings",
        icon: <Settings size={15} />,
      },
      {
        id: "nav-new",
        label: "Create new business project",
        category: "Actions",
        path: "/onboarding",
        icon: <Plus size={15} />,
      },
      ...(activeProject ? [
        {
          id: "action-evidence-quick",
          label: `${activeProject.name} — Quick Capture Evidence`,
          category: "Actions" as const,
          path: `/projects/${activeProject.id}/evidence?quick=true`,
          icon: <Plus size={15} />,
          shortcut: "E",
        },
        {
          id: "action-board-run",
          label: `${activeProject.name} — Run AI Validation Board`,
          category: "Actions" as const,
          path: `/projects/${activeProject.id}/board`,
          icon: <Activity size={15} />,
        },
        {
          id: "action-dossier-review",
          label: `${activeProject.name} — Review & Export Dossier`,
          category: "Actions" as const,
          path: `/projects/${activeProject.id}/dossier`,
          icon: <FileText size={15} />,
        }
      ] : [])
    );

    // 3. Search other projects
    projects.forEach((p) => {
      if (activeProject && p.id === activeProject.id) return;
      items.push({
        id: `proj-${p.id}`,
        label: `Scenario: ${p.name} (${p.confidence}% conf.)`,
        category: "Projects",
        path: `/projects/${p.id}`,
        icon: <Boxes size={15} />,
      });
    });

    return items;
  }, [activeProject, projects]);

  const filteredCommands = useMemo(() => {
    if (!query.trim()) return allCommands;
    const lowerQuery = query.toLowerCase();
    return allCommands.filter(
      (item) =>
        item.label.toLowerCase().includes(lowerQuery) ||
        item.category.toLowerCase().includes(lowerQuery)
    );
  }, [allCommands, query]);

  useEffect(() => {
    if (!isOpen) return;
    setQuery("");
    setSelectedIndex(0);
    window.setTimeout(() => inputRef.current?.focus(), 20);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
        return;
      }
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setSelectedIndex((index) => Math.min(filteredCommands.length - 1, index + 1));
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        setSelectedIndex((index) => Math.max(0, index - 1));
      }
      if (event.key === "Enter" && filteredCommands[selectedIndex]) {
        event.preventDefault();
        onNavigate(filteredCommands[selectedIndex].path);
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [filteredCommands, isOpen, onClose, onNavigate, selectedIndex]);

  if (!isOpen || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="modal-backdrop is-entering"
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
      style={{
        alignItems: "flex-start",
        paddingTop: "12vh",
        zIndex: "var(--z-modal, 1001)",
      }}
    >
      <div
        className="command-card is-entering"
        style={{
          maxWidth: "560px",
          width: "100%",
          borderRadius: "20px",
          overflow: "hidden",
          background: "rgba(255, 255, 255, 0.88)",
          backdropFilter: "blur(32px) saturate(190%)",
          WebkitBackdropFilter: "blur(32px) saturate(190%)",
          boxShadow: "0 24px 60px rgba(0, 0, 0, 0.18)",
          border: "1px solid rgba(255, 255, 255, 0.9)",
        }}
      >
        <div
          className="command-input"
          style={{
            display: "flex",
            alignItems: "center",
            gap: "10px",
            padding: "12px 16px",
            borderBottom: "1px solid var(--line)",
          }}
        >
          <Search size={17} style={{ color: "var(--muted)" }} />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setSelectedIndex(0);
            }}
            placeholder="Type a command, project name, or tab..."
            aria-label="Search commands, projects, and validation steps"
            style={{
              border: "none",
              outline: "none",
              fontSize: "14px",
              background: "transparent",
              width: "100%",
              color: "var(--ink)",
            }}
          />
          <kbd className="kbd-badge">Esc</kbd>
        </div>

        <div
          className="command-results"
          style={{
            maxHeight: "360px",
            overflowY: "auto",
            padding: "8px",
          }}
        >
          {filteredCommands.length === 0 && (
            <p className="empty-inline" style={{ padding: "24px 16px", textAlign: "center" }}>
              No matching commands or projects found.
            </p>
          )}

          {filteredCommands.map((command, index) => {
            const isSelected = index === selectedIndex;
            const prevCategory = index > 0 ? filteredCommands[index - 1].category : null;
            const showCategoryHeader = command.category !== prevCategory;

            return (
              <div key={command.id}>
                {showCategoryHeader && (
                  <div
                    style={{
                      padding: "8px 12px 4px 12px",
                      fontSize: "11px",
                      fontWeight: 700,
                      color: "var(--muted)",
                      textTransform: "uppercase",
                      letterSpacing: "0.5px",
                    }}
                  >
                    {command.category}
                  </div>
                )}
                <button
                  type="button"
                  ref={(el) => {
                    if (isSelected && el && typeof el.scrollIntoView === "function") {
                      el.scrollIntoView({ block: "nearest" });
                    }
                  }}
                  className={isSelected ? "is-selected" : ""}
                  onMouseEnter={() => setSelectedIndex(index)}
                  onClick={() => {
                    onNavigate(command.path);
                    onClose();
                  }}
                  style={{
                    width: "100%",
                    display: "flex",
                    alignItems: "center",
                    gap: "10px",
                    padding: "8px 12px",
                    borderRadius: "8px",
                    border: "none",
                    background: isSelected ? "var(--accent-soft, rgba(0, 113, 227, 0.08))" : "transparent",
                    color: isSelected ? "var(--accent, #0071e3)" : "var(--ink)",
                    fontWeight: isSelected ? 600 : 500,
                    fontSize: "13px",
                    cursor: "pointer",
                    textAlign: "left",
                    transition: "all 0.1s ease",
                  }}
                >
                  <span style={{ color: isSelected ? "var(--accent)" : "var(--muted)", display: "grid", placeItems: "center" }}>
                    {command.icon}
                  </span>
                  <span style={{ flex: 1 }}>{command.label}</span>
                  {command.shortcut && (
                    <kbd className="kbd-badge" style={{ opacity: isSelected ? 1 : 0.6 }}>
                      {command.shortcut}
                    </kbd>
                  )}
                  <ChevronRight size={13} style={{ opacity: isSelected ? 1 : 0.3 }} />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>,
    document.body
  );
}

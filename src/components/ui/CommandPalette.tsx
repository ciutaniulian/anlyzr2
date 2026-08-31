import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronRight, Search } from "lucide-react";
import type { BusinessProject } from "../../domain/project";
import { useScrollLock } from "../../hooks/useScrollLock";

interface CommandPaletteProps {
  isOpen: boolean;
  projects: BusinessProject[];
  onClose: () => void;
  onNavigate: (path: string) => void;
}

export function CommandPalette({ isOpen, projects, onClose, onNavigate }: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useScrollLock(isOpen);

  const actions = useMemo(
    () =>
      [
        { label: "Go home", path: "/" },
        { label: "Open projects catalog", path: "/projects" },
        { label: "Open settings & subscription", path: "/settings" },
        ...projects.map((project) => ({ label: `Project: ${project.name}`, path: `/projects/${project.id}` })),
        ...projects.map((project) => ({ label: `Validate: ${project.name}`, path: `/projects/${project.id}/validate` })),
        ...projects.map((project) => ({ label: `Evidence: ${project.name}`, path: `/projects/${project.id}/evidence` })),
      ].filter((item) => item.label.toLowerCase().includes(query.toLowerCase())),
    [projects, query],
  );

  useEffect(() => {
    if (!isOpen) return;
    setQuery("");
    setSelectedIndex(0);
    window.setTimeout(() => inputRef.current?.focus(), 10);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setSelectedIndex((index) => Math.min(actions.length - 1, index + 1));
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        setSelectedIndex((index) => Math.max(0, index - 1));
      }
      if (event.key === "Enter" && actions[selectedIndex]) {
        onNavigate(actions[selectedIndex].path);
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [actions, isOpen, onClose, onNavigate, selectedIndex]);

  if (!isOpen || typeof document === "undefined") return null;

  const content = (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
      style={{ alignItems: "flex-start", paddingTop: "12vh" }}
    >
      <div className="command-card">
        <div className="command-input">
          <Search size={18} />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search projects, routes, and validation steps..."
            aria-label="Search projects, routes, and validation steps"
          />
          <kbd>Esc</kbd>
        </div>
        <div className="command-results">
          {actions.length === 0 && <p className="empty-inline" style={{ padding: "16px" }}>No matching routes or projects found.</p>}
          {actions.map((action, index) => (
            <button
              key={action.path}
              type="button"
              className={index === selectedIndex ? "is-selected" : ""}
              onMouseEnter={() => setSelectedIndex(index)}
              onClick={() => {
                onNavigate(action.path);
                onClose();
              }}
            >
              <span>{action.label}</span>
              <ChevronRight size={14} />
            </button>
          ))}
        </div>
      </div>
    </div>
  );

  return createPortal(content, document.body);
}

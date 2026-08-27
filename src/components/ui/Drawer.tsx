import { useEffect, type ReactNode } from "react";
import { X } from "lucide-react";

interface DrawerProps {
  isOpen: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
}

export function Drawer({ isOpen, title, subtitle, onClose, children }: DrawerProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      style={{ justifyContent: "flex-end", padding: 0 }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="panel"
        style={{
          width: "100%",
          maxWidth: "480px",
          height: "100vh",
          borderRadius: 0,
          display: "flex",
          flexDirection: "column",
          overflowY: "auto",
          boxShadow: "-4px 0 24px rgba(0,0,0,0.3)",
        }}
      >
        <header className="panel-header" style={{ padding: "16px 20px", borderBottom: "1px solid var(--line)" }}>
          <div>
            <h2 style={{ fontSize: "16px", fontWeight: 600, margin: 0 }}>{title}</h2>
            {subtitle && <span style={{ fontSize: "12px", color: "var(--muted)" }}>{subtitle}</span>}
          </div>
          <button
            type="button"
            aria-label="Close drawer"
            onClick={onClose}
            style={{ background: "none", border: "none", color: "var(--muted)", cursor: "pointer" }}
          >
            <X size={18} />
          </button>
        </header>
        <div style={{ padding: "20px", flex: 1, overflowY: "auto" }}>{children}</div>
      </div>
    </div>
  );
}

import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

interface ModalProps {
  isOpen: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  maxWidth?: string;
}

export function Modal({ isOpen, title, subtitle, onClose, children, maxWidth = "640px" }: ModalProps) {
  const modalRef = useRef<HTMLDivElement>(null);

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
      aria-labelledby="modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="command-card" ref={modalRef} style={{ maxWidth, width: "100%", margin: "auto" }}>
        <header className="panel-header" style={{ padding: "16px 20px", borderBottom: "1px solid var(--line)" }}>
          <div>
            <h2 id="modal-title" style={{ fontSize: "16px", fontWeight: 600, margin: 0 }}>
              {title}
            </h2>
            {subtitle && <span style={{ fontSize: "12px", color: "var(--muted)" }}>{subtitle}</span>}
          </div>
          <button
            type="button"
            aria-label="Close dialog"
            onClick={onClose}
            style={{
              background: "none",
              border: "none",
              color: "var(--muted)",
              cursor: "pointer",
              padding: "4px",
              borderRadius: "4px",
            }}
          >
            <X size={18} />
          </button>
        </header>
        <div style={{ padding: "20px" }}>{children}</div>
      </div>
    </div>
  );
}

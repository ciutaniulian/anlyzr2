import { useEffect, useEffectEvent, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useScrollLock } from "../../hooks/useScrollLock";

interface DrawerProps {
  isOpen: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
}

export function Drawer({ isOpen, title, subtitle, onClose, children }: DrawerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const [shouldRender, setShouldRender] = useState(isOpen);
  const [isClosing, setIsClosing] = useState(false);
  const [dragOffset, setDragOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const dragStartRef = useRef<{ x: number; time: number }>({ x: 0, time: 0 });
  const velocityRef = useRef<number>(0);

  useScrollLock(isOpen);

  const closeFromKeyboard = useEffectEvent(() => onClose());

  useEffect(() => {
    if (isOpen) {
      setShouldRender(true);
      setIsClosing(false);
      setDragOffset(0);
      return;
    }
    setIsClosing(true);
    const exitTimer = window.setTimeout(() => {
      setShouldRender(false);
      setIsClosing(false);
    }, 200);
    return () => window.clearTimeout(exitTimer);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !shouldRender) return;

    const dialog = dialogRef.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
    }

    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const focusTimer = window.setTimeout(() => {
      if (!drawerRef.current?.contains(document.activeElement)) {
        const firstFocusable = getFocusableElements(drawerRef.current)[0];
        firstFocusable?.focus();
      }
    }, 20);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeFromKeyboard();
        return;
      }
      if (e.key !== "Tab") return;

      const focusable = getFocusableElements(drawerRef.current);
      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener("keydown", handleKeyDown);
      previousFocus?.focus();
    };
  }, [isOpen, shouldRender]);

  const [settleDuration, setSettleDuration] = useState(240);

  function handlePointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).closest("button, input, textarea, select, a")) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragStartRef.current = { x: e.clientX, time: performance.now() };
    velocityRef.current = 0;
  }

  function handlePointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    if (!isDragging) return;
    const now = performance.now();
    const dt = Math.max(1, now - dragStartRef.current.time);
    const deltaX = e.clientX - dragStartRef.current.x;

    velocityRef.current = deltaX / dt;

    if (deltaX < 0) {
      const overshoot = Math.abs(deltaX);
      const rubberBanded = (overshoot * 480 * 0.55) / (480 + 0.55 * overshoot);
      setDragOffset(-rubberBanded);
    } else {
      setDragOffset(deltaX);
    }
  }

  function handlePointerUp(e: ReactPointerEvent<HTMLDivElement>) {
    if (!isDragging) return;
    setIsDragging(false);
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // Capture may already have been released after pointer cancellation.
    }

    const projectedEndpoint = dragOffset + velocityRef.current * 160;
    if (dragOffset > 120 || projectedEndpoint > 180 || velocityRef.current > 0.4) {
      onClose();
    } else {
      const distance = Math.abs(dragOffset);
      const speed = Math.abs(velocityRef.current);
      const dynamicDuration = Math.min(360, Math.max(140, Math.round(distance / Math.max(0.4, speed * 1.6))));
      setSettleDuration(dynamicDuration);
      setDragOffset(0);
    }
  }

  if (!shouldRender || typeof document === "undefined") return null;

  const drawerNode = (
    // eslint-disable-next-line jsx-a11y/no-redundant-roles
    <dialog
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      className={`modal-backdrop drawer-backdrop ${isClosing ? "is-exiting" : "is-entering"}`}
      aria-labelledby="drawer-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onMouseDown={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
      style={{
        border: "none",
        padding: 0,
        margin: 0,
        width: "100%",
        maxWidth: "100%",
        height: "100%",
        maxHeight: "100%",
        background: "transparent",
      }}
    >
      <div
        ref={drawerRef}
        className={`drawer-panel ${isClosing ? "is-exiting" : "is-entering"}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        style={{
          width: "100%",
          maxWidth: "min(480px, 100vw)",
          height: "100vh",
          backgroundColor: "#ffffff",
          borderRadius: 0,
          display: "flex",
          flexDirection: "column",
          overflowY: "auto",
          boxShadow: "-8px 0 32px rgba(0,0,0,0.18)",
          transform: dragOffset > 0 || dragOffset < 0 ? `translate3d(${dragOffset}px, 0, 0)` : undefined,
          transition: isDragging ? "none" : `transform ${settleDuration}ms cubic-bezier(0.16, 1, 0.3, 1)`,
        }}
      >
        <header className="modal-dialog-header" style={{ userSelect: "none" }}>
          <div>
            <h2 id="drawer-title" style={{ fontSize: "16px", fontWeight: 700, margin: 0 }}>{title}</h2>
            {subtitle && <span style={{ fontSize: "12px", color: "var(--muted)", display: "block", marginTop: "2px" }}>{subtitle}</span>}
          </div>
          <button
            type="button"
            aria-label="Close drawer"
            onClick={onClose}
            className="press-spring"
            style={{
              background: "none",
              border: "none",
              color: "var(--muted)",
              cursor: "pointer",
              padding: "8px",
              minWidth: "36px",
              minHeight: "36px",
              borderRadius: "6px",
              display: "grid",
              placeItems: "center",
            }}
          >
            <X size={18} />
          </button>
        </header>
        <div style={{ padding: "20px", flex: 1, overflowY: "auto" }}>{children}</div>
      </div>
    </dialog>
  );

  return createPortal(drawerNode, document.body);
}

function getFocusableElements(root: HTMLElement | null) {
  if (!root) return [];
  return Array.from(
    root.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ),
  ).filter((element) => !element.hasAttribute("aria-hidden"));
}

import { useEffect, useEffectEvent, useRef, useState, type ReactNode, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useScrollLock } from "../../hooks/useScrollLock";

export interface ModalProps {
  isOpen: boolean;
  title?: string;
  subtitle?: string;
  ariaLabel?: string;
  onClose: () => void;
  children: ReactNode;
  maxWidth?: string;
  triggerOrigin?: { x: number; y: number };
  hideHeader?: boolean;
  closeOnBackdropClick?: boolean;
  headerAction?: ReactNode;
}

export function Modal({
  isOpen,
  title,
  subtitle,
  ariaLabel,
  onClose,
  children,
  maxWidth = "640px",
  triggerOrigin,
  hideHeader = false,
  closeOnBackdropClick = true,
  headerAction,
}: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [shouldRender, setShouldRender] = useState(isOpen);
  const [isClosing, setIsClosing] = useState(false);
  const [computedOrigin, setComputedOrigin] = useState<{ x: string; y: string }>({ x: "center", y: "center" });

  useScrollLock(isOpen);

  const closeFromKeyboard = useEffectEvent(() => onClose());
  const captureOrigin = useEffectEvent(() => {
    if (triggerOrigin) {
      setComputedOrigin({ x: `${triggerOrigin.x}px`, y: `${triggerOrigin.y}px` });
    } else if (document.activeElement instanceof HTMLElement) {
      const rect = document.activeElement.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setComputedOrigin({
          x: `${Math.round(rect.left + rect.width / 2)}px`,
          y: `${Math.round(rect.top + rect.height / 2)}px`,
        });
      }
    }
  });

  useEffect(() => {
    if (isOpen) {
      setShouldRender(true);
      setIsClosing(false);
      captureOrigin();
      return;
    }
    setIsClosing(true);
    const exitTimer = window.setTimeout(() => {
      setShouldRender(false);
      setIsClosing(false);
    }, 180);
    return () => window.clearTimeout(exitTimer);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !shouldRender) return;

    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const dialog = dialogRef.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
    }

    // Auto-focus first focusable element synchronously
    const firstFocusable = getFocusableElements(dialog)[0];
    firstFocusable?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeFromKeyboard();
        return;
      }
      if (e.key !== "Tab") return;

      const focusable = getFocusableElements(dialogRef.current);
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
      window.removeEventListener("keydown", handleKeyDown);
      if (dialog?.open) {
        try {
          dialog.close();
          dialog.setAttribute("open", "");
        } catch {
          // Ignore if dialog is already detached.
        }
      }
      previousFocus?.focus();
    };
  }, [isOpen, shouldRender]);

  if (!shouldRender || typeof document === "undefined") return null;

  const styleObj: CSSProperties & { [key: string]: string | number } = {
    maxWidth: `min(${maxWidth}, calc(100vw - 24px))`,
    width: "100%",
    margin: "auto",
    "--origin-x": computedOrigin.x,
    "--origin-y": computedOrigin.y,
  };

  const modalNode = (
    // eslint-disable-next-line jsx-a11y/no-redundant-roles
    <dialog
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      className={`modal-backdrop ${isClosing ? "is-exiting" : "is-entering"}`}
      aria-labelledby={title ? "modal-title" : undefined}
      aria-label={!title ? (ariaLabel ?? "Dialog window") : undefined}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onMouseDown={(e) => {
        if (closeOnBackdropClick && e.target === dialogRef.current) {
          onClose();
        }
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
        className={`modal-dialog-content ${isClosing ? "is-exiting" : "is-entering"}`}
        style={styleObj}
      >
        {!hideHeader && (
          <header className="modal-dialog-header">
            <div>
              {title && (
                <h2 id="modal-title" style={{ fontSize: "16px", fontWeight: 700, margin: 0 }}>
                  {title}
                </h2>
              )}
              {subtitle && <span style={{ fontSize: "12px", color: "var(--muted)", display: "block", marginTop: "2px" }}>{subtitle}</span>}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              {headerAction}
              <button
                type="button"
                aria-label="Close dialog"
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
            </div>
          </header>
        )}
        <div className="modal-dialog-body">{children}</div>
      </div>
    </dialog>
  );

  return createPortal(modalNode, document.body);
}

export function getFocusableElements(root: HTMLElement | null) {
  if (!root) return [];
  return Array.from(
    root.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ),
  ).filter((element) => !element.hasAttribute("aria-hidden"));
}

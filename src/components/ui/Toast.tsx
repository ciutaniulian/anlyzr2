import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";
import { createPortal } from "react-dom";

export interface ToastMessage {
  id: string;
  type: "success" | "error" | "info";
  message: string;
}

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0 || typeof document === "undefined") return null;

  const node = (
    <div className="toast-container" role="region" aria-label="Notifications" style={{ zIndex: "var(--z-toast, 1100)" }}>
      {toasts.map((toast) => (
        <div key={toast.id} className="toast-item">
          {toast.type === "success" && <CheckCircle2 size={16} className="toast-icon-success" />}
          {toast.type === "info" && <Info size={16} className="toast-icon-info" />}
          {toast.type === "error" && <AlertCircle size={16} className="toast-icon-error" />}
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={() => onDismiss(toast.id)}
            style={{ background: "none", border: "none", color: "inherit", cursor: "pointer", padding: "2px", opacity: 0.7 }}
            aria-label="Close notification"
          >
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );

  return createPortal(node, document.body);
}

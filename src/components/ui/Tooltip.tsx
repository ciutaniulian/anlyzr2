import { HelpCircle, Info } from "lucide-react";
import { useId, useState, type ReactNode } from "react";

export interface TooltipProps {
  content: ReactNode;
  title?: string;
  children?: ReactNode;
  label?: string;
  size?: number;
  icon?: "info" | "help";
}

export function Tooltip({
  content,
  title,
  children,
  label,
  size = 14,
  icon = "info",
}: TooltipProps) {
  const [isVisible, setIsVisible] = useState(false);
  const tooltipId = useId();
  const IconComponent = icon === "help" ? HelpCircle : Info;
  const accessibleLabel = label ?? (title ? `${title}: ${String(content)}` : typeof content === "string" ? content : "More information");

  return (
    <span
      className="tooltip-trigger-wrapper"
      tabIndex={children ? 0 : undefined}
      onMouseEnter={() => setIsVisible(true)}
      onMouseLeave={() => setIsVisible(false)}
      onFocus={() => setIsVisible(true)}
      onBlur={() => setIsVisible(false)}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          setIsVisible(false);
        }
      }}
      aria-describedby={isVisible ? tooltipId : undefined}
    >
      {children}
      {!children && (
        <span
          role="button"
          tabIndex={0}
          className="tooltip-icon-button"
          aria-label={accessibleLabel}
          aria-describedby={isVisible ? tooltipId : undefined}
          onClick={(e) => {
            e.stopPropagation();
            setIsVisible((v) => !v);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.stopPropagation();
              setIsVisible((v) => !v);
            }
          }}
        >
          <IconComponent size={size} />
        </span>
      )}

      {isVisible && (
        <span id={tooltipId} className="tooltip-box" role="tooltip">
          {title && <strong style={{ display: "block", marginBottom: "2px", color: "#ffffff", fontWeight: 700 }}>{title}</strong>}
          {content}
        </span>
      )}
    </span>
  );
}

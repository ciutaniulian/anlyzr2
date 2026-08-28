import { HelpCircle } from "lucide-react";
import { useState, type ReactNode } from "react";

interface TooltipProps {
  content: ReactNode;
  children?: ReactNode;
  label?: string;
}

export function Tooltip({ content, children, label = "More information" }: TooltipProps) {
  const [isVisible, setIsVisible] = useState(false);

  return (
    <span
      className="tooltip-trigger-wrapper"
      onMouseEnter={() => setIsVisible(true)}
      onMouseLeave={() => setIsVisible(false)}
      onFocus={() => setIsVisible(true)}
      onBlur={() => setIsVisible(false)}
    >
      {children}
      <button
        type="button"
        className="tooltip-icon-button"
        aria-label={label}
        onClick={(e) => {
          e.stopPropagation();
          setIsVisible((v) => !v);
        }}
      >
        <HelpCircle size={13} />
      </button>

      {isVisible && (
        <span className="tooltip-box" role="tooltip">
          {content}
        </span>
      )}
    </span>
  );
}

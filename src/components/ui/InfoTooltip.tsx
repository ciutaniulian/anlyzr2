import { Info } from "lucide-react";
import { useState } from "react";

interface InfoTooltipProps {
  content: string;
  title?: string;
  size?: number;
}

export function InfoTooltip({ content, title, size = 14 }: InfoTooltipProps) {
  const [isVisible, setIsVisible] = useState(false);

  return (
    <span
      style={{ position: "relative", display: "inline-flex", alignItems: "center", cursor: "help", margin: "0 4px" }}
      onMouseEnter={() => setIsVisible(true)}
      onMouseLeave={() => setIsVisible(false)}
      onFocus={() => setIsVisible(true)}
      onBlur={() => setIsVisible(false)}
      tabIndex={0}
      role="button"
      aria-label={title ? `${title}: ${content}` : content}
    >
      <Info size={size} style={{ color: "var(--muted, #9ca3af)", opacity: 0.8 }} />
      {isVisible && (
        <span
          role="tooltip"
          style={{
            position: "absolute",
            bottom: "100%",
            left: "50%",
            transform: "translateX(-50%)",
            marginBottom: "6px",
            padding: "8px 12px",
            background: "var(--bg-elevated, #1f2937)",
            color: "var(--fg, #f3f4f6)",
            border: "1px solid var(--border, #374151)",
            borderRadius: "6px",
            fontSize: "12px",
            fontWeight: 400,
            lineHeight: 1.4,
            whiteSpace: "normal",
            width: "max-content",
            maxWidth: "240px",
            boxShadow: "0 10px 15px -3px rgba(0, 0, 0, 0.4)",
            zIndex: 100,
            pointerEvents: "none",
          }}
        >
          {title && <strong style={{ display: "block", marginBottom: "2px", color: "var(--fg)" }}>{title}</strong>}
          {content}
        </span>
      )}
    </span>
  );
}

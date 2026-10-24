import React from "react";
import { Modal } from "./Modal";

interface KeyboardShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface ShortcutItem {
  keys: string[];
  description: string;
  category: "Navigation" | "Global";
}

const SHORTCUTS: ShortcutItem[] = [
  { keys: ["⌘", "K"], description: "Open Command Palette / Search Projects", category: "Global" },
  { keys: ["E"], description: "Quick Capture Evidence & Quotes", category: "Global" },
  { keys: ["?"], description: "Show Keyboard Shortcuts Cheat Sheet", category: "Global" },
  { keys: ["Esc"], description: "Close Active Modal or Drawer", category: "Global" },
  { keys: ["⌘", "1"], description: "Stage 1: Overview & Strategy", category: "Navigation" },
  { keys: ["⌘", "2"], description: "Stage 2: Evidence & Market Discovery", category: "Navigation" },
  { keys: ["⌘", "3"], description: "Stage 3: Validation & Experiments", category: "Navigation" },
  { keys: ["⌘", "4"], description: "Stage 4: Verdict & Dossier", category: "Navigation" },
  { keys: ["⌘", "5"], description: "Direct Jump: Hypothesis Branches", category: "Navigation" },
  { keys: ["⌘", "6"], description: "Direct Jump: Automated Diagnosis", category: "Navigation" },
  { keys: ["⌘", "7"], description: "Direct Jump: Audit History", category: "Navigation" },
  { keys: ["⌘", "8"], description: "Direct Jump: Validation Board", category: "Navigation" },
  { keys: ["⌘", "9"], description: "Direct Jump: Validation Dossier", category: "Navigation" },
];

export const KeyboardShortcutsModal: React.FC<KeyboardShortcutsModalProps> = ({ isOpen, onClose }) => {
  const categories = ["Global", "Navigation"] as const;
  const isMac = typeof navigator !== "undefined" && /(Mac|iPhone|iPod|iPad)/i.test(navigator.userAgent);
  const modKey = isMac ? "⌘" : "Ctrl";

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Keyboard Shortcuts"
      subtitle="Speed up your validation workflow"
      maxWidth="560px"
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "20px", padding: "4px 0" }}>
        {categories.map((category) => (
          <div key={category}>
            <h4
              style={{
                fontSize: "11px",
                fontWeight: 700,
                textTransform: "uppercase",
                letterSpacing: "0.6px",
                color: "var(--muted, #86868b)",
                marginBottom: "10px",
              }}
            >
              {category}
            </h4>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "8px",
                background: "var(--surface-subtle, #f5f5f7)",
                borderRadius: "10px",
                padding: "8px 12px",
                border: "1px solid var(--line, #e5e5ea)",
              }}
            >
              {SHORTCUTS.filter((s) => s.category === category).map((item, idx) => (
                <div
                  key={idx}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "4px 0",
                    borderBottom:
                      idx < SHORTCUTS.filter((s) => s.category === category).length - 1
                        ? "1px solid rgba(0,0,0,0.05)"
                        : "none",
                  }}
                >
                  <span style={{ fontSize: "13px", color: "var(--ink, #1d1d1f)", fontWeight: 500 }}>
                    {item.description}
                  </span>
                  <div style={{ display: "flex", gap: "4px" }}>
                    {item.keys.map((k, kIdx) => {
                      const displayKey = k === "⌘" ? modKey : k;
                      return (
                      <kbd
                        key={kIdx}
                        style={{
                          display: "inline-grid",
                          placeItems: "center",
                          minWidth: "22px",
                          padding: "2px 6px",
                          fontSize: "12px",
                          fontWeight: 600,
                          fontFamily: "var(--font-mono, monospace)",
                          background: "#ffffff",
                          border: "1px solid #d2d2d7",
                          borderRadius: "4px",
                          boxShadow: "0 1px 2px rgba(0,0,0,0.06)",
                          color: "#1d1d1f",
                        }}
                      >
                        {displayKey}
                      </kbd>
                    );})}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Modal>
  );
};

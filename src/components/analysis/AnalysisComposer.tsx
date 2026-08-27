import { AlertTriangle, ArrowRight, Crown, Database, FileText, Globe2, Loader2, Paperclip, Sparkles, X } from "lucide-react";
import { useState } from "react";
import type { AnalysisDraft, AttachedFile, ResearchFocusMode } from "../../types/analysis";
import { Button } from "../ui/Button";

interface AnalysisComposerProps {
  isRunning: boolean;
  error: string | null;
  userTier?: "free" | "pro" | "enterprise";
  onSubmit: (draft: AnalysisDraft) => void;
  onRequireUpgrade?: () => void;
}

const PRESET_PROMPTS = [
  {
    label: "Healthcare AI Copilot",
    idea: "AI compliance copilot for independent healthcare clinics",
    market: "Independent US clinics with 5-40 employees",
    focusMode: "general" as ResearchFocusMode,
  },
  {
    label: "Fintech Ledger Reconciliation",
    idea: "Automated ACH payment reconciliation for corporate finance teams",
    market: "Mid-market B2B finance platforms",
    focusMode: "pricing" as ResearchFocusMode,
  },
  {
    label: "SaaS Dev Tools Analytics",
    idea: "API observability & usage billing analytics for SaaS platforms",
    market: "Developer tooling & cloud API startups",
    focusMode: "competitors" as ResearchFocusMode,
  },
];

export function AnalysisComposer({ isRunning, error, userTier = "free", onSubmit, onRequireUpgrade }: AnalysisComposerProps) {
  const [idea, setIdea] = useState("AI compliance copilot for independent healthcare clinics");
  const [market, setMarket] = useState("Independent US clinics with 5-40 employees");
  const [focusMode, setFocusMode] = useState<ResearchFocusMode>("general");
  const [attachedFiles, setAttachedFiles] = useState<AttachedFile[]>([]);
  const disabled = isRunning || idea.trim().length < 8 || market.trim().length < 4;

  function handleSelectFocus(mode: ResearchFocusMode) {
    if (mode !== "general" && userTier === "free") {
      onRequireUpgrade?.();
      return;
    }
    setFocusMode(mode);
  }

  function handleAddMockFile() {
    if (userTier === "free" && attachedFiles.length >= 1) {
      onRequireUpgrade?.();
      return;
    }
    const sampleFiles: AttachedFile[] = [
      { id: `file-${Date.now()}-1`, name: "clinic-pitch-deck.pdf", size: "2.4 MB", type: "PDF Pitch Deck" },
      { id: `file-${Date.now()}-2`, name: "competitor-pricing-matrix.xlsx", size: "1.1 MB", type: "Spreadsheet" },
      { id: `file-${Date.now()}-3`, name: "customer-interview-notes.txt", size: "480 KB", type: "Discovery Notes" },
    ];
    const fileToAdd = sampleFiles[attachedFiles.length % sampleFiles.length];
    setAttachedFiles((prev) => [...prev, fileToAdd]);
  }

  function handleRemoveFile(id: string) {
    setAttachedFiles((prev) => prev.filter((f) => f.id !== id));
  }

  return (
    <div className="composer-container">
      <form
        className="composer"
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit({ idea, market, focusMode, attachedFiles });
        }}
      >
        <div className="composer-toolbar" aria-label="Analysis scope">
          <span><Globe2 size={14} /> Market scan active</span>
          <span><Database size={14} /> Competitor corpus (117 nodes)</span>

          {/* Research Focus Selector */}
          <div className="focus-mode-selector">
            <span className="focus-label">Research Focus:</span>
            <select
              value={focusMode}
              onChange={(e) => handleSelectFocus(e.target.value as ResearchFocusMode)}
              className="focus-select"
            >
              <option value="general">General Validation</option>
              <option value="competitors">Competitor Deep-Dive {userTier === "free" ? "[PRO]" : ""}</option>
              <option value="pricing">Pricing & Margin Strategy {userTier === "free" ? "[PRO]" : ""}</option>
              <option value="compliance">Risk & Compliance Stress-Test {userTier === "free" ? "[PRO]" : ""}</option>
            </select>
          </div>

          {/* Attach Pitch Deck Button */}
          <button
            type="button"
            className="attach-file-btn"
            onClick={handleAddMockFile}
            title="Attach pitch deck PDF or discovery notes"
          >
            <Paperclip size={13} /> Attach Pitch Deck / Notes
          </button>
        </div>

        {/* Attached Files Chips Bar */}
        {attachedFiles.length > 0 && (
          <div className="attached-files-bar">
            {attachedFiles.map((file) => (
              <div className="file-chip" key={file.id}>
                <FileText size={13} />
                <span>{file.name} ({file.size})</span>
                <button type="button" onClick={() => handleRemoveFile(file.id)} aria-label="Remove attached file">
                  <X size={12} />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="composer-fields">
          <label className="field-idea">
            <span>What business idea do you want to validate?</span>
            <textarea
              aria-label="Business idea"
              placeholder="e.g. An AI assistant that manages compliance policies and audit packets for dental clinics..."
              value={idea}
              onChange={(event) => setIdea(event.target.value)}
              rows={2}
            />
          </label>
          <label className="field-market">
            <span>Target market / customer segment</span>
            <input
              aria-label="Target market"
              placeholder="e.g. US medical practices with 5-50 staff"
              value={market}
              onChange={(event) => setMarket(event.target.value)}
            />
          </label>
        </div>

        <div className="composer-actions">
          {error && (
            <p className="composer-error">
              <AlertTriangle size={14} />
              {error}
            </p>
          )}
          <span style={{ fontSize: "12px", color: "var(--muted)", marginRight: "8px" }}>
            Press <kbd style={{ padding: "1px 5px", border: "1px solid var(--line)", borderRadius: "4px" }}>⌘+Enter</kbd> to submit
          </span>
          <Button
            variant="primary"
            disabled={disabled}
            className="run-brief-btn"
            icon={isRunning ? <Loader2 className="spin" size={16} /> : <ArrowRight size={16} />}
          >
            {isRunning ? "Generating Report..." : "Validate Idea"}
          </Button>
        </div>
      </form>

      <div className="preset-chips">
        <span className="chips-label">Or try a sample validation prompt:</span>
        <div className="chips-list">
          {PRESET_PROMPTS.map((preset) => (
            <button
              type="button"
              key={preset.label}
              className="preset-chip"
              onClick={() => {
                setIdea(preset.idea);
                setMarket(preset.market);
                setFocusMode(preset.focusMode);
              }}
            >
              <Sparkles size={12} /> {preset.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}



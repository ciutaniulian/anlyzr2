import { Check, Database, RefreshCw, Save, Settings, ShieldAlert, Sliders } from "lucide-react";
import { useState } from "react";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Panel } from "../ui/Panel";

interface SettingsViewProps {
  onResetMockData: () => void;
}

export function SettingsView({ onResetMockData }: SettingsViewProps) {
  const [confidenceThreshold, setConfidenceThreshold] = useState(70);
  const [evidenceStrictness, setEvidenceStrictness] = useState<"strict" | "balanced" | "exploratory">("balanced");
  const [exportFormat, setExportFormat] = useState<"markdown" | "json" | "brief">("markdown");
  const [saved, setSaved] = useState(false);

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  return (
    <div className="view-container settings-view" key="settings-view">
      <header className="view-header">
        <div>
          <Badge tone="blue">Workspace Preferences</Badge>
          <h1>Settings & Research Parameters</h1>
          <p>Configure synthetic evidence thresholds, validation parameters, and export defaults.</p>
        </div>
      </header>

      <form onSubmit={handleSave} className="settings-form">
        <Panel title="Validation Engine Controls" meta={<Sliders size={16} />}>
          <div className="settings-section">
            <div className="setting-row">
              <div>
                <strong>Minimum Confidence Threshold ({confidenceThreshold}%)</strong>
                <p>Flag validation reports with confidence ratings below this percentage.</p>
              </div>
              <input
                type="range"
                min={50}
                max={90}
                step={5}
                value={confidenceThreshold}
                onChange={(e) => setConfidenceThreshold(Number(e.target.value))}
              />
            </div>

            <div className="setting-row">
              <div>
                <strong>Evidence Rigor Standard</strong>
                <p>Set strictness for source verification and competitor overlap scoring.</p>
              </div>
              <div className="setting-pills">
                {(["strict", "balanced", "exploratory"] as const).map((mode) => (
                  <button
                    type="button"
                    key={mode}
                    className={`filter-pill ${evidenceStrictness === mode ? "is-active" : ""}`}
                    onClick={() => setEvidenceStrictness(mode)}
                  >
                    {mode.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>

            <div className="setting-row">
              <div>
                <strong>Default Export Format</strong>
                <p>Default format when downloading brief outputs.</p>
              </div>
              <select
                value={exportFormat}
                onChange={(e) => setExportFormat(e.target.value as any)}
                className="settings-select"
              >
                <option value="markdown">Markdown (.md)</option>
                <option value="json">JSON Raw Document</option>
                <option value="brief">Executive PDF Preview</option>
              </select>
            </div>
          </div>
        </Panel>

        <Panel title="Mock Service & State Management" meta={<Database size={16} />}>
          <div className="settings-section">
            <div className="setting-row danger-zone">
              <div>
                <strong>Reset Workspace Mock State</strong>
                <p>Restore default mock analyses and clear custom SWOT signals.</p>
              </div>
              <Button
                variant="secondary"
                type="button"
                icon={<RefreshCw size={14} />}
                onClick={() => {
                  if (confirm("Reset workspace to initial mock analyses?")) {
                    onResetMockData();
                  }
                }}
              >
                Reset Cache
              </Button>
            </div>
          </div>
        </Panel>

        <div className="settings-footer">
          <Button variant="primary" type="submit" icon={saved ? <Check size={16} /> : <Save size={16} />}>
            {saved ? "Settings Saved!" : "Save Preferences"}
          </Button>
        </div>
      </form>
    </div>
  );
}

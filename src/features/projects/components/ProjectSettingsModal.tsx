import { AlertTriangle, Archive, RefreshCw, Trash2 } from "lucide-react";
import { useState } from "react";
import type { AnalysisGoal, BusinessProject } from "../../../domain/project";
import type { UpdateProjectPayload } from "../../../services/contracts";
import { Modal } from "../../../components/ui/Modal";

interface ProjectSettingsModalProps {
  isOpen: boolean;
  project: BusinessProject;
  isWorking?: boolean;
  onClose: () => void;
  onUpdate: (payload: UpdateProjectPayload) => Promise<void>;
  onArchive?: () => Promise<void>;
  onRestore?: () => Promise<void>;
  onDelete?: () => Promise<void>;
  onNotice?: (msg: string) => void;
}

export function ProjectSettingsModal({
  isOpen,
  project,
  isWorking = false,
  onClose,
  onUpdate,
  onArchive,
  onRestore,
  onDelete,
  onNotice,
}: ProjectSettingsModalProps) {
  const [name, setName] = useState(project.name);
  const [originalIdea, setOriginalIdea] = useState(project.originalIdea);
  const [targetCustomer, setTargetCustomer] = useState(project.targetCustomer);
  const [description, setDescription] = useState(project.analysisContext?.subjectDescription || project.originalIdea);
  const [website, setWebsite] = useState(project.analysisContext?.website || "");
  const [geography, setGeography] = useState(project.analysisContext?.geography || "");
  const [primaryGoal, setPrimaryGoal] = useState<AnalysisGoal>(project.analysisContext?.primaryGoal || "VALIDATE_DEMAND");
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !targetCustomer.trim()) return;

    await onUpdate({
      name: name.trim(),
      originalIdea: originalIdea.trim(),
      targetCustomer: targetCustomer.trim(),
      analysisContext: project.analysisContext?.subjectType === "EXISTING_BUSINESS" ? {
        subjectDescription: description.trim() || project.originalIdea,
        website: website.trim() || undefined,
        geography: geography.trim() || undefined,
        primaryGoal,
      } : undefined,
    });
    onNotice?.("Project settings saved.");
    onClose();
  }

  async function handleArchiveToggle() {
    if (project.isArchived) {
      await onRestore?.();
      onNotice?.("Project restored from archive.");
    } else {
      await onArchive?.();
      onNotice?.("Project moved to archive.");
    }
    onClose();
  }

  async function handleDeleteConfirm() {
    await onDelete?.();
    onNotice?.("Project permanently deleted.");
  }

  return (
    <Modal
      isOpen={isOpen}
      title="Project settings & lifecycle"
      subtitle="Manage project metadata, stage status, and workspace retention."
      onClose={onClose}
      maxWidth="580px"
    >
      <form onSubmit={handleSaveSettings} className="form-grid">
        <label>
          <span>Project Name</span>
          <input
            required
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. AI invoice reconciliation for contractors"
          />
        </label>

        {project.analysisContext?.subjectType === "EXISTING_BUSINESS" && <>
          <p style={{ margin: 0, fontSize: "12.5px", color: "var(--muted)" }}>Business context is user-provided. Any public research remains separately labeled as externally retrieved.</p>
          <label><span>Business description</span><textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} /></label>
          <label><span>Website</span><input type="url" value={website} onChange={(e) => setWebsite(e.target.value)} /></label>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
            <label><span>Geography</span><input value={geography} onChange={(e) => setGeography(e.target.value)} /></label>
            <label><span>Primary goal</span><select value={primaryGoal} onChange={(e) => setPrimaryGoal(e.target.value as AnalysisGoal)}>{[["FIND_GROWTH_OPPORTUNITIES", "Find growth"], ["ENTER_NEW_MARKET", "Enter market"], ["LAUNCH_NEW_PRODUCT", "Launch product"], ["VALIDATE_DEMAND", "Validate demand"], ["ANALYZE_POSITIONING", "Positioning"], ["ANALYZE_COMPETITION", "Competition"], ["OTHER", "Other"]].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          </div>
        </>}

        <label>
          <span>Original Business Idea</span>
          <textarea
            required
            rows={3}
            value={originalIdea}
            onChange={(e) => setOriginalIdea(e.target.value)}
            placeholder="e.g. Automate invoice matching for subcontractor AP teams."
          />
        </label>

        <label>
          <span>Target Customer</span>
          <input
            required
            type="text"
            value={targetCustomer}
            onChange={(e) => setTargetCustomer(e.target.value)}
            placeholder="e.g. Construction controllers"
          />
        </label>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingTop: "8px", borderTop: "1px solid var(--line)" }}>
          <button type="submit" className="primary-action" disabled={isWorking}>
            {isWorking ? "Saving..." : "Save changes"}
          </button>
        </div>
      </form>

      {/* Lifecycle Actions */}
      {onArchive && onRestore && onDelete && <div style={{ marginTop: "24px", paddingTop: "20px", borderTop: "1px solid var(--line)", display: "flex", flexDirection: "column", gap: "16px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <strong style={{ fontSize: "14px", display: "block" }}>
              {project.isArchived ? "Restore project" : "Archive project"}
            </strong>
            <span style={{ fontSize: "12.5px", color: "var(--muted)" }}>
              {project.isArchived
                ? "Return this project to active validation loops."
                : "Archive this project to freeze experiment runs without losing history."}
            </span>
          </div>
          <button
            type="button"
            onClick={() => void handleArchiveToggle()}
            disabled={isWorking}
            style={{ fontSize: "12.5px", padding: "6px 14px", display: "inline-flex", alignItems: "center", gap: "6px" }}
          >
            {project.isArchived ? <RefreshCw size={14} /> : <Archive size={14} />}
            {project.isArchived ? "Restore" : "Archive"}
          </button>
        </div>

        {/* Danger Zone: Delete Project */}
        <div style={{ background: "rgba(255, 59, 48, 0.06)", padding: "14px 16px", borderRadius: "10px", border: "1px solid rgba(255, 59, 48, 0.2)" }}>
          {showDeleteConfirm ? (
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", color: "var(--bad)", marginBottom: "8px" }}>
                <AlertTriangle size={18} />
                <strong style={{ fontSize: "13.5px" }}>Are you absolutely sure?</strong>
              </div>
              <p style={{ fontSize: "12.5px", color: "var(--muted)", margin: "0 0 12px 0" }}>
                This will permanently delete "{project.name}", including all hypotheses, evidence, experiments, and branch history.
              </p>
              <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end" }}>
                <button type="button" onClick={() => setShowDeleteConfirm(false)} style={{ fontSize: "12px" }}>
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeleteConfirm()}
                  disabled={isWorking}
                  style={{
                    background: "var(--bad)",
                    color: "#ffffff",
                    border: "none",
                    borderRadius: "6px",
                    padding: "6px 14px",
                    fontSize: "12px",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  Confirm Delete
                </button>
              </div>
            </div>
          ) : (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <strong style={{ fontSize: "13.5px", color: "var(--bad)" }}>Delete project</strong>
                <span style={{ fontSize: "12px", color: "var(--muted)", display: "block" }}>
                  Permanently remove this project from mock state.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(true)}
                style={{
                  background: "transparent",
                  color: "var(--bad)",
                  border: "1px solid var(--bad)",
                  padding: "6px 12px",
                  borderRadius: "6px",
                  fontSize: "12px",
                  fontWeight: 600,
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "4px",
                }}
              >
                <Trash2 size={13} /> Delete
              </button>
            </div>
          )}
        </div>
      </div>}
    </Modal>
  );
}

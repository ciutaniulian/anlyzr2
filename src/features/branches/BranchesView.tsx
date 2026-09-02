import { Edit2, GitBranch, Pause, Play, Sparkles, XCircle } from "lucide-react";
import { useState } from "react";
import type { Branch, BusinessProject } from "../../domain/project";
import type { CreateBranchPayload, UpdateBranchPayload } from "../../services/contracts";
import { Modal } from "../../components/ui/Modal";
import { Button } from "../../components/ui/Button";

interface BranchesViewProps {
  project: BusinessProject;
  isWorking: boolean;
  onCreateBranch: (projectId: string, payload?: CreateBranchPayload) => Promise<BusinessProject>;
  onUpdateBranch?: (projectId: string, branchId: string, payload: UpdateBranchPayload) => Promise<BusinessProject>;
  onUpdateBranchStatus?: (
    projectId: string,
    branchId: string,
    status: "active" | "testing" | "promoted" | "rejected" | "paused"
  ) => Promise<BusinessProject>;
  onPromoteBranch?: (projectId: string, branchId: string) => Promise<BusinessProject>;
  onNotice: (message: string) => void;
}

export function BranchesView({
  project,
  isWorking,
  onCreateBranch,
  onUpdateBranch,
  onUpdateBranchStatus,
  onPromoteBranch,
  onNotice,
}: BranchesViewProps) {
  const [isCompareOpen, setIsCompareOpen] = useState(false);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingBranch, setEditingBranch] = useState<Branch | null>(null);

  // Form State
  const [branchName, setBranchName] = useState("");
  const [parentBranchId, setParentBranchId] = useState<string>(project.branches[0]?.id ?? "");
  const [pivotReason, setPivotReason] = useState("");
  const [assumptionsChangedText, setAssumptionsChangedText] = useState("");
  const [changedTargetCustomer, setChangedTargetCustomer] = useState("");
  const [changedValueProp, setChangedValueProp] = useState("");
  const [unresolvedQuestion, setUnresolvedQuestion] = useState("");
  const [intendedExperiment, setIntendedExperiment] = useState("");

  const [leftBranchId, setLeftBranchId] = useState<string>(project.branches[0]?.id ?? "");
  const [rightBranchId, setRightBranchId] = useState<string>(
    project.branches.length > 1 ? project.branches[1].id : project.branches[0]?.id ?? ""
  );

  const leftBranch = project.branches.find((b) => b.id === leftBranchId) ?? project.branches[0];
  const rightBranch = project.branches.find((b) => b.id === rightBranchId) ?? project.branches[project.branches.length - 1];

  function openCreateModal() {
    setEditingBranch(null);
    setBranchName("");
    setParentBranchId(project.branches[0]?.id ?? "");
    setPivotReason("");
    setAssumptionsChangedText("");
    setChangedTargetCustomer("");
    setChangedValueProp("");
    setUnresolvedQuestion("");
    setIntendedExperiment("");
    setIsCreateOpen(true);
  }

  function openEditModal(branch: Branch) {
    setEditingBranch(branch);
    setBranchName(branch.name);
    setParentBranchId(branch.parentBranchId ?? "");
    setPivotReason(branch.reason);
    setAssumptionsChangedText(branch.assumptionsChanged.join(", "));
    setChangedTargetCustomer(branch.changedTargetCustomer ?? "");
    setChangedValueProp(branch.changedValueProposition ?? "");
    setUnresolvedQuestion(branch.unresolvedQuestion ?? "");
    setIntendedExperiment(branch.intendedExperiment ?? "");
    setIsCreateOpen(true);
  }

  async function handleBranchFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!branchName.trim() || !pivotReason.trim()) return;

    const changes = assumptionsChangedText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    if (editingBranch && onUpdateBranch) {
      await onUpdateBranch(project.id, editingBranch.id, {
        name: branchName.trim(),
        reason: pivotReason.trim(),
        assumptionsChanged: changes.length > 0 ? changes : editingBranch.assumptionsChanged,
        changedTargetCustomer: changedTargetCustomer.trim() || undefined,
        changedValueProposition: changedValueProp.trim() || undefined,
        unresolvedQuestion: unresolvedQuestion.trim() || undefined,
        intendedExperiment: intendedExperiment.trim() || undefined,
      });
      onNotice("Branch details updated.");
    } else {
      await onCreateBranch(project.id, {
        name: branchName.trim(),
        parentBranchId: parentBranchId || undefined,
        reason: pivotReason.trim(),
        assumptionsChanged: changes.length > 0 ? changes : ["Target customer", "Positioning"],
        changedTargetCustomer: changedTargetCustomer.trim() || undefined,
        changedValueProposition: changedValueProp.trim() || undefined,
        unresolvedQuestion: unresolvedQuestion.trim() || undefined,
        intendedExperiment: intendedExperiment.trim() || undefined,
      });
      onNotice("New hypothesis branch created for comparison.");
    }

    setIsCreateOpen(false);
  }

  return (
    <div className="workspace-stack" style={{ gap: "20px" }}>
      <section className="panel" style={{ borderRadius: "14px" }}>
        <header className="panel-header" style={{ padding: "18px 24px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <h2 style={{ margin: 0, fontSize: "16px", fontWeight: 700 }}>
              Hypothesis branches
            </h2>
            <span style={{ fontSize: "12px", color: "var(--muted)" }}>{project.branches.length} branches tracked</span>
          </div>
          <div style={{ display: "flex", gap: "8px" }}>
            {project.branches.length > 1 && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => setIsCompareOpen(true)}
                style={{ fontSize: "12px", padding: "6px 12px" }}
              >
                Compare branches
              </Button>
            )}
            <Button
              type="button"
              variant="primary"
              disabled={isWorking}
              icon={<GitBranch size={14} />}
              style={{ fontSize: "12px" }}
              onClick={openCreateModal}
            >
              New branch
            </Button>
          </div>
        </header>

        <div className="branch-tree" style={{ padding: "20px 24px", display: "flex", flexDirection: "column", gap: "14px" }}>
          {project.branches.length === 0 && (
            <p className="empty-inline">No branches created yet. Create a branch to explore alternate ICPs or positioning.</p>
          )}

          {project.branches.map((branch) => {
            const isPromoted = branch.status === "promoted";
            const isRejected = branch.status === "rejected";
            const isPaused = branch.status === "paused";
            const parentBranch = project.branches.find((b) => b.id === branch.parentBranchId);

            return (
              <article
                className="branch-node"
                key={branch.id}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "12px",
                  padding: "16px 20px",
                  background: isPromoted ? "var(--surface-subtle)" : "var(--surface)",
                  border: isPromoted ? "1.5px solid var(--accent)" : "1px solid var(--line)",
                  borderRadius: "12px",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "14px", flexWrap: "wrap" }}>
                  <div style={{ display: "flex", alignItems: "flex-start", gap: "12px", flex: 1, minWidth: "260px" }}>
                    <div
                      style={{
                        width: "36px",
                        height: "36px",
                        borderRadius: "10px",
                        background: isPromoted ? "var(--accent)" : "var(--accent-soft)",
                        color: isPromoted ? "#ffffff" : "var(--accent)",
                        display: "grid",
                        placeItems: "center",
                        flexShrink: 0,
                      }}
                    >
                      <GitBranch size={18} />
                    </div>

                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                        <strong style={{ fontSize: "15px", color: "var(--ink)" }}>{branch.name}</strong>
                        {parentBranch && (
                          <span style={{ fontSize: "11px", color: "var(--muted)" }}>
                            (branched from {parentBranch.name})
                          </span>
                        )}
                        <span
                          className={`status status-${
                            isRejected ? "weak" : isPromoted ? "strong" : isPaused ? "unknown" : "promising"
                          }`}
                          style={{ fontSize: "11px", padding: "2px 8px" }}
                        >
                          {branch.status}
                        </span>
                      </div>

                      <p style={{ margin: "4px 0 6px 0", fontSize: "13px", color: "var(--muted)", lineHeight: 1.45 }}>
                        <strong>Rationale:</strong> {branch.reason}
                      </p>

                      {branch.changedTargetCustomer && (
                        <p style={{ margin: "2px 0", fontSize: "12.5px", color: "var(--ink)" }}>
                          <strong>Target:</strong> {branch.changedTargetCustomer}
                        </p>
                      )}

                      {branch.changedValueProposition && (
                        <p style={{ margin: "2px 0", fontSize: "12.5px", color: "var(--ink)" }}>
                          <strong>Value Prop:</strong> {branch.changedValueProposition}
                        </p>
                      )}

                      {branch.unresolvedQuestion && (
                        <p style={{ margin: "2px 0", fontSize: "12px", color: "var(--muted)" }}>
                          <strong>Unknown:</strong> {branch.unresolvedQuestion}
                        </p>
                      )}

                      {branch.intendedExperiment && (
                        <p style={{ margin: "2px 0", fontSize: "12px", color: "var(--accent)" }}>
                          <strong>Intended test:</strong> {branch.intendedExperiment}
                        </p>
                      )}

                      <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginTop: "8px" }}>
                        {branch.assumptionsChanged.map((change) => (
                          <span key={change} className="chip" style={{ fontSize: "10.5px", padding: "2px 7px" }}>
                            {change}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Right Status & Actions Column */}
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "8px" }}>
                    <span
                      style={{
                        fontSize: "12px",
                        fontWeight: 700,
                        background: "rgba(0, 113, 227, 0.08)",
                        color: "var(--accent)",
                        border: "1px solid rgba(0, 113, 227, 0.18)",
                        padding: "3px 10px",
                        borderRadius: "980px",
                        letterSpacing: "0.01em",
                      }}
                    >
                      {branch.confidence}% confidence
                    </span>

                    <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", justifyContent: "flex-end", alignItems: "center" }}>
                      {!isPromoted && onPromoteBranch && (
                        <Button
                          type="button"
                          variant="primary"
                          icon={<Sparkles size={13} />}
                          style={{ fontSize: "12px", padding: "0 12px", minHeight: "32px" }}
                          onClick={() => void onPromoteBranch(project.id, branch.id).then(() => onNotice(`Promoted "${branch.name}" to active direction.`))}
                        >
                          Promote
                        </Button>
                      )}

                      {onUpdateBranchStatus && (
                        <>
                          {isPaused ? (
                            <Button
                              type="button"
                              variant="secondary"
                              icon={<Play size={12} />}
                              style={{ fontSize: "12px", padding: "0 12px", minHeight: "32px" }}
                              onClick={() => void onUpdateBranchStatus(project.id, branch.id, "testing").then(() => onNotice("Branch resumed."))}
                            >
                              Resume
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              variant="secondary"
                              icon={<Pause size={12} />}
                              style={{ fontSize: "12px", padding: "0 12px", minHeight: "32px" }}
                              onClick={() => void onUpdateBranchStatus(project.id, branch.id, "paused").then(() => onNotice("Branch paused."))}
                            >
                              Pause
                            </Button>
                          )}

                          {!isRejected && (
                            <Button
                              type="button"
                              variant="danger"
                              icon={<XCircle size={12} />}
                              style={{ fontSize: "12px", padding: "0 12px", minHeight: "32px" }}
                              onClick={() => void onUpdateBranchStatus(project.id, branch.id, "rejected").then(() => onNotice("Branch marked rejected (history preserved)."))}
                            >
                              Reject
                            </Button>
                          )}
                        </>
                      )}

                      <Button
                        type="button"
                        variant="secondary"
                        icon={<Edit2 size={12} />}
                        style={{ fontSize: "12px", padding: "0 12px", minHeight: "32px" }}
                        onClick={() => openEditModal(branch)}
                      >
                        Edit
                      </Button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Create / Edit Branch Modal */}
      {isCreateOpen && (
        <Modal
          isOpen={isCreateOpen}
          title={editingBranch ? "Edit hypothesis branch" : "Create hypothesis branch"}
          subtitle="Formulate a pivot, narrower ICP, or alternate angle to compare against baseline."
          onClose={() => setIsCreateOpen(false)}
          maxWidth="640px"
        >
          <form onSubmit={handleBranchFormSubmit} className="form-grid">
            <label>
              <span>Branch Name</span>
              <input
                required
                value={branchName}
                onChange={(e) => setBranchName(e.target.value)}
                placeholder="e.g. Mid-Market CFO Positioning"
              />
            </label>

            {!editingBranch && (
              <label>
                <span>Parent Branch</span>
                <select value={parentBranchId} onChange={(e) => setParentBranchId(e.target.value)}>
                  {project.branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.status})
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label>
              <span>Pivot Rationale / Reason</span>
              <textarea
                required
                rows={2}
                value={pivotReason}
                onChange={(e) => setPivotReason(e.target.value)}
                placeholder="Why test this new direction? e.g. Initial responses indicated stronger urgency among finance leads."
              />
            </label>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
              <label>
                <span>Changed Target Customer (optional)</span>
                <input
                  value={changedTargetCustomer}
                  onChange={(e) => setChangedTargetCustomer(e.target.value)}
                  placeholder="e.g. Construction CFOs"
                />
              </label>

              <label>
                <span>Changed Value Proposition (optional)</span>
                <input
                  value={changedValueProp}
                  onChange={(e) => setChangedValueProp(e.target.value)}
                  placeholder="e.g. Real-time lien waiver reconciliation"
                />
              </label>
            </div>

            <label>
              <span>Assumptions Changed (comma separated)</span>
              <input
                value={assumptionsChangedText}
                onChange={(e) => setAssumptionsChangedText(e.target.value)}
                placeholder="Target customer, Pricing, Value proposition"
              />
            </label>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
              <label>
                <span>Unresolved Question (optional)</span>
                <input
                  value={unresolvedQuestion}
                  onChange={(e) => setUnresolvedQuestion(e.target.value)}
                  placeholder="e.g. Can this convert without ERP integration?"
                />
              </label>

              <label>
                <span>Intended Experiment (optional)</span>
                <input
                  value={intendedExperiment}
                  onChange={(e) => setIntendedExperiment(e.target.value)}
                  placeholder="e.g. 15-company batch outreach"
                />
              </label>
            </div>

            <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", marginTop: "12px" }}>
              <Button type="button" variant="secondary" onClick={() => setIsCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={isWorking}>
                {isWorking ? "Saving..." : editingBranch ? "Save changes" : "Create Branch"}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Side-by-side comparison modal */}
      {isCompareOpen && (
        <Modal
          isOpen={isCompareOpen}
          title="Compare branches"
          subtitle="Select two branches to compare strategic differences and validation scores."
          onClose={() => setIsCompareOpen(false)}
          maxWidth="880px"
        >
          <div style={{ display: "grid", gridTemplateColumns: "140px 1fr 1fr", gap: "12px", marginBottom: "16px", alignItems: "center" }}>
            <span style={{ fontSize: "12px", fontWeight: 700, color: "var(--muted)" }}>BRANCHES</span>
            <select value={leftBranchId} onChange={(e) => setLeftBranchId(e.target.value)} style={{ padding: "6px 10px", borderRadius: "6px", fontSize: "12px", fontWeight: 600 }}>
              {project.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  Branch A: {b.name}
                </option>
              ))}
            </select>
            <select value={rightBranchId} onChange={(e) => setRightBranchId(e.target.value)} style={{ padding: "6px 10px", borderRadius: "6px", fontSize: "12px", fontWeight: 600 }}>
              {project.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  Branch B: {b.name}
                </option>
              ))}
            </select>
          </div>

          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px" }}>
              <thead>
                <tr style={{ borderBottom: "2px solid var(--line)", textAlign: "left" }}>
                  <th style={{ padding: "12px 10px", width: "140px", color: "var(--muted)", textTransform: "uppercase", fontSize: "11px" }}>Dimension</th>
                  <th style={{ padding: "12px 10px", width: "320px", color: "var(--ink)", fontSize: "13px", fontWeight: 700 }}>{leftBranch?.name ?? "Branch A"}</th>
                  <th style={{ padding: "12px 10px", width: "320px", color: "var(--accent)", fontSize: "13px", fontWeight: 700 }}>{rightBranch?.name ?? "Branch B"}</th>
                </tr>
              </thead>
              <tbody>
                <tr style={{ borderBottom: "1px solid var(--line)" }}>
                  <td style={{ padding: "12px 10px", fontWeight: 700 }}>Reason</td>
                  <td style={{ padding: "12px 10px", color: "var(--muted)" }}>{leftBranch?.reason ?? "--"}</td>
                  <td style={{ padding: "12px 10px", fontWeight: 600 }}>{rightBranch?.reason ?? "--"}</td>
                </tr>
                <tr style={{ borderBottom: "1px solid var(--line)" }}>
                  <td style={{ padding: "12px 10px", fontWeight: 700 }}>Target Customer</td>
                  <td style={{ padding: "12px 10px", color: "var(--muted)" }}>{leftBranch?.changedTargetCustomer || project.targetCustomer}</td>
                  <td style={{ padding: "12px 10px", fontWeight: 600 }}>{rightBranch?.changedTargetCustomer || project.targetCustomer}</td>
                </tr>
                <tr style={{ borderBottom: "1px solid var(--line)" }}>
                  <td style={{ padding: "12px 10px", fontWeight: 700 }}>Value Proposition</td>
                  <td style={{ padding: "12px 10px", color: "var(--muted)" }}>{leftBranch?.changedValueProposition || "--"}</td>
                  <td style={{ padding: "12px 10px", fontWeight: 600 }}>{rightBranch?.changedValueProposition || "--"}</td>
                </tr>
                <tr style={{ borderBottom: "1px solid var(--line)" }}>
                  <td style={{ padding: "12px 10px", fontWeight: 700 }}>Assumptions Changed</td>
                  <td style={{ padding: "12px 10px", color: "var(--muted)" }}>{leftBranch?.assumptionsChanged.join(", ") || "Baseline"}</td>
                  <td style={{ padding: "12px 10px", fontWeight: 600 }}>{rightBranch?.assumptionsChanged.join(", ") || "None"}</td>
                </tr>
                <tr style={{ borderBottom: "1px solid var(--line)" }}>
                  <td style={{ padding: "12px 10px", fontWeight: 700 }}>Unresolved Question</td>
                  <td style={{ padding: "12px 10px", color: "var(--muted)" }}>{leftBranch?.unresolvedQuestion || "--"}</td>
                  <td style={{ padding: "12px 10px", fontWeight: 600 }}>{rightBranch?.unresolvedQuestion || "--"}</td>
                </tr>
                <tr style={{ borderBottom: "1px solid var(--line)" }}>
                  <td style={{ padding: "12px 10px", fontWeight: 700 }}>Intended Test</td>
                  <td style={{ padding: "12px 10px", color: "var(--muted)" }}>{leftBranch?.intendedExperiment || "--"}</td>
                  <td style={{ padding: "12px 10px", fontWeight: 600 }}>{rightBranch?.intendedExperiment || "--"}</td>
                </tr>
                <tr style={{ borderBottom: "1px solid var(--line)" }}>
                  <td style={{ padding: "12px 10px", fontWeight: 700 }}>Confidence</td>
                  <td style={{ padding: "12px 10px", color: "var(--muted)" }}>{leftBranch?.confidence ?? project.confidence}%</td>
                  <td style={{ padding: "12px 10px", fontWeight: 600, color: "var(--accent)" }}>{rightBranch?.confidence ?? project.confidence}%</td>
                </tr>
                <tr style={{ borderBottom: "1px solid var(--line)" }}>
                  <td style={{ padding: "12px 10px", fontWeight: 700 }}>Status</td>
                  <td style={{ padding: "12px 10px" }}><span className="status status-promising">{leftBranch?.status ?? "testing"}</span></td>
                  <td style={{ padding: "12px 10px" }}><span className="status status-strong">{rightBranch?.status ?? "testing"}</span></td>
                </tr>
              </tbody>
            </table>
          </div>
          <div style={{ marginTop: "20px", display: "flex", justifyContent: "flex-end" }}>
            <Button type="button" variant="primary" onClick={() => setIsCompareOpen(false)}>
              Close
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}

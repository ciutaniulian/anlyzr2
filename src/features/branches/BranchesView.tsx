import { AlertTriangle, CheckCircle2, Edit2, GitBranch, Pause, Play, Plus, Sparkles, XCircle } from "lucide-react";
import { useState } from "react";
import type { Branch, BusinessProject } from "../../domain/project";
import type { CreateBranchPayload, PromoteBranchPayload, UpdateBranchPayload } from "../../services/contracts";
import { Modal } from "../../components/ui/Modal";
import { Button } from "../../components/ui/Button";
import { DropdownSelect } from "../../components/ui/DropdownSelect";

interface BranchesViewProps {
  project: BusinessProject;
  isWorking: boolean;
  onCreateBranch?: (projectId: string, payload?: CreateBranchPayload) => Promise<BusinessProject>;
  onUpdateBranch?: (projectId: string, branchId: string, payload: UpdateBranchPayload) => Promise<BusinessProject>;
  onUpdateBranchStatus?: (
    projectId: string,
    branchId: string,
    status: "active" | "testing" | "rejected" | "paused"
  ) => Promise<BusinessProject>;
  onSelectBranch?: (projectId: string, branchId: string) => Promise<BusinessProject>;
  onPromoteBranch?: (projectId: string, branchId: string, payload: PromoteBranchPayload) => Promise<BusinessProject>;
  onNotice: (message: string) => void;
}

function formatPivotType(pivotType?: string): string | null {
  if (!pivotType) return null;
  switch (pivotType) {
    case "narrower_icp":
      return "Narrower ICP";
    case "value_proposition":
      return "Value Proposition";
    case "channel_wedge":
      return "Channel Wedge";
    case "adjacent_segment":
      return "Adjacent Segment";
    case "baseline":
      return "Baseline";
    case "custom":
      return "Custom";
    default:
      return pivotType.replaceAll("_", " ");
  }
}

export function BranchesView({
  project,
  isWorking,
  onCreateBranch,
  onUpdateBranch,
  onUpdateBranchStatus,
  onSelectBranch,
  onPromoteBranch,
  onNotice,
}: BranchesViewProps) {
  const [isCompareOpen, setIsCompareOpen] = useState(false);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingBranch, setEditingBranch] = useState<Branch | null>(null);
  const [promotingBranch, setPromotingBranch] = useState<Branch | null>(null);
  const [promotionChoiceIndex, setPromotionChoiceIndex] = useState(0);
  const [promotionError, setPromotionError] = useState("");

  const promotionChoices = (project.experiments ?? []).flatMap((experiment) => {
    if (experiment.status !== "complete" || !experiment.actualOutcome?.trim()) return [];
    return (project.evidence ?? [])
      .filter((item) => (experiment.evidenceGenerated ?? []).includes(item.id)
        && item.projectId === project.id
        && ["customer_statement", "observed_behavior", "committed_value"].includes(item.kind ?? "")
        && ["user_supplied", "contradictory", "verified"].includes(item.status))
      .map((evidence) => ({ experiment, evidence }));
  });

  async function submitPromotion(event: React.FormEvent) {
    event.preventDefault();
    const choice = promotionChoices[promotionChoiceIndex];
    if (!promotingBranch || !choice || !onPromoteBranch) return;
    setPromotionError("");
    try {
      await onPromoteBranch(project.id, promotingBranch.id, {
        experimentId: choice.experiment.id,
        evidenceId: choice.evidence.id,
      });
      onNotice(`Promoted "${promotingBranch.name}" to active direction.`);
      setPromotingBranch(null);
    } catch (error) {
      setPromotionError(error instanceof Error ? error.message : "Promotion could not be completed.");
    }
  }

  // Form State
  const [branchName, setBranchName] = useState("");
  const [parentBranchId, setParentBranchId] = useState<string>(project.branches[0]?.id ?? "");
  const [pivotReason, setPivotReason] = useState("");
  const [assumptionsChangedText, setAssumptionsChangedText] = useState("");
  const [changedTargetCustomer, setChangedTargetCustomer] = useState("");
  const [changedValueProp, setChangedValueProp] = useState("");
  const [unresolvedQuestion, setUnresolvedQuestion] = useState("");
  const [intendedExperiment, setIntendedExperiment] = useState("");
  const [activateImmediately, setActivateImmediately] = useState(false);

  const suggestedBranches = project.branches.filter((b) => b.status === "suggested");

  const [leftBranchId, setLeftBranchId] = useState<string>(project.branches[0]?.id ?? "");
  const [rightBranchId, setRightBranchId] = useState<string>(
    project.branches.length > 1 ? project.branches[1].id : project.branches[0]?.id ?? ""
  );

  const leftBranch = project.branches.find((b) => b.id === leftBranchId) ?? project.branches[0];
  const rightBranch = project.branches.find((b) => b.id === rightBranchId) ?? project.branches[project.branches.length - 1];

  function openCreateModal(activateCustom = false) {
    setEditingBranch(null);
    setBranchName("");
    setParentBranchId(project.branches[0]?.id ?? "");
    setPivotReason("");
    setAssumptionsChangedText("");
    setChangedTargetCustomer("");
    setChangedValueProp("");
    setUnresolvedQuestion("");
    setIntendedExperiment("");
    setActivateImmediately(activateCustom);
    setIsCreateOpen(true);
  }

  async function handleSelectBranch(branch: Branch) {
    if (!onSelectBranch) return;
    try {
      await onSelectBranch(project.id, branch.id);
      onNotice(`Activated "${branch.name}" as the current testing direction.`);
    } catch (error: unknown) {
      onNotice(error instanceof Error ? error.message : "Could not activate branch.");
    }
  }

  function openEditModal(branch: Branch) {
    setEditingBranch(branch);
    setBranchName(branch.name);
    setParentBranchId(branch.parentBranchId ?? "");
    setPivotReason(branch.reason ?? "");
    setAssumptionsChangedText((branch.assumptionsChanged ?? []).join(", "));
    setChangedTargetCustomer(branch.changedTargetCustomer ?? "");
    setChangedValueProp(branch.changedValueProposition ?? "");
    setUnresolvedQuestion(branch.unresolvedQuestion ?? "");
    setIntendedExperiment(branch.intendedExperiment ?? "");
    setIsCreateOpen(true);
  }

  async function handleBranchFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!branchName.trim()) return;

    const resolvedReason =
      pivotReason.trim() ||
      (changedTargetCustomer.trim()
        ? `Exploring pivot toward ${changedTargetCustomer.trim()}${changedValueProp.trim() ? ` with value prop: ${changedValueProp.trim()}` : ""}`
        : changedValueProp.trim()
        ? `Testing value proposition: ${changedValueProp.trim()}`
        : `Hypothesis branch exploration: ${branchName.trim()}`);

    const changes = assumptionsChangedText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    try {
      if (editingBranch && onUpdateBranch) {
        await onUpdateBranch(project.id, editingBranch.id, {
          name: branchName.trim(),
          reason: resolvedReason,
          assumptionsChanged: changes.length > 0 ? changes : (editingBranch.assumptionsChanged ?? []),
          changedTargetCustomer: changedTargetCustomer.trim() || undefined,
          changedValueProposition: changedValueProp.trim() || undefined,
          unresolvedQuestion: unresolvedQuestion.trim() || undefined,
          intendedExperiment: intendedExperiment.trim() || undefined,
        });
        onNotice("Branch details updated.");
      } else {
        await onCreateBranch?.(project.id, {
          name: branchName.trim(),
          parentBranchId: parentBranchId || undefined,
          reason: resolvedReason,
          assumptionsChanged: changes.length > 0 ? changes : ["Target customer", "Positioning"],
          changedTargetCustomer: changedTargetCustomer.trim() || undefined,
          changedValueProposition: changedValueProp.trim() || undefined,
          unresolvedQuestion: unresolvedQuestion.trim() || undefined,
          intendedExperiment: intendedExperiment.trim() || undefined,
          activateImmediately: activateImmediately || undefined,
          pivotType: activateImmediately ? "custom" : undefined,
        });
        onNotice(
          activateImmediately
            ? `Custom branch "${branchName.trim()}" created and activated.`
            : "New hypothesis branch created for comparison."
        );
      }
      setIsCreateOpen(false);
    } catch (error: unknown) {
      onNotice(error instanceof Error ? error.message : "Could not save branch.");
    }
  }

  return (
    <div className="workspace-stack" style={{ gap: "20px" }}>
      {suggestedBranches.length > 0 && (
        <section
          className="panel"
          aria-label="Suggested pivot directions"
          style={{
            borderRadius: "14px",
            border: "1px solid rgba(255, 149, 0, 0.35)",
            background: "rgba(255, 149, 0, 0.04)",
            padding: "18px 22px",
            display: "flex",
            flexDirection: "column",
            gap: "14px",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "12px", flexWrap: "wrap" }}>
            <div style={{ display: "flex", gap: "10px", alignItems: "flex-start" }}>
              <AlertTriangle size={18} style={{ color: "#d97706", marginTop: "2px", flexShrink: 0 }} />
              <div>
                <h3 style={{ margin: 0, fontSize: "15px", fontWeight: 700, color: "var(--ink)" }}>
                  Low-score pivot directions ready
                </h3>
                <p style={{ margin: "4px 0 0 0", fontSize: "13px", color: "var(--muted)" }}>
                  Your latest validation signal triggered {suggestedBranches.length} candidate pivot directions. Compare them side-by-side and activate the strongest direction, or create a custom branch.
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="secondary"
              disabled={isWorking || !onCreateBranch}
              icon={<Plus size={14} />}
              style={{ fontSize: "12px" }}
              onClick={() => openCreateModal(true)}
            >
              Create Custom Branch
            </Button>
          </div>

          <div
            data-testid="suggested-branches-grid"
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
              gap: "12px",
            }}
          >
            {suggestedBranches.map((candidate) => {
              const pivotLabel = formatPivotType(candidate.pivotType);
              return (
                <article
                  key={candidate.id}
                  data-testid={`suggested-branch-card-${candidate.id}`}
                  style={{
                    background: "var(--surface)",
                    border: "1px solid var(--line)",
                    borderRadius: "12px",
                    padding: "14px 16px",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                    gap: "10px",
                  }}
                >
                  <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "6px" }}>
                      <strong style={{ fontSize: "14px", color: "var(--ink)" }}>{candidate.name}</strong>
                      {pivotLabel && (
                        <span className="chip" style={{ fontSize: "10.5px", padding: "2px 7px", flexShrink: 0 }}>
                          {pivotLabel}
                        </span>
                      )}
                    </div>
                    <p style={{ margin: 0, fontSize: "12.5px", color: "var(--muted)", lineHeight: 1.4 }}>
                      {candidate.reason}
                    </p>
                    <p style={{ margin: 0, fontSize: "12px", color: "var(--ink)" }}>
                      <strong>Target customer:</strong> {candidate.changedTargetCustomer || project.targetCustomer}
                    </p>
                    <p style={{ margin: 0, fontSize: "12px", color: "var(--ink)" }}>
                      <strong>Value proposition:</strong> {candidate.changedValueProposition || project.originalIdea}
                    </p>
                    {candidate.unresolvedQuestion && (
                      <p style={{ margin: 0, fontSize: "12px", color: "var(--muted)" }}>
                        <strong>Unresolved question:</strong> {candidate.unresolvedQuestion}
                      </p>
                    )}
                    {candidate.intendedExperiment && (
                      <p style={{ margin: 0, fontSize: "12px", color: "var(--accent)" }}>
                        <strong>Intended experiment:</strong> {candidate.intendedExperiment}
                      </p>
                    )}
                  </div>

                  <Button
                    type="button"
                    variant="primary"
                    disabled={isWorking || !onSelectBranch}
                    icon={<CheckCircle2 size={13} />}
                    style={{ fontSize: "12px", width: "100%" }}
                    onClick={() => void handleSelectBranch(candidate)}
                  >
                    Select &amp; Activate Direction
                  </Button>
                </article>
              );
            })}
          </div>
        </section>
      )}

      <section className="panel" style={{ borderRadius: "14px" }}>
        <header className="panel-header" style={{ padding: "18px 24px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
          <div>
            <h2 style={{ margin: 0, fontSize: "16px", fontWeight: 700 }}>
              Hypothesis branches
            </h2>
            <span style={{ fontSize: "12px", color: "var(--muted)" }}>{project.branches.length} branches tracked</span>
          </div>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            {project.branches.length > 1 && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  const el = document.getElementById("inline-branch-comparison");
                  if (el) {
                    el.scrollIntoView({ behavior: "smooth" });
                  }
                  setIsCompareOpen(true);
                }}
                style={{ fontSize: "12px", padding: "6px 12px" }}
              >
                Compare branches
              </Button>
            )}
            <Button
              type="button"
              variant="secondary"
              disabled={isWorking || !onCreateBranch}
              icon={<Plus size={14} />}
              style={{ fontSize: "12px" }}
              onClick={() => openCreateModal(true)}
            >
              Create Custom Branch
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={isWorking || !onCreateBranch}
              icon={<GitBranch size={14} />}
              style={{ fontSize: "12px" }}
              onClick={() => openCreateModal(false)}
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
            const isActive = branch.status === "active";
            const isBaseline = branch.status === "baseline" || branch.pivotType === "baseline";
            const hasPromotionHistory = isPromoted || Boolean(branch.supportingExperimentId || branch.supportingEvidenceId);
            const isRejected = branch.status === "rejected";
            const isPaused = branch.status === "paused";
            const parentBranch = project.branches.find((b) => b.id === branch.parentBranchId);
            const pivotLabel = formatPivotType(branch.pivotType);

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
                  border: isPromoted ? "1px solid var(--accent)" : "1px solid var(--line)",
                  boxShadow: isPromoted ? "0 0 0 1px var(--accent)" : "none",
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
                            isRejected ? "weak" : isPromoted || isActive ? "strong" : isPaused || isBaseline ? "unknown" : "promising"
                          }`}
                          style={{ fontSize: "11px", padding: "2px 8px" }}
                        >
                          {branch.status}
                        </span>
                        {pivotLabel && (
                          <span className="chip" style={{ fontSize: "10.5px", padding: "2px 7px" }}>
                            {pivotLabel}
                          </span>
                        )}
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

                      {branch.supportingExperimentId && branch.supportingEvidenceId && (
                        <p style={{ margin: "2px 0", fontSize: "12px", color: "var(--muted)" }}>
                          <strong>Promotion evidence:</strong>{" "}
                          {project.evidence.find((item) => item.id === branch.supportingEvidenceId)?.summary ?? "Recorded evidence"}
                        </p>
                      )}
                      {isPromoted && (!branch.supportingExperimentId || !branch.supportingEvidenceId) && (
                        <p style={{ margin: "2px 0", fontSize: "12px", color: "var(--muted)" }}>
                          Historical promotion — supporting evidence has not been reviewed.
                        </p>
                      )}

                      <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginTop: "8px" }}>
                        {(branch.assumptionsChanged ?? []).map((change) => (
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
                      {!hasPromotionHistory && !isActive && !isBaseline && onSelectBranch && (
                        <Button
                          type="button"
                          variant="primary"
                          icon={<CheckCircle2 size={13} />}
                          disabled={isWorking}
                          style={{ fontSize: "12px", padding: "0 12px", minHeight: "32px" }}
                          onClick={() => void handleSelectBranch(branch)}
                        >
                          Select &amp; Activate Direction
                        </Button>
                      )}

                      {!hasPromotionHistory && onPromoteBranch && (
                        <Button
                          type="button"
                          variant="primary"
                          icon={<Sparkles size={13} />}
                          style={{ fontSize: "12px", padding: "0 12px", minHeight: "32px" }}
                          onClick={() => {
                            setPromotingBranch(branch);
                            setPromotionChoiceIndex(0);
                            setPromotionError("");
                          }}
                        >
                          Promote
                        </Button>
                      )}

                      {!hasPromotionHistory && onUpdateBranchStatus && (
                        <>
                          {isPaused ? (
                            <Button
                              type="button"
                              variant="secondary"
                              icon={<Play size={12} />}
                              style={{ fontSize: "12px", padding: "0 12px", minHeight: "32px" }}
                              onClick={() =>
                                void onUpdateBranchStatus(project.id, branch.id, "testing")
                                  .then(() => onNotice("Branch resumed."))
                                  .catch((error: unknown) =>
                                    onNotice(error instanceof Error ? error.message : "Could not resume branch.")
                                  )
                              }
                            >
                              Resume
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              variant="secondary"
                              icon={<Pause size={12} />}
                              style={{ fontSize: "12px", padding: "0 12px", minHeight: "32px" }}
                              onClick={() =>
                                void onUpdateBranchStatus(project.id, branch.id, "paused")
                                  .then(() => onNotice("Branch paused."))
                                  .catch((error: unknown) =>
                                    onNotice(error instanceof Error ? error.message : "Could not pause branch.")
                                  )
                              }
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
                              onClick={() =>
                                void onUpdateBranchStatus(project.id, branch.id, "rejected")
                                  .then(() => onNotice("Branch marked rejected (history preserved)."))
                                  .catch((error: unknown) =>
                                    onNotice(error instanceof Error ? error.message : "Could not reject branch.")
                                  )
                              }
                            >
                              Reject
                            </Button>
                          )}
                        </>
                      )}

                      {!hasPromotionHistory && (
                        <Button
                          type="button"
                          variant="secondary"
                          icon={<Edit2 size={12} />}
                          style={{ fontSize: "12px", padding: "0 12px", minHeight: "32px" }}
                          onClick={() => openEditModal(branch)}
                        >
                          Edit
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Inline Side-by-Side Branch Comparison (F-11) */}
      {project.branches.length >= 2 && (
        <section id="inline-branch-comparison" className="panel" style={{ borderRadius: "14px", marginTop: "16px" }}>
          <header className="panel-header" style={{ padding: "16px 20px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
            <div>
              <h3 style={{ margin: 0, fontSize: "15px", fontWeight: 700, display: "flex", alignItems: "center", gap: "8px" }}>
                <span>Branch comparison</span>
                <span className="status status-promising" style={{ fontSize: "11px" }}>Side-by-side</span>
              </h3>
              <span style={{ fontSize: "12px", color: "var(--muted)" }}>
                {project.branches.length === 2
                  ? `Direct comparison between "${leftBranch?.name ?? 'Branch A'}" and "${rightBranch?.name ?? 'Branch B'}"`
                  : `Comparing 2 of ${project.branches.length} branches`}
              </span>
            </div>
            {project.branches.length > 2 && (
              <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                <span style={{ fontSize: "12px", fontWeight: 650, color: "var(--muted)" }}>Compare:</span>
                <DropdownSelect
                  size="sm"
                  variant="default"
                  value={leftBranchId}
                  onChange={setLeftBranchId}
                  options={project.branches.map((b) => ({
                    value: b.id,
                    label: `Branch A: ${b.name}`,
                    badge: (b.status ?? "testing").toUpperCase(),
                    badgeColor: b.status === "active" ? "#34c759" : b.status === "testing" ? "#0071e3" : "#8e8e93",
                    description: b.strategicIntent,
                  }))}
                  ariaLabel="Select Branch A (Inline)"
                />
                <span style={{ fontSize: "12px", color: "var(--muted)" }}>vs</span>
                <DropdownSelect
                  size="sm"
                  variant="default"
                  value={rightBranchId}
                  onChange={setRightBranchId}
                  options={project.branches.map((b) => ({
                    value: b.id,
                    label: `Branch B: ${b.name}`,
                    badge: (b.status ?? "testing").toUpperCase(),
                    badgeColor: b.status === "active" ? "#34c759" : b.status === "testing" ? "#0071e3" : "#8e8e93",
                    description: b.strategicIntent,
                  }))}
                  ariaLabel="Select Branch B (Inline)"
                />
              </div>
            )}
          </header>
          <div style={{ padding: "0 20px 20px 20px", overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px" }}>
              <thead>
                <tr style={{ borderBottom: "2px solid var(--line)", textAlign: "left" }}>
                  <th style={{ padding: "12px 10px", width: "140px", color: "var(--muted)", textTransform: "uppercase", fontSize: "11px" }}>Dimension</th>
                  <th style={{ padding: "12px 10px", width: "320px", color: "var(--ink)", fontSize: "13px", fontWeight: 700 }}>
                    {leftBranch?.name ?? "Branch A"}
                    {leftBranch?.status && (
                      <span className={`status ${leftBranch.status === "active" ? "status-strong" : "status-promising"}`} style={{ marginLeft: "8px", fontSize: "10px" }}>
                        {leftBranch.status}
                      </span>
                    )}
                  </th>
                  <th style={{ padding: "12px 10px", width: "320px", color: "var(--accent)", fontSize: "13px", fontWeight: 700 }}>
                    {rightBranch?.name ?? "Branch B"}
                    {rightBranch?.status && (
                      <span className={`status ${rightBranch.status === "active" ? "status-strong" : "status-promising"}`} style={{ marginLeft: "8px", fontSize: "10px" }}>
                        {rightBranch.status}
                      </span>
                    )}
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr style={{ borderBottom: "1px solid var(--line)" }}>
                  <td style={{ padding: "10px 10px", fontWeight: 700 }}>Reason</td>
                  <td style={{ padding: "10px 10px", color: "var(--muted)" }}>{leftBranch?.reason ?? "--"}</td>
                  <td style={{ padding: "10px 10px", fontWeight: 600 }}>{rightBranch?.reason ?? "--"}</td>
                </tr>
                <tr style={{ borderBottom: "1px solid var(--line)" }}>
                  <td style={{ padding: "10px 10px", fontWeight: 700 }}>Target Customer</td>
                  <td style={{ padding: "10px 10px", color: "var(--muted)" }}>{leftBranch?.changedTargetCustomer || project.targetCustomer}</td>
                  <td style={{ padding: "10px 10px", fontWeight: 600 }}>{rightBranch?.changedTargetCustomer || project.targetCustomer}</td>
                </tr>
                <tr style={{ borderBottom: "1px solid var(--line)" }}>
                  <td style={{ padding: "10px 10px", fontWeight: 700 }}>Value Proposition</td>
                  <td style={{ padding: "10px 10px", color: "var(--muted)" }}>{leftBranch?.changedValueProposition || "--"}</td>
                  <td style={{ padding: "10px 10px", fontWeight: 600 }}>{rightBranch?.changedValueProposition || "--"}</td>
                </tr>
                <tr style={{ borderBottom: "1px solid var(--line)" }}>
                  <td style={{ padding: "10px 10px", fontWeight: 700 }}>Assumptions Changed</td>
                  <td style={{ padding: "10px 10px", color: "var(--muted)" }}>{(leftBranch?.assumptionsChanged ?? []).join(", ") || "Baseline"}</td>
                  <td style={{ padding: "10px 10px", fontWeight: 600 }}>{(rightBranch?.assumptionsChanged ?? []).join(", ") || "None"}</td>
                </tr>
                <tr style={{ borderBottom: "1px solid var(--line)" }}>
                  <td style={{ padding: "10px 10px", fontWeight: 700 }}>Unresolved Question</td>
                  <td style={{ padding: "10px 10px", color: "var(--muted)" }}>{leftBranch?.unresolvedQuestion || "--"}</td>
                  <td style={{ padding: "10px 10px", fontWeight: 600 }}>{rightBranch?.unresolvedQuestion || "--"}</td>
                </tr>
                <tr style={{ borderBottom: "1px solid var(--line)" }}>
                  <td style={{ padding: "10px 10px", fontWeight: 700 }}>Intended Test</td>
                  <td style={{ padding: "10px 10px", color: "var(--muted)" }}>{leftBranch?.intendedExperiment || "--"}</td>
                  <td style={{ padding: "10px 10px", fontWeight: 600 }}>{rightBranch?.intendedExperiment || "--"}</td>
                </tr>
                <tr style={{ borderBottom: "1px solid var(--line)" }}>
                  <td style={{ padding: "10px 10px", fontWeight: 700 }}>Confidence</td>
                  <td style={{ padding: "10px 10px", color: "var(--muted)" }}>{leftBranch?.confidence ?? project.confidence}%</td>
                  <td style={{ padding: "10px 10px", fontWeight: 600, color: "var(--accent)" }}>{rightBranch?.confidence ?? project.confidence}%</td>
                </tr>
                <tr style={{ borderBottom: "1px solid var(--line)" }}>
                  <td style={{ padding: "10px 10px", fontWeight: 700 }}>Status</td>
                  <td style={{ padding: "10px 10px" }}><span className="status status-promising">{leftBranch?.status ?? "testing"}</span></td>
                  <td style={{ padding: "10px 10px" }}><span className="status status-strong">{rightBranch?.status ?? "testing"}</span></td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      )}

      {promotingBranch && (
        <Modal
          isOpen
          title={`Promote ${promotingBranch.name}`}
          subtitle="Choose the completed test and recorded customer evidence that support this direction."
          onClose={() => setPromotingBranch(null)}
          maxWidth="640px"
        >
          {promotionChoices.length === 0 ? (
            <div className="form-grid">
              <p>No completed experiment with recorded customer evidence is available yet. Finish a test and record its result before promoting this branch.</p>
              <Button type="button" variant="secondary" onClick={() => setPromotingBranch(null)}>Close</Button>
            </div>
          ) : (
            <form className="form-grid" onSubmit={(event) => void submitPromotion(event)}>
              <label>
                <span>Supporting test and evidence</span>
                <select value={promotionChoiceIndex} onChange={(event) => setPromotionChoiceIndex(Number(event.target.value))}>
                  {promotionChoices.map(({ experiment, evidence }, index) => (
                    <option key={`${experiment.id}:${evidence.id}`} value={index}>
                      {experiment.hypothesis} — {evidence.summary}
                    </option>
                  ))}
                </select>
              </label>
              {promotionError && <p role="alert" style={{ color: "var(--bad)" }}>{promotionError}</p>}
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
                <Button type="button" variant="secondary" onClick={() => setPromotingBranch(null)}>Cancel</Button>
                <Button type="submit" variant="primary" disabled={isWorking || !onPromoteBranch}>Promote branch</Button>
              </div>
            </form>
          )}
        </Modal>
      )}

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
              <div>
                <span>Parent Branch</span>
                <DropdownSelect
                  value={parentBranchId}
                  onChange={setParentBranchId}
                  options={project.branches.map((b) => ({
                    value: b.id,
                    label: b.name,
                    badge: (b.status ?? "testing").toUpperCase(),
                    badgeColor: b.status === "active" ? "#34c759" : b.status === "testing" ? "#0071e3" : "#8e8e93",
                    description: b.strategicIntent,
                  }))}
                  variant="default"
                  ariaLabel="Parent Branch"
                />
              </div>
            )}

            <label>
              <span>Pivot Rationale / Reason <small style={{ fontWeight: 400, color: "var(--muted)" }}>(optional — auto-filled if blank)</small></span>
              <textarea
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

            <details
              open={Boolean(editingBranch)}
              style={{
                border: "1px solid var(--line)",
                borderRadius: "10px",
                padding: "10px 12px",
                background: "var(--surface-subtle, rgba(0,0,0,0.02))",
              }}
            >
              <summary style={{ cursor: "pointer", fontSize: "12.5px", fontWeight: 600, color: "var(--accent)" }}>
                Advanced branch parameters (optional)
              </summary>
              <div className="form-grid" style={{ marginTop: "10px" }}>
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
              </div>
            </details>

            {!editingBranch && (
              <label style={{ display: "flex", alignItems: "center", gap: "8px", cursor: "pointer", fontSize: "13px" }}>
                <input
                  type="checkbox"
                  checked={activateImmediately}
                  onChange={(e) => setActivateImmediately(e.target.checked)}
                />
                <span>Activate this branch immediately</span>
              </label>
            )}

            <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", marginTop: "12px" }}>
              <Button type="button" variant="secondary" onClick={() => setIsCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={isWorking || !onCreateBranch}>
                {isWorking
                  ? "Saving..."
                  : editingBranch
                  ? "Save changes"
                  : activateImmediately
                  ? "Create & Activate Branch"
                  : "Create Branch"}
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
            <DropdownSelect
              size="sm"
              variant="default"
              value={leftBranchId}
              onChange={setLeftBranchId}
              options={project.branches.map((b) => ({
                value: b.id,
                label: `Branch A: ${b.name}`,
                badge: (b.status ?? "testing").toUpperCase(),
                badgeColor: b.status === "active" ? "#34c759" : b.status === "testing" ? "#0071e3" : "#8e8e93",
                description: b.strategicIntent,
              }))}
              ariaLabel="Select Branch A"
            />
            <DropdownSelect
              size="sm"
              variant="default"
              value={rightBranchId}
              onChange={setRightBranchId}
              options={project.branches.map((b) => ({
                value: b.id,
                label: `Branch B: ${b.name}`,
                badge: (b.status ?? "testing").toUpperCase(),
                badgeColor: b.status === "active" ? "#34c759" : b.status === "testing" ? "#0071e3" : "#8e8e93",
                description: b.strategicIntent,
              }))}
              ariaLabel="Select Branch B"
            />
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
                  <td style={{ padding: "12px 10px", color: "var(--muted)" }}>{(leftBranch?.assumptionsChanged ?? []).join(", ") || "Baseline"}</td>
                  <td style={{ padding: "12px 10px", fontWeight: 600 }}>{(rightBranch?.assumptionsChanged ?? []).join(", ") || "None"}</td>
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

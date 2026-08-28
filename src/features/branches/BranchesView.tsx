import { GitBranch, Loader2 } from "lucide-react";
import { useState } from "react";
import type { BusinessProject } from "../../domain/project";
import { Modal } from "../../components/ui/Modal";

interface BranchesViewProps {
  project: BusinessProject;
  isWorking: boolean;
  onCreateBranch: (projectId: string) => Promise<BusinessProject>;
  onNotice: (message: string) => void;
}

export function BranchesView({ project, isWorking, onCreateBranch, onNotice }: BranchesViewProps) {
  const [isCompareOpen, setIsCompareOpen] = useState(false);
  const [leftBranchId, setLeftBranchId] = useState<string>(project.branches[0]?.id ?? "");
  const [rightBranchId, setRightBranchId] = useState<string>(
    project.branches.length > 1 ? project.branches[1].id : project.branches[0]?.id ?? ""
  );

  const leftBranch = project.branches.find((b) => b.id === leftBranchId) ?? project.branches[0];
  const rightBranch = project.branches.find((b) => b.id === rightBranchId) ?? project.branches[project.branches.length - 1];

  return (
    <div className="workspace-stack" style={{ gap: "20px" }}>
      <section className="panel" style={{ borderRadius: "14px" }}>
        <header className="panel-header" style={{ padding: "18px 24px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <h2 style={{ margin: 0, fontSize: "16px", fontWeight: 700 }}>
              Hypothesis branches
            </h2>
            <span style={{ fontSize: "12px", color: "var(--muted)" }}>{project.branches.length} active branches</span>
          </div>
          <button
            type="button"
            className="primary-action"
            disabled={isWorking}
            style={{ fontSize: "12px", gap: "6px" }}
            onClick={() =>
              void onCreateBranch(project.id).then(() => onNotice("New pivot branch created for comparison."))
            }
          >
            {isWorking ? (
              <>
                <Loader2 className="spin" size={14} /> Creating...
              </>
            ) : (
              <>
                <GitBranch size={14} /> New branch
              </>
            )}
          </button>
        </header>

        <div className="branch-tree" style={{ padding: "20px 24px", display: "flex", flexDirection: "column", gap: "12px" }}>
          {project.branches.map((branch) => (
            <article
              className="branch-node"
              key={branch.id}
              style={{
                display: "grid",
                gridTemplateColumns: "36px 1fr 140px",
                alignItems: "center",
                gap: "14px",
                padding: "14px 16px",
                background: "var(--surface)",
                border: "1px solid var(--line)",
                borderRadius: "10px",
              }}
            >
              <div
                style={{
                  width: "32px",
                  height: "32px",
                  borderRadius: "8px",
                  background: "var(--accent-soft)",
                  color: "var(--accent)",
                  display: "grid",
                  placeItems: "center",
                }}
              >
                <GitBranch size={16} />
              </div>

              <div>
                <strong style={{ fontSize: "14px", display: "block", color: "var(--ink)" }}>{branch.name}</strong>
                <p style={{ margin: "3px 0 4px 0", fontSize: "12px", color: "var(--muted)" }}>{branch.reason}</p>
                <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginTop: "4px" }}>
                  {branch.assumptionsChanged.map((change) => (
                    <span key={change} className="chip" style={{ fontSize: "10px", padding: "2px 6px" }}>
                      {change}
                    </span>
                  ))}
                </div>
              </div>

              <div style={{ textAlign: "right" }}>
                <span
                  className={`status status-${
                    branch.status === "rejected" ? "weak" : branch.status === "promoted" ? "strong" : "promising"
                  }`}
                  style={{ fontSize: "11px", padding: "3px 8px" }}
                >
                  {branch.status}
                </span>
                <span className="num" style={{ display: "block", marginTop: "4px", fontSize: "12px", color: "var(--accent)", fontWeight: 700 }}>
                  {branch.confidence}% confidence
                </span>
              </div>
            </article>
          ))}
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", padding: "0 24px 20px 24px" }}>
          <button
            type="button"
            onClick={() => setIsCompareOpen(true)}
            style={{ fontSize: "13px", display: "inline-flex", alignItems: "center", gap: "6px" }}
          >
            Compare branches
          </button>
        </div>
      </section>

      {/* Side-by-side comparison modal */}
      <Modal
        isOpen={isCompareOpen}
        title="Compare branches"
        subtitle="Select two branches to compare."
        onClose={() => setIsCompareOpen(false)}
        maxWidth="840px"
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
                <th style={{ padding: "12px 10px", width: "300px", color: "var(--ink)", fontSize: "13px", fontWeight: 700 }}>{leftBranch?.name ?? "Branch A"}</th>
                <th style={{ padding: "12px 10px", width: "300px", color: "var(--accent)", fontSize: "13px", fontWeight: 700 }}>{rightBranch?.name ?? "Branch B"}</th>
              </tr>
            </thead>
            <tbody>
              <tr style={{ borderBottom: "1px solid var(--line)" }}>
                <td style={{ padding: "12px 10px", fontWeight: 700 }}>Reason</td>
                <td style={{ padding: "12px 10px", color: "var(--muted)" }}>{leftBranch?.reason ?? "--"}</td>
                <td style={{ padding: "12px 10px", fontWeight: 600 }}>{rightBranch?.reason ?? "--"}</td>
              </tr>
              <tr style={{ borderBottom: "1px solid var(--line)" }}>
                <td style={{ padding: "12px 10px", fontWeight: 700 }}>Customer</td>
                <td style={{ padding: "12px 10px", color: "var(--muted)" }}>{project.targetCustomer}</td>
                <td style={{ padding: "12px 10px", fontWeight: 600 }}>{project.currentHypothesis.targetCustomer}</td>
              </tr>
              <tr style={{ borderBottom: "1px solid var(--line)" }}>
                <td style={{ padding: "12px 10px", fontWeight: 700 }}>Changed</td>
                <td style={{ padding: "12px 10px", color: "var(--muted)" }}>{leftBranch?.assumptionsChanged.join(", ") || "Baseline"}</td>
                <td style={{ padding: "12px 10px", fontWeight: 600 }}>{rightBranch?.assumptionsChanged.join(", ") || "None"}</td>
              </tr>
              <tr style={{ borderBottom: "1px solid var(--line)" }}>
                <td style={{ padding: "12px 10px", fontWeight: 700 }}>Confidence</td>
                <td style={{ padding: "12px 10px", color: "var(--muted)" }}>{leftBranch?.confidence ?? 20}%</td>
                <td style={{ padding: "12px 10px", fontWeight: 600, color: "var(--accent)" }}>{rightBranch?.confidence ?? project.confidence}%</td>
              </tr>
              <tr style={{ borderBottom: "1px solid var(--line)" }}>
                <td style={{ padding: "12px 10px", fontWeight: 700 }}>Status</td>
                <td style={{ padding: "12px 10px" }}><span className="status status-promising">{leftBranch?.status ?? "testing"}</span></td>
                <td style={{ padding: "12px 10px" }}><span className="status status-strong">{rightBranch?.status ?? "active"}</span></td>
              </tr>
              <tr>
                <td style={{ padding: "12px 10px", fontWeight: 700 }}>Verdict</td>
                <td style={{ padding: "12px 10px", color: "var(--muted)" }}>{leftBranch?.status === "promoted" ? "BUILD" : "TEST DEMAND"}</td>
                <td style={{ padding: "12px 10px", fontWeight: 700, color: "var(--accent)" }}>{project.decision.replaceAll("_", " ").toUpperCase()}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div style={{ marginTop: "20px", display: "flex", justifyContent: "flex-end" }}>
          <button type="button" className="primary-action" onClick={() => setIsCompareOpen(false)}>
            Close
          </button>
        </div>
      </Modal>
    </div>
  );
}

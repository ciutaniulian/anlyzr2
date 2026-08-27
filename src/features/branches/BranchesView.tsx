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

  return (
    <div className="workspace-stack" style={{ gap: "20px" }}>
      <section className="panel" style={{ borderRadius: "14px" }}>
        <header className="panel-header" style={{ padding: "18px 24px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <h2 style={{ margin: 0, fontSize: "16px", fontWeight: 700 }}>
              Business Hypothesis Tree ("Git for Business Ideas")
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
                <Loader2 className="spin" size={14} /> Creating Branch...
              </>
            ) : (
              <>
                <GitBranch size={14} /> Create Pivot Branch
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
            Compare Branches Side-by-Side
          </button>
        </div>
      </section>

      {/* Side-by-side comparison modal */}
      <Modal
        isOpen={isCompareOpen}
        title="Branch Hypothesis Comparison"
        subtitle={`Comparing ${project.name} branches`}
        onClose={() => setIsCompareOpen(false)}
        maxWidth="840px"
      >
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px" }}>
            <thead>
              <tr style={{ borderBottom: "2px solid var(--line)", textAlign: "left" }}>
                <th style={{ padding: "12px 10px", width: "140px", color: "var(--muted)", textTransform: "uppercase", fontSize: "11px" }}>Dimension</th>
                <th style={{ padding: "12px 10px", width: "300px", color: "var(--muted)", textTransform: "uppercase", fontSize: "11px" }}>Base / Original Idea</th>
                <th style={{ padding: "12px 10px", width: "300px", color: "var(--muted)", textTransform: "uppercase", fontSize: "11px" }}>Active Branch (Pivot)</th>
              </tr>
            </thead>
            <tbody>
              <tr style={{ borderBottom: "1px solid var(--line)" }}>
                <td style={{ padding: "12px 10px", fontWeight: 700 }}>Hypothesis Statement</td>
                <td style={{ padding: "12px 10px", color: "var(--muted)" }}>{project.originalIdea}</td>
                <td style={{ padding: "12px 10px", fontWeight: 600 }}>{project.currentHypothesis.statement}</td>
              </tr>
              <tr style={{ borderBottom: "1px solid var(--line)" }}>
                <td style={{ padding: "12px 10px", fontWeight: 700 }}>Target Customer</td>
                <td style={{ padding: "12px 10px", color: "var(--muted)" }}>{project.targetCustomer}</td>
                <td style={{ padding: "12px 10px", fontWeight: 600 }}>{project.currentHypothesis.targetCustomer}</td>
              </tr>
              <tr style={{ borderBottom: "1px solid var(--line)" }}>
                <td style={{ padding: "12px 10px", fontWeight: 700 }}>Validation Category</td>
                <td style={{ padding: "12px 10px", color: "var(--muted)" }}>{project.validationRoute.label}</td>
                <td style={{ padding: "12px 10px", fontWeight: 600 }}>{project.branches.find((b) => b.status === "testing")?.name || project.branches[0]?.name}</td>
              </tr>
              <tr style={{ borderBottom: "1px solid var(--line)" }}>
                <td style={{ padding: "12px 10px", fontWeight: 700 }}>Confidence Score</td>
                <td style={{ padding: "12px 10px", color: "var(--muted)" }}>{project.branches[0]?.confidence || 20}%</td>
                <td style={{ padding: "12px 10px", fontWeight: 600, color: "var(--accent)" }}>{project.confidence}%</td>
              </tr>
              <tr style={{ borderBottom: "1px solid var(--line)" }}>
                <td style={{ padding: "12px 10px", fontWeight: 700 }}>Evidence Count</td>
                <td style={{ padding: "12px 10px", color: "var(--muted)" }}>0 items</td>
                <td style={{ padding: "12px 10px" }}><strong>{project.evidence.length}</strong> items logged</td>
              </tr>
              <tr>
                <td style={{ padding: "12px 10px", fontWeight: 700 }}>Verdict State</td>
                <td style={{ padding: "12px 10px" }}><span className="status status-unknown">Unverified</span></td>
                <td style={{ padding: "12px 10px" }}><span className="status status-promising">{project.decision.replaceAll("_", " ").toUpperCase()}</span></td>
              </tr>
            </tbody>
          </table>
        </div>
        <div style={{ marginTop: "20px", display: "flex", justifyContent: "flex-end" }}>
          <button type="button" className="primary-action" onClick={() => setIsCompareOpen(false)}>
            Close Comparison Matrix
          </button>
        </div>
      </Modal>
    </div>
  );
}

import type { BusinessProject } from "../../domain/project";
import { decisionLabel } from "../../features/projects/projectCopy";

interface DecisionLoopRailProps {
  project: BusinessProject;
  onNavigate?: (path: string) => void;
  onOpenDecisionModal?: () => void;
}

export function DecisionLoopRail({ project, onNavigate, onOpenDecisionModal }: DecisionLoopRailProps) {
  const verifiedEvidenceCount = (project.evidence ?? []).filter((item) => item.status === "verified").length;
  const userSuppliedEvidenceCount = (project.evidence ?? []).filter((item) => item.status === "user_supplied").length;
  const syntheticEvidenceCount = (project.evidence ?? []).filter((item) =>
    item.status === "synthetic" || item.status === "inferred" || item.status === "discovered"
  ).length;
  const activeExperimentCount = (project.experiments ?? []).filter((item) =>
    item.status === "running" || item.status === "needs_review" || item.status === "draft"
  ).length;
  const resultCount =
    (project.experiments ?? []).filter((item) => item.status === "complete" || Boolean(item.actualOutcome)).length +
    (project.replyInsights?.length ?? 0);
  const contradictedHypothesesCount =
    project.hypotheses?.filter((item) => item.status === "contradicted" || item.status === "invalidated").length ?? 0;

  const stages = [
    {
      label: "Hypothesis",
      value: `${project.hypotheses?.length ?? 1} tracked${contradictedHypothesesCount ? `, ${contradictedHypothesesCount} challenged` : ""}`,
      path: `/projects/${project.id}`,
      shortcut: "Ctrl 1",
    },
    {
      label: "Evidence",
      value: `${verifiedEvidenceCount} verified, ${userSuppliedEvidenceCount} founder supplied, ${syntheticEvidenceCount} synthetic`,
      path: `/projects/${project.id}/evidence`,
      shortcut: "Ctrl 2",
    },
    {
      label: "Experiment",
      value: activeExperimentCount ? `${activeExperimentCount} active` : `${project.experiments.length} logged`,
      path: `/projects/${project.id}/validate`,
      shortcut: "Ctrl 3",
    },
    {
      label: "Result",
      value: resultCount ? `${resultCount} signals` : "Needs result",
      path: `/projects/${project.id}/validate`,
    },
    {
      label: "Decision",
      value: `${decisionLabel(project.decision)} (${project.confidence}%)`,
      path: `/projects/${project.id}/history`,
      shortcut: "Ctrl 4",
    },
  ];

  return (
    <nav className="decision-loop-rail" aria-label="Validation decision loop">
      {stages.map((stage, index) => (
        <button
          key={stage.label}
          type="button"
          className="decision-loop-step"
          onClick={() => {
            if (stage.label === "Decision" && onOpenDecisionModal) {
              onOpenDecisionModal();
            } else {
              onNavigate?.(stage.path);
            }
          }}
          aria-label={`${stage.label}: ${stage.value}`}
        >
          <span className="decision-loop-index tabular">{index + 1}</span>
          <span className="decision-loop-copy">
            <span>{stage.label}</span>
            <strong className="tabular">{stage.value}</strong>
          </span>
          {stage.shortcut && (
            <kbd className="kbd-badge" style={{ fontSize: "10px", padding: "1px 4px", opacity: 0.65, marginLeft: "auto" }}>
              {stage.shortcut}
            </kbd>
          )}
        </button>
      ))}
    </nav>
  );
}

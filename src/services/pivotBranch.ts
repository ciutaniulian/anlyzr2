import type { BusinessProject } from "../domain/project";
import type { CreateBranchPayload } from "./contracts";

/** A draft records intent to explore a new direction without claiming one has been validated. */
export function pivotDraftPayload(project: BusinessProject): CreateBranchPayload {
  return {
    name: project.decision === "stop" ? "New hypothesis to define" : "Pivot direction to define",
    parentBranchId: project.branches[0]?.id,
    reason: `Draft created after the ${project.decision.toUpperCase()} verdict. Define an alternative buyer or offer before testing.`,
    assumptionsChanged: [],
  };
}

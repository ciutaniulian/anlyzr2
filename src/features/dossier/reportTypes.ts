import type { BusinessProject, AutonomousValidationRun } from "../../domain/project";

export type DossierProject = Pick<BusinessProject,
  "id" | "name" | "originalIdea" | "targetCustomer" | "confidence" | "decision" |
  "recommendedDecision" | "userDecision" | "updatedAt"
> & {
  decisionProvenance?: Pick<NonNullable<BusinessProject["decisionProvenance"]>, "verdictReason">;
  validationRoute?: Pick<BusinessProject["validationRoute"], "category">;
  hypotheses?: Pick<BusinessProject["hypotheses"][number], "id" | "statement" | "status" | "category">[];
  evidence: (Pick<BusinessProject["evidence"][number], "id" | "summary" | "status" | "dimension" | "capturedAt"> &
    Partial<Pick<BusinessProject["evidence"][number], "kind" | "provenance">>)[];
  landingPages: (Pick<BusinessProject["landingPages"][number], "id" | "headline" | "visitorCount" | "signupCount"> & { slug?: string })[];
  replyInsights: { count: number }[];
  experiments: Pick<BusinessProject["experiments"][number], "status">[];
  autonomousRuns?: Pick<AutonomousValidationRun, "id" | "status" | "summary" | "unresolvedRisk" | "recommendedNextExperiment">[];
};

export interface SharedReport {
  expiresAt: string;
  project: DossierProject;
}

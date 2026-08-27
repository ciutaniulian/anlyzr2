import type { BusinessProject } from "./project";

export interface IntegrityError {
  entity: string;
  id: string;
  field: string;
  message: string;
}

export function validateProjectIntegrity(project: BusinessProject): IntegrityError[] {
  const errors: IntegrityError[] = [];

  const addError = (entity: string, id: string, field: string, message: string) => {
    errors.push({ entity, id, field, message });
  };

  // Helper sets for IDs
  const evidenceIds = new Set(project.evidence.map((e) => e.id));
  const sourceIds = new Set(project.sources.map((s) => s.id));
  const prospectIds = new Set(project.prospects.map((p) => p.id));
  const branchIds = new Set(project.branches.map((b) => b.id));

  // 1. Scoping checks
  for (const s of project.sources) {
    if (s.projectId && s.projectId !== project.id) {
      addError("Source", s.id, "projectId", `Source ${s.id} has projectId ${s.projectId}, expected ${project.id}`);
    }
  }
  for (const e of project.evidence) {
    if (e.projectId && e.projectId !== project.id) {
      addError("Evidence", e.id, "projectId", `Evidence ${e.id} has projectId ${e.projectId}, expected ${project.id}`);
    }
  }
  for (const c of project.claims) {
    if (c.projectId && c.projectId !== project.id) {
      addError("Claim", c.id, "projectId", `Claim ${c.id} has projectId ${c.projectId}, expected ${project.id}`);
    }
  }
  for (const h of project.hypotheses ?? []) {
    if (h.projectId && h.projectId !== project.id) {
      addError("BusinessHypothesis", h.id, "projectId", `Hypothesis ${h.id} has projectId ${h.projectId}, expected ${project.id}`);
    }
  }
  for (const exp of project.experiments) {
    if (exp.projectId && exp.projectId !== project.id) {
      addError("Experiment", exp.id, "projectId", `Experiment ${exp.id} has projectId ${exp.projectId}, expected ${project.id}`);
    }
  }
  for (const lp of project.landingPages) {
    if (lp.projectId && lp.projectId !== project.id) {
      addError("LandingPage", lp.id, "projectId", `Landing page ${lp.id} has projectId ${lp.projectId}, expected ${project.id}`);
    }
  }
  for (const p of project.prospects) {
    if (p.projectId && p.projectId !== project.id) {
      addError("Prospect", p.id, "projectId", `Prospect ${p.id} has projectId ${p.projectId}, expected ${project.id}`);
    }
  }
  for (const cmp of project.campaigns) {
    if (cmp.projectId && cmp.projectId !== project.id) {
      addError("Campaign", cmp.id, "projectId", `Campaign ${cmp.id} has projectId ${cmp.projectId}, expected ${project.id}`);
    }
  }
  for (const b of project.branches) {
    if (b.projectId && b.projectId !== project.id) {
      addError("Branch", b.id, "projectId", `Branch ${b.id} has projectId ${b.projectId}, expected ${project.id}`);
    }
  }
  for (const t of project.timeline) {
    if (t.projectId && t.projectId !== project.id) {
      addError("TimelineEvent", t.id, "projectId", `Timeline event ${t.id} has projectId ${t.projectId}, expected ${project.id}`);
    }
  }

  // 2. Referential integrity
  for (const e of project.evidence) {
    if (e.sourceId && !sourceIds.has(e.sourceId)) {
      addError("Evidence", e.id, "sourceId", `Evidence ${e.id} references non-existent sourceId ${e.sourceId}`);
    }
  }

  for (const c of project.claims) {
    for (const eid of c.evidenceIds) {
      if (!evidenceIds.has(eid)) {
        addError("Claim", c.id, "evidenceIds", `Claim ${c.id} references non-existent evidenceId ${eid}`);
      }
    }
  }

  for (const r of project.replyInsights) {
    if (r.evidenceId && !evidenceIds.has(r.evidenceId)) {
      addError("ReplyInsight", r.id, "evidenceId", `ReplyInsight ${r.id} references non-existent evidenceId ${r.evidenceId}`);
    }
  }

  for (const rk of project.risks) {
    for (const eid of rk.evidenceIds) {
      if (!evidenceIds.has(eid)) {
        addError("Risk", rk.id, "evidenceIds", `Risk ${rk.id} references non-existent evidenceId ${eid}`);
      }
    }
  }

  for (const cmp of project.campaigns) {
    for (const pid of cmp.readyProspectIds) {
      if (!prospectIds.has(pid)) {
        addError("Campaign", cmp.id, "readyProspectIds", `Campaign ${cmp.id} references non-existent prospect ${pid}`);
      }
    }
  }

  for (const b of project.branches) {
    if (b.parentBranchId && !branchIds.has(b.parentBranchId)) {
      addError("Branch", b.id, "parentBranchId", `Branch ${b.id} references non-existent parent branch ${b.parentBranchId}`);
    }
  }

  return errors;
}

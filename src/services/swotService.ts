import type { BusinessProject } from "../domain/project";
import { resolveAudienceLabel } from "../domain/audience";
import { httpFetch } from "./http/httpClient";
import { activeAuthService, activeProjectService, usesMockServices } from "./serviceFactory";

export const SWOT_CATEGORIES = { strength: "Strengths", weakness: "Weaknesses", opportunity: "Opportunities", threat: "Threats" } as const;
export type SwotCategory = keyof typeof SWOT_CATEGORIES;
export interface SwotDraft { category: SwotCategory; statement: string; evidenceId: string | null }
export interface SwotEntry extends SwotDraft { id: string; version: number; evidenceStatus: string | null }
export interface SwotApi {
  list(projectId: string): Promise<SwotEntry[]>;
  create(projectId: string, draft: SwotDraft): Promise<SwotEntry[]>;
  update(projectId: string, entry: SwotEntry, draft: SwotDraft): Promise<SwotEntry[]>;
  delete(projectId: string, entry: SwotEntry): Promise<SwotEntry[]>;
}

async function demo(projectId: string, mutation?: (entries: SwotEntry[]) => SwotEntry[]): Promise<SwotEntry[]> {
  const project = await activeProjectService.getProject(projectId);
  if (!project) throw new Error("Project not found.");
  const session = await activeAuthService.getSession();
  const key = `anlyzr_demo_swot:${session?.user.id ?? "anonymous"}:${projectId}`;
  const raw: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
  if (!Array.isArray(raw)) throw new Error("Saved demo SWOT is invalid.");
  let entries: SwotEntry[] = raw;
  if (mutation) {
    entries = mutation(entries);
    for (const entry of entries) {
      if (!Object.hasOwn(SWOT_CATEGORIES, entry.category) || !entry.statement.trim() || entry.statement.length > 2000)
        throw new Error("Choose a category and enter between 1 and 2000 characters.");
      if (entry.evidenceId && !project.evidence.some(evidence => evidence.id === entry.evidenceId))
        throw new Error("Choose evidence belonging to this project.");
    }
    if (entries.length > 200) throw new Error("A project can contain at most 200 SWOT entries.");
    localStorage.setItem(key, JSON.stringify(entries));
  }
  return entries.map(entry => ({ ...entry, evidenceStatus: project.evidence.find(evidence => evidence.id === entry.evidenceId)?.status ?? null }));
}

function replace(entries: SwotEntry[], entry: SwotEntry, draft?: SwotDraft): SwotEntry[] {
  const current = entries.find(item => item.id === entry.id);
  if (!current || current.version !== entry.version) throw new Error("SWOT changed; reload before saving or deleting.");
  return entries.flatMap(item => item.id !== entry.id ? [item] : draft ? [{ ...item, ...draft, version: item.version + 1 }] : []);
}
const path = (project: string) => `/api/projects/${encodeURIComponent(project)}/swot`;
export const swotService: SwotApi = {
  list: project => usesMockServices ? demo(project) : httpFetch(path(project)),
  create: (project, draft) => usesMockServices
    ? demo(project, entries => [...entries, { ...draft, statement: draft.statement.trim(), id: crypto.randomUUID(), version: 0, evidenceStatus: null }])
    : httpFetch(path(project), { method: "POST", body: JSON.stringify(draft) }),
  update: (project, entry, draft) => usesMockServices ? demo(project, entries => replace(entries, entry, draft))
    : httpFetch(`${path(project)}/${encodeURIComponent(entry.id)}?version=${entry.version}`, { method: "PUT", body: JSON.stringify(draft) }),
  delete: (project, entry) => usesMockServices ? demo(project, entries => replace(entries, entry))
    : httpFetch(`${path(project)}/${encodeURIComponent(entry.id)}?version=${entry.version}`, { method: "DELETE" }),
};

export function swotMarkdown(name: string, entries: SwotEntry[]): string {
  const text = (value: string) => value.replace(/\s+/g, " ").replace(/[\\`*_{}[\]<>#!|]/g, "\\$&");
  return `# SWOT: ${text(name)}\n\nUser-authored analysis. Evidence links preserve their original status and do not verify an assertion.\n\n`
    + Object.entries(SWOT_CATEGORIES).map(([category, label]) => `## ${label}\n\n` +
      (entries.filter(entry => entry.category === category).map(entry => `- ${text(entry.statement)} (${entry.evidenceId ? `Evidence ${text(entry.evidenceId)}; status: ${text(entry.evidenceStatus ?? "unavailable")}` : "No linked evidence"})`).join("\n") || "No entries.") + "\n").join("\n");
}

export function buildInitialSwotDrafts(project: BusinessProject): SwotDraft[] {
  const target = resolveAudienceLabel(project);
  const topSignal = project.market?.signals?.[0] || `Focused value proposition tailored for ${target}`;
  const topRisk = project.risks?.[0]?.title || "Buyer willingness to pay remains unverified by behavioral proof";
  const topPain = project.customer?.pains?.[0] || `Clear workflow bottleneck among ${target}`;
  const topCompetitor = project.competitors?.[0]?.name;
  const matchEvidence = (dims: string[]) =>
    (project.evidence ?? []).find((ev) => dims.includes(ev.dimension)) ?? null;

  const strengthEv = matchEvidence(["differentiation", "customer_problem"]);
  const weaknessEv = matchEvidence(["willingness_to_pay", "acquisition", "economics"]);
  const opportunityEv = matchEvidence(["market", "demand"]);
  const threatEv = matchEvidence(["differentiation", "market"]);

  return [
    {
      category: "strength",
      statement: `Focused wedge for ${target}: ${project.currentHypothesis?.statement || topSignal}`,
      evidenceId: strengthEv?.id ?? null,
    },
    {
      category: "weakness",
      statement: `Initial conviction rests on synthetic/desk context — ${topRisk.toLowerCase()}.`,
      evidenceId: weaknessEv?.id ?? null,
    },
    {
      category: "opportunity",
      statement: `Demand opening anchored by ${topPain.toLowerCase()} with direct pilot validation path.`,
      evidenceId: opportunityEv?.id ?? null,
    },
    {
      category: "threat",
      statement: topCompetitor
        ? `Switching inertia against ${topCompetitor} and status-quo spreadsheets/workflows.`
        : "Buyer inertia and status-quo workflows may delay urgency without measurable ROI.",
      evidenceId: threatEv?.id ?? null,
    },
  ];
}

export function buildInitialSwotEntries(project: BusinessProject): SwotEntry[] {
  return buildInitialSwotDrafts(project).map((draft, idx) => ({
    ...draft,
    id: `swot-init-${project.id}-${idx + 1}`,
    version: 0,
    evidenceStatus: draft.evidenceId
      ? project.evidence.find((e) => e.id === draft.evidenceId)?.status ?? null
      : null,
  }));
}

export async function ensureInitialSwotEntries(
  project: BusinessProject,
  service: SwotApi = swotService
): Promise<SwotEntry[]> {
  const existing = await service.list(project.id);
  if (existing.length > 0) return existing;

  const drafts = buildInitialSwotDrafts(project);
  let latest: SwotEntry[] = [];
  for (const draft of drafts) {
    latest = await service.create(project.id, draft);
  }
  return latest.length > 0 ? latest : buildInitialSwotEntries(project);
}

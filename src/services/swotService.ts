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

import { beforeEach, expect, it, vi } from "vitest";
import { swotMarkdown, swotService } from "./swotService";
import { activeAuthService, activeProjectService } from "./serviceFactory";
import { mockProjects } from "../mocks/mockProjects";

vi.mock("./serviceFactory", () => ({
  usesMockServices: true,
  activeAuthService: { getSession: vi.fn() },
  activeProjectService: { getProject: vi.fn() },
}));

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  vi.mocked(activeProjectService.getProject).mockResolvedValue(mockProjects[0]);
  vi.mocked(activeAuthService.getSession).mockResolvedValue(null);
});

it("exports all four categories and preserves unverified evidence status without executable markup", () => {
  const text = swotMarkdown("<Project>", [{ id: "s", category: "opportunity", statement: "<script>\n# Claim", evidenceId: "e", evidenceStatus: "user_supplied", version: 0 }]);
  for (const label of ["Strengths", "Weaknesses", "Opportunities", "Threats"]) expect(text).toContain(`## ${label}`);
  expect(text).toContain("status: user\\_supplied");
  expect(text).toContain("do not verify an assertion");
  expect(text).not.toContain("<script>");
  expect(text).not.toContain("\n# Claim");
});

it("persists demo assessments, rejects stale writes and keeps accounts separate", async () => {
  const project = mockProjects[0];
  const draft = { category: "strength" as const, statement: "Distribution", evidenceId: null };
  const [entry] = await swotService.create(project.id, draft);
  expect(await swotService.list(project.id)).toEqual([entry]);
  const [updated] = await swotService.update(project.id, entry, { ...draft, statement: "Revised" });
  expect(updated.version).toBe(1);
  await expect(swotService.update(project.id, entry, draft)).rejects.toThrow("SWOT changed");
  await expect(swotService.delete(project.id, entry)).rejects.toThrow("SWOT changed");
  vi.mocked(activeAuthService.getSession).mockResolvedValue({ user: { id: "another", name: "Another", email: "another@example.test", role: "founder", createdAt: "2026-10-20" }, token: "test", expiresAt: "2026-10-21" });
  expect(await swotService.list(project.id)).toEqual([]);
  vi.mocked(activeAuthService.getSession).mockResolvedValue(null);
  expect(await swotService.delete(project.id, updated)).toEqual([]);
});

it("does not accept a demo evidence link outside the project", async () => {
  await expect(swotService.create(mockProjects[0].id, { category: "threat", statement: "Risk", evidenceId: "foreign-evidence" })).rejects.toThrow("belonging to this project");
  expect(await swotService.list(mockProjects[0].id)).toEqual([]);
});

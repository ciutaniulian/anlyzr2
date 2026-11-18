import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { mockProjects } from "../../mocks/mockProjects";
import { ResearchView } from "./ResearchView";

vi.mock("../../services/serviceFactory", async (importOriginal) => ({
  ...await importOriginal<typeof import("../../services/serviceFactory")>(),
  usesMockServices: false,
}));

vi.mock("../../hooks/useResearchStatus", () => ({ useResearchStatus: () => ({
  status: { state: "configured", externalAvailable: true, syntheticAvailable: true },
  error: null, refresh: vi.fn(),
}) }));

it("shows a failed run and retries with actual added-evidence counts", async () => {
  const project = mockProjects[1];
  const result = { ...project, evidence: [...project.evidence, { ...project.evidence[0], id: "new-evidence" }] };
  const run = vi.fn().mockRejectedValueOnce(new Error("Provider unavailable; no evidence was added"))
    .mockResolvedValueOnce(result);
  render(<ResearchView project={project} onRunResearch={run} />);
  const button = screen.getByRole("button", { name: "Run external research" });
  await userEvent.click(button);
  expect(await screen.findByRole("alert")).toHaveTextContent("Provider unavailable");
  await userEvent.click(button);
  await waitFor(() => expect(screen.getByText("Market research complete")).toBeInTheDocument());
  expect(run).toHaveBeenCalledTimes(2);
  expect(run).toHaveBeenCalledWith(project.id, { provider: "verified" });
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  const dialog = screen.getByRole("dialog");
  expect(within(dialog).getByText("+1")).toBeInTheDocument();
  expect(within(dialog).queryByText("+100%")).not.toBeInTheDocument();
});

it("renders persisted findings with citations and omits placeholder scores", () => {
  const project = mockProjects[1];
  const source = {
    id: "public-pricing", projectId: project.id, title: "Published competitor pricing",
    type: "website", publisher: "vendor.example", url: "https://vendor.example/pricing",
    capturedAt: "2026-11-18T00:00:00Z", status: "retrieved", note: "",
  } as const;
  const finding = {
    id: "pricing-finding", projectId: project.id, sourceId: source.id, claimId: "pricing-claim",
    summary: "The vendor publishes a per-seat plan.", kind: "external_research",
    dimension: "willingness_to_pay", status: "inferred", strength: "medium", capturedAt: source.capturedAt,
  } as const;
  render(<ResearchView project={{ ...project, sources: [source], evidence: [finding] }} />);
  const pricing = screen.getByRole("heading", { name: "Pricing & Unit Economics" }).closest("section")!;
  expect(within(pricing).getByText(finding.summary)).toBeInTheDocument();
  expect(within(pricing).getByRole("link", { name: source.title })).toHaveAttribute("href", source.url);
  expect(screen.queryByText("50/100", { exact: false })).not.toBeInTheDocument();
  expect(screen.queryByText("TBD")).not.toBeInTheDocument();
});

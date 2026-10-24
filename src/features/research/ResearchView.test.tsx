import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { mockProjects } from "../../mocks/mockProjects";
import { ResearchView } from "./ResearchView";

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
  const button = screen.getByRole("button", { name: /Re-run synthetic research/i });
  await userEvent.click(button);
  expect(await screen.findByRole("alert")).toHaveTextContent("Provider unavailable");
  await userEvent.click(button);
  await waitFor(() => expect(screen.getByText("Market research complete")).toBeInTheDocument());
  expect(run).toHaveBeenCalledTimes(2);
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  const dialog = screen.getByRole("dialog");
  expect(within(dialog).getByText("+1")).toBeInTheDocument();
  expect(within(dialog).queryByText("+100%")).not.toBeInTheDocument();
});

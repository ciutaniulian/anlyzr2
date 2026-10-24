import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { mockProjects } from "../../mocks/mockProjects";
import type { SwotApi, SwotEntry } from "../../services/swotService";
import { SwotSection } from "./SwotSection";

const entry: SwotEntry = { id: "s", category: "strength", statement: "Distribution advantage", evidenceId: null, evidenceStatus: null, version: 0 };
function api(): SwotApi {
  return { list: vi.fn().mockResolvedValue([]), create: vi.fn().mockResolvedValue([entry]), update: vi.fn(), delete: vi.fn().mockResolvedValue([]) };
}

it("saves a manual assessment and reloads persisted entries", async () => {
  const service = api();
  render(<SwotSection project={mockProjects[0]} service={service} />);
  await waitFor(() => expect(screen.getByRole("button", { name: "Add SWOT entry" })).toBeEnabled());
  await userEvent.click(screen.getByRole("button", { name: "Add SWOT entry" }));
  await userEvent.type(screen.getByLabelText("Assessment"), entry.statement);
  await userEvent.click(screen.getByRole("button", { name: "Save SWOT entry" }));
  await waitFor(() => expect(service.create).toHaveBeenCalledWith(mockProjects[0].id, { category: "strength", statement: entry.statement, evidenceId: null }));
  expect(await screen.findByText(entry.statement)).toBeInTheDocument();
  vi.mocked(service.list).mockResolvedValue([entry]);
  await userEvent.click(screen.getByRole("button", { name: "Reload SWOT" }));
  await waitFor(() => expect(service.list).toHaveBeenCalledTimes(2));
});

it("retains an edited draft on conflict and requires confirmation before deleting", async () => {
  const service = api();
  vi.mocked(service.list).mockResolvedValue([entry]);
  vi.mocked(service.update).mockRejectedValue(new Error("SWOT changed; reload before saving"));
  render(<SwotSection project={mockProjects[0]} service={service} />);
  await userEvent.click(await screen.findByRole("button", { name: `Edit SWOT: ${entry.statement}` }));
  await userEvent.clear(screen.getByLabelText("Assessment"));
  await userEvent.type(screen.getByLabelText("Assessment"), "Retain this draft");
  await userEvent.click(screen.getByRole("button", { name: "Save SWOT entry" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("SWOT changed");
  expect(screen.getByLabelText("Assessment")).toHaveValue("Retain this draft");
  await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  await userEvent.click(screen.getByRole("button", { name: `Delete SWOT: ${entry.statement}` }));
  expect(service.delete).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole("button", { name: "Delete entry" }));
  await waitFor(() => expect(service.delete).toHaveBeenCalledWith(mockProjects[0].id, entry));
});

it("shows a load failure with a working reload action", async () => {
  const service = api();
  vi.mocked(service.list).mockRejectedValueOnce(new Error("Offline"));
  render(<SwotSection project={mockProjects[0]} service={service} />);
  expect(await screen.findByRole("alert")).toHaveTextContent("Offline");
  await userEvent.click(screen.getByRole("button", { name: "Reload SWOT" }));
  await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
});

it("allows read-only inspection and export without exposing mutation controls", async () => {
  const service = api();
  vi.mocked(service.list).mockResolvedValue([entry]);
  render(<SwotSection project={mockProjects[0]} service={service} canEdit={false} />);
  expect(await screen.findByText(entry.statement)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Export SWOT" })).toBeEnabled();
  expect(screen.queryByRole("button", { name: "Add SWOT entry" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: `Edit SWOT: ${entry.statement}` })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: `Delete SWOT: ${entry.statement}` })).not.toBeInTheDocument();
});

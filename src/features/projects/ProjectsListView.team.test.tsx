import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { createMockProject } from "../../mocks/mockProjects";
import { httpTeamService } from "../../services/http/httpTeamService";
import { ProjectsListView } from "./ProjectsListView";

vi.mock("../../services/serviceFactory", () => ({ usesMockServices: false }));
vi.mock("../../services/http/httpTeamService", () => ({ httpTeamService: { listWorkspaces: vi.fn() } }));

it("creates a scenario in a joined workspace and identifies it in both list views", async () => {
  vi.mocked(httpTeamService.listWorkspaces).mockResolvedValue([
    { ownerId: "mine", ownerName: "Me", tier: "team", role: "owner", permissions: ["PROJECT_READ", "PROJECT_WRITE"] },
    { ownerId: "shared", ownerName: "Alex", tier: "team", role: "member", permissions: ["PROJECT_READ", "PROJECT_WRITE"] },
  ]);
  const project = { ...createMockProject({ idea: "Shared idea", targetCustomer: "Teams" }), workspaceOwnerId: "shared" };
  const onCreate = vi.fn().mockResolvedValue(undefined);
  render(<ProjectsListView projects={[project]} onCreate={onCreate} onOpen={vi.fn()} error={null} />);

  expect(await screen.findByText(/Alex's workspace/i)).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: /Grid View/i }));
  expect(screen.getByText(/Alex's workspace/i)).toBeInTheDocument();

  await userEvent.click(screen.getByRole("button", { name: /New idea scenario/i }));
  await userEvent.selectOptions(await screen.findByRole("combobox", { name: /Create in workspace/i }), "shared");
  await userEvent.type(screen.getByRole("textbox", { name: /Business idea/i }), "New shared idea");
  await userEvent.click(screen.getByRole("button", { name: /Analyze this idea/i }));
  await waitFor(() => expect(onCreate).toHaveBeenCalledWith(expect.objectContaining({ workspaceOwnerId: "shared" })));
});

it("offers administrators and custom writers as creation destinations while excluding observers", async () => {
  vi.mocked(httpTeamService.listWorkspaces).mockResolvedValue([
    { ownerId: "mine", ownerName: "Me", tier: "team", role: "owner", permissions: ["PROJECT_READ", "PROJECT_WRITE"] },
    { ownerId: "admin-space", ownerName: "Admin", tier: "team", role: "administrator", permissions: ["PROJECT_READ", "PROJECT_WRITE"] },
    { ownerId: "reader-space", ownerName: "Reader", tier: "team", role: "observer", permissions: ["PROJECT_READ"] },
  ]);
  render(<ProjectsListView projects={[]} onCreate={vi.fn()} onOpen={vi.fn()} error={null} />);
  await userEvent.click(screen.getAllByRole("button", { name: /New idea scenario|Create.*scenario/i })[0]);
  expect(await screen.findByRole("option", { name: /Admin's Team workspace/i })).toBeInTheDocument();
  expect(screen.queryByRole("option", { name: /Reader's Team workspace/i })).not.toBeInTheDocument();
});

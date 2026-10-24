import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { ITeamService, TeamWorkspace } from "../../../services/teamContracts";
import { TeamWorkspaceSection } from "./TeamWorkspaceSection";

const ownerTeam: TeamWorkspace = {
  ownerId: "owner-1",
  tier: "team",
  role: "owner",
  members: [{ userId: "owner-1", email: "owner@example.com", name: "Owner", role: "owner", joinedAt: "2026-09-30T00:00:00Z" }],
  invitations: [], permissions: ["PROJECT_READ"], roles: [{ id: "member", name: "Member", permissions: ["PROJECT_READ"], builtIn: true }],
};

function teamService(team = ownerTeam): ITeamService {
  return {
    getTeam: vi.fn().mockResolvedValue(team),
    listWorkspaces: vi.fn().mockResolvedValue([{ ownerId: team.ownerId, ownerName: "Owner", tier: team.tier, role: team.role, permissions: team.permissions }]),
    invite: vi.fn().mockResolvedValue({ id: "invite-1", email: "new@example.com", status: "pending", expiresAt: "2026-10-07T00:00:00Z", createdAt: "2026-09-30T00:00:00Z" }),
    revokeInvitation: vi.fn().mockResolvedValue(undefined),
    removeMember: vi.fn().mockResolvedValue(undefined),
    leaveWorkspace: vi.fn().mockResolvedValue(undefined),
    declineInvitation: vi.fn().mockResolvedValue(undefined),
    changeMemberRole: vi.fn().mockResolvedValue(undefined), saveRole: vi.fn(), deleteRole: vi.fn().mockResolvedValue(undefined),
    acceptInvitation: vi.fn().mockResolvedValue(team),
  };
}

describe("TeamWorkspaceSection", () => {
  it("creates and edits a custom role with mandatory read access, then deletes it explicitly", async () => {
    const service = teamService();
    const custom = { id: "observer", name: "Observer", permissions: ["PROJECT_READ"] as const, builtIn: false };
    vi.mocked(service.saveRole).mockImplementation(async (_owner, name, permissions) => {
      const role = { ...custom, name, permissions };
      vi.mocked(service.getTeam).mockResolvedValue({ ...ownerTeam, roles: [...ownerTeam.roles, role] });
      return role;
    });
    render(<TeamWorkspaceSection accountId="owner-1" service={service} />);
    await userEvent.type(await screen.findByRole("textbox", { name: "Role name" }), "Observer");
    expect(screen.getByRole("checkbox", { name: "Read projects" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Create role" }));
    await waitFor(() => expect(service.saveRole).toHaveBeenCalledWith("owner-1", "Observer", ["PROJECT_READ"], undefined));
    await userEvent.click(await screen.findByRole("button", { name: "Edit Observer" }));
    await userEvent.click(screen.getByRole("checkbox", { name: "Edit projects and evidence" }));
    await userEvent.click(screen.getByRole("button", { name: "Save role changes" }));
    await waitFor(() => expect(service.saveRole).toHaveBeenLastCalledWith("owner-1", "Observer", ["PROJECT_READ", "PROJECT_WRITE"], "observer"));
    vi.spyOn(window, "confirm").mockReturnValue(true);
    await userEvent.click(await screen.findByRole("button", { name: "Delete Observer" }));
    await waitFor(() => expect(service.deleteRole).toHaveBeenCalledWith("owner-1", "observer"));
  });

  it("lets administrators invite members but hides administrator promotion and role definitions", async () => {
    const adminTeam: TeamWorkspace = { ...ownerTeam, role: "administrator", permissions: ["PROJECT_READ", "TEAM_MANAGE"],
      roles: [...ownerTeam.roles, { id: "administrator", name: "Administrator", permissions: ["PROJECT_READ", "TEAM_MANAGE"], builtIn: true }],
      members: [...ownerTeam.members, { userId: "other", name: "Teammate", email: "other@example.com", role: "member", joinedAt: "2026-10-20" }] };
    const service = teamService(adminTeam);
    render(<TeamWorkspaceSection accountId="admin" service={service} />);
    expect(await screen.findByRole("button", { name: "Send invitation" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Create role" })).not.toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Administrator" })).not.toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Role for other@example.com" })).toBeInTheDocument();
  });

  it("creates an invitation only after the owner submits an email and the server confirms", async () => {
    const service = teamService();
    const onNotice = vi.fn();
    render(<TeamWorkspaceSection accountId="owner-1" service={service} onNotice={onNotice} />);
    await screen.findByText(/You own this workspace/i);
    await userEvent.type(screen.getByRole("textbox", { name: /Invite by email/i }), "NEW@example.com");
    await userEvent.click(screen.getByRole("button", { name: /Send invitation/i }));

    await waitFor(() => expect(service.invite).toHaveBeenCalledWith("new@example.com", "owner-1", "member"));
    expect(onNotice).toHaveBeenCalledWith(expect.stringMatching(/Invitation created/i));
  });

  it("shows every joined workspace and forbids member invitation controls", async () => {
    const joined: TeamWorkspace = { ...ownerTeam, ownerId: "owner-2", role: "member" };
    const service = teamService(ownerTeam);
    vi.mocked(service.listWorkspaces).mockResolvedValue([
      { ownerId: "owner-1", ownerName: "My workspace", tier: "team", role: "owner", permissions: ["PROJECT_READ", "PROJECT_WRITE"] },
      { ownerId: "owner-2", ownerName: "Shared workspace", tier: "team", role: "member", permissions: ["PROJECT_READ", "PROJECT_WRITE"] },
    ]);
    vi.mocked(service.getTeam).mockImplementation(async (ownerId) => ownerId === "owner-2" ? joined : ownerTeam);
    render(<TeamWorkspaceSection accountId="owner-1" service={service} />);
    await screen.findByRole("combobox", { name: /Workspace/i });
    await userEvent.selectOptions(screen.getByRole("combobox", { name: /Workspace/i }), "owner-2");

    await screen.findByText(/You are a member of this workspace/i);
    expect(screen.queryByRole("button", { name: /Send invitation/i })).not.toBeInTheDocument();
    expect(screen.getByText(/Projects from all joined workspaces/i)).toBeInTheDocument();
  });

  it("shows failed delivery and offers a fresh invitation without claiming email was sent", async () => {
    const failed = { id: "invite-1", email: "new@example.com", status: "delivery_failed", expiresAt: "2026-10-07T00:00:00Z", createdAt: "2026-09-30T00:00:00Z" };
    const service = teamService({ ...ownerTeam, invitations: [failed] });
    vi.mocked(service.invite).mockResolvedValue(failed);
    const onNotice = vi.fn();
    render(<TeamWorkspaceSection accountId="owner-1" service={service} onNotice={onNotice} />);

    await userEvent.click(await screen.findByRole("button", { name: /Retry invitation/i }));

    await waitFor(() => expect(service.invite).toHaveBeenCalledWith("new@example.com", "owner-1", "member"));
    expect(await screen.findByRole("alert")).toHaveTextContent(/Email delivery failed/i);
    expect(onNotice).not.toHaveBeenCalled();
  });

  it("lets a member leave and reloads their own workspace", async () => {
    const joined: TeamWorkspace = { ...ownerTeam, ownerId: "owner-2", role: "member" };
    const service = teamService(ownerTeam);
    vi.mocked(service.listWorkspaces).mockResolvedValue([
      { ownerId: "owner-1", ownerName: "Mine", tier: "team", role: "owner", permissions: ["PROJECT_READ", "PROJECT_WRITE"] },
      { ownerId: "owner-2", ownerName: "Shared", tier: "team", role: "member", permissions: ["PROJECT_READ", "PROJECT_WRITE"] },
    ]);
    vi.mocked(service.getTeam).mockImplementation(async (ownerId) => ownerId === "owner-2" ? joined : ownerTeam);
    const onWorkspaceChanged = vi.fn().mockResolvedValue(undefined);
    vi.mocked(service.leaveWorkspace).mockImplementation(async () => {
      vi.mocked(service.listWorkspaces).mockResolvedValue([{ ownerId: "owner-1", ownerName: "Mine", tier: "team", role: "owner", permissions: ["PROJECT_READ", "PROJECT_WRITE"] }]);
    });
    vi.spyOn(window, "confirm").mockReturnValue(true);
    render(<TeamWorkspaceSection accountId="owner-1" service={service} onWorkspaceChanged={onWorkspaceChanged} />);
    await userEvent.selectOptions(await screen.findByRole("combobox", { name: /Workspace/i }), "owner-2");
    await userEvent.click(await screen.findByRole("button", { name: /Leave workspace/i }));

    await waitFor(() => expect(service.leaveWorkspace).toHaveBeenCalledWith("owner-2"));
    await screen.findByText(/You own this workspace/i);
    expect(screen.queryByRole("combobox", { name: /Workspace/i })).not.toBeInTheDocument();
    expect(onWorkspaceChanged).toHaveBeenCalledOnce();
  });
});

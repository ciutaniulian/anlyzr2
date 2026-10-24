import type { ITeamService, TeamInvitation, TeamWorkspace, TeamWorkspaceSummary, TeamPermission, TeamRole } from "../teamContracts";
import { httpFetch } from "./httpClient";

export class HttpTeamService implements ITeamService {
  getTeam(ownerId?: string): Promise<TeamWorkspace> {
    return httpFetch<TeamWorkspace>(ownerId ? `/api/team?ownerId=${encodeURIComponent(ownerId)}` : "/api/team");
  }

  async listWorkspaces(): Promise<TeamWorkspaceSummary[]> {
    const result = await httpFetch<{ workspaces: TeamWorkspaceSummary[] }>("/api/team/workspaces");
    return result.workspaces;
  }

  invite(email: string, ownerId?: string, role?: string): Promise<TeamInvitation> {
    return httpFetch<TeamInvitation>("/api/team/invitations", {
      method: "POST",
      body: JSON.stringify({ email: email.trim().toLowerCase(), ownerId, role }),
    });
  }

  async revokeInvitation(id: string): Promise<void> {
    await httpFetch<void>(`/api/team/invitations/${encodeURIComponent(id)}`, { method: "DELETE" });
  }

  async removeMember(userId: string, ownerId?: string): Promise<void> {
    await httpFetch<void>(`/api/team/members/${encodeURIComponent(userId)}${ownerId ? `?ownerId=${encodeURIComponent(ownerId)}` : ""}`, { method: "DELETE" });
  }

  async changeMemberRole(userId: string, ownerId: string, role: string): Promise<void> {
    await httpFetch<void>(`/api/team/members/${encodeURIComponent(userId)}/role`, { method: "PATCH", body: JSON.stringify({ ownerId, role }) });
  }

  saveRole(ownerId: string, name: string, permissions: TeamPermission[], id?: string): Promise<TeamRole> {
    return httpFetch<TeamRole>(`/api/team/roles${id ? `/${encodeURIComponent(id)}` : ""}`, {
      method: id ? "PUT" : "POST", body: JSON.stringify({ ownerId, name, permissions }),
    });
  }

  async deleteRole(ownerId: string, id: string): Promise<void> {
    await httpFetch<void>(`/api/team/roles/${encodeURIComponent(id)}?ownerId=${encodeURIComponent(ownerId)}`, { method: "DELETE" });
  }

  async leaveWorkspace(ownerId: string): Promise<void> {
    await httpFetch<void>(`/api/team/workspaces/${encodeURIComponent(ownerId)}/leave`, { method: "POST" });
  }

  acceptInvitation(token: string): Promise<TeamWorkspace> {
    return httpFetch<TeamWorkspace>("/api/team/invitations/accept", {
      method: "POST",
      body: JSON.stringify({ token }),
    });
  }

  async declineInvitation(token: string): Promise<void> {
    await httpFetch<void>("/api/team/invitations/decline", {
      method: "POST",
      body: JSON.stringify({ token }),
    });
  }
}

export const httpTeamService = new HttpTeamService();

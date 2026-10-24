export const TEAM_PERMISSIONS = ["PROJECT_READ", "PROJECT_WRITE", "RESEARCH_RUN", "BOARD_RUN", "OUTREACH_SEND", "TEAM_MANAGE"] as const;
export type TeamPermission = typeof TEAM_PERMISSIONS[number];
export interface TeamRole {
  id: string;
  name: string;
  permissions: TeamPermission[];
  builtIn: boolean;
}
export interface TeamMember {
  userId: string;
  email: string;
  name: string;
  role: string;
  joinedAt: string;
}

export interface TeamInvitation {
  id: string;
  email: string;
  status: string;
  expiresAt: string;
  createdAt: string;
  role?: string;
}

export interface TeamWorkspace {
  ownerId: string;
  tier: "free" | "builder" | "pro" | "team";
  role: string;
  members: TeamMember[];
  invitations: TeamInvitation[];
  permissions: TeamPermission[];
  roles: TeamRole[];
}

export interface TeamWorkspaceSummary {
  ownerId: string;
  ownerName: string;
  tier: TeamWorkspace["tier"];
  role: TeamWorkspace["role"];
  permissions: TeamPermission[];
}

export interface ITeamService {
  getTeam(ownerId?: string): Promise<TeamWorkspace>;
  listWorkspaces(): Promise<TeamWorkspaceSummary[]>;
  invite(email: string, ownerId?: string, role?: string): Promise<TeamInvitation>;
  revokeInvitation(id: string): Promise<void>;
  removeMember(userId: string, ownerId?: string): Promise<void>;
  changeMemberRole(userId: string, ownerId: string, role: string): Promise<void>;
  saveRole(ownerId: string, name: string, permissions: TeamPermission[], id?: string): Promise<TeamRole>;
  deleteRole(ownerId: string, id: string): Promise<void>;
  leaveWorkspace(ownerId: string): Promise<void>;
  acceptInvitation(token: string): Promise<TeamWorkspace>;
  declineInvitation(token: string): Promise<void>;
}

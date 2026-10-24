import { useCallback, useEffect, useRef, useState } from "react";
import { TEAM_PERMISSIONS, type TeamPermission, type TeamRole, type ITeamService, type TeamWorkspace, type TeamWorkspaceSummary } from "../../../services/teamContracts";
import { httpTeamService } from "../../../services/http/httpTeamService";
import { usesMockServices } from "../../../services/serviceFactory";

const permissionLabels: Record<TeamPermission, string> = {
  PROJECT_READ: "Read projects",
  PROJECT_WRITE: "Edit projects and evidence",
  RESEARCH_RUN: "Run research and reply synthesis",
  BOARD_RUN: "Run and manage validation boards",
  OUTREACH_SEND: "Approve, send and retry outreach",
  TEAM_MANAGE: "Manage team members and invitations",
};

interface TeamWorkspaceSectionProps {
  accountId?: string;
  emailFlowsEnabled?: boolean;
  service?: ITeamService | null;
  onNotice?: (message: string) => void;
  onUpgrade?: () => void;
  onWorkspaceChanged?: () => Promise<void>;
}

export function TeamWorkspaceSection({
  accountId,
  emailFlowsEnabled = true,
  service = usesMockServices ? null : httpTeamService,
  onNotice,
  onUpgrade,
  onWorkspaceChanged,
}: TeamWorkspaceSectionProps) {
  const [team, setTeam] = useState<TeamWorkspace | null>(null);
  const [workspaces, setWorkspaces] = useState<TeamWorkspaceSummary[]>([]);
  const [selectedOwnerId, setSelectedOwnerId] = useState<string | null>(null);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("member");
  const [editingRole, setEditingRole] = useState<TeamRole | null>(null);
  const [roleName, setRoleName] = useState("");
  const [rolePermissions, setRolePermissions] = useState<TeamPermission[]>(["PROJECT_READ"]);
  const [loading, setLoading] = useState(Boolean(service));
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const generation = useRef(0);

  const load = useCallback(async (ownerId?: string) => {
    if (!service) return;
    const request = ++generation.current;
    setLoading(true);
    setError(null);
    try {
      const [nextTeam, nextWorkspaces] = await Promise.all([
        service.getTeam(ownerId),
        service.listWorkspaces(),
      ]);
      if (request !== generation.current) return;
      setTeam(nextTeam);
      setWorkspaces(nextWorkspaces);
      setSelectedOwnerId(nextTeam.ownerId);
      setInviteRole("member");
      setEditingRole(null);
      setRoleName("");
      setRolePermissions(["PROJECT_READ"]);
    } catch (cause) {
      if (request === generation.current) setError(cause instanceof Error ? cause.message : "Could not load workspaces.");
    } finally {
      if (request === generation.current) setLoading(false);
    }
  }, [service]);

  useEffect(() => {
    setTeam(null);
    setWorkspaces([]);
    setSelectedOwnerId(null);
    if (service) void load();
    return () => { generation.current += 1; };
  }, [accountId, service, load]);

  async function act(name: string, action: () => Promise<void>, success: string) {
    if (!service || !team) return;
    setBusy(name);
    setError(null);
    try {
      await action();
      await load(team.ownerId);
      onNotice?.(success);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The workspace change failed. Please retry.");
    } finally {
      setBusy(null);
    }
  }

  async function sendInvite(email: string, role = inviteRole) {
    if (!service || !team || !emailFlowsEnabled) return;
    setBusy("invite");
    setError(null);
    try {
      const invitation = await service.invite(email, team.ownerId, role);
      await load(team.ownerId);
      if (invitation.status === "delivery_failed") {
        setError(`Email delivery failed for ${email}. Check the email provider and retry the invitation.`);
      } else {
        setInviteEmail("");
        onNotice?.(`Invitation created for ${email}. The email link must be accepted by that account.`);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The invitation failed. Please retry.");
    } finally {
      setBusy(null);
    }
  }

  async function leaveWorkspace() {
    if (!service || !team || team.role === "owner") return;
    setBusy("leave");
    setError(null);
    try {
      await service.leaveWorkspace(team.ownerId);
      await load();
      await onWorkspaceChanged?.();
      onNotice?.("You left the workspace.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not leave the workspace. Please retry.");
    } finally {
      setBusy(null);
    }
  }

  const canManage = team?.tier === "team" && (team.role === "owner" || team.permissions.includes("TEAM_MANAGE"));
  const canAssign = (role: TeamRole | undefined) => Boolean(role && (team?.role === "owner" || (role.id !== "administrator" && role.permissions.every((permission) => team?.permissions.includes(permission)))));
  const canManageMember = (userId: string, role: string) => Boolean(canManage && userId !== accountId && role !== "owner" && (team?.role === "owner" || role !== "administrator" && canAssign(team!.roles.find((item) => item.id === role))));
  const roleLabel = (key: string) => key === "owner" ? "Owner" : team?.roles.find((role) => role.id === key)?.name ?? key;

  return (
    <section className="panel" aria-label="Team workspaces">
      <header className="panel-header">
        <div>
          <h2>Team Workspaces</h2>
          <span>Manage workspaces you own or have joined</span>
        </div>
      </header>
      <div className="panel-body" style={{ display: "grid", gap: 16, padding: 20 }}>
        {!service && <p>Team workspaces are available with a connected production account.</p>}
        {service && loading && !team && <p role="status">Loading workspaces…</p>}
        {error && <div role="alert" style={{ color: "var(--bad)" }}>
          {error} <button type="button" onClick={() => void load(selectedOwnerId || undefined)}>Retry</button>
        </div>}
        {service && workspaces.length > 1 && (
          <label>
            <span style={{ display: "block", marginBottom: 6 }}>Workspace</span>
            <select
              aria-label="Workspace"
              value={selectedOwnerId ?? ""}
              disabled={loading || Boolean(busy)}
              onChange={(event) => void load(event.target.value)}
            >
              {workspaces.map((workspace) => (
                <option key={workspace.ownerId} value={workspace.ownerId}>
                  {workspace.ownerName} · {workspace.role === "owner" ? "Owned" : "Member"}
                </option>
              ))}
            </select>
          </label>
        )}
        {team && <>
          <p style={{ margin: 0 }}>
            {team.role === "owner" ? "You own this workspace." : "You are a member of this workspace."}
            {" "}Projects from all joined workspaces appear in your Projects list.
          </p>
          {team.role !== "owner" && <button type="button" className="btn-subtle-danger" disabled={Boolean(busy)} onClick={() => {
            if (window.confirm("Leave this workspace? You will lose access to its projects.")) void leaveWorkspace();
          }}>Leave workspace</button>}
          {team.role === "owner" && team.tier !== "team" && (
            <div>
              <p>Invite and member management requires an active Team plan.</p>
              {onUpgrade && <button type="button" className="primary-action" onClick={onUpgrade}>View Team plan</button>}
            </div>
          )}
          {canManage && !emailFlowsEnabled && <p>Email invitations are unavailable. Contact the operator for test access.</p>}
          {canManage && emailFlowsEnabled && (
            <form onSubmit={(event) => {
              event.preventDefault();
              const email = inviteEmail.trim().toLowerCase();
              if (!email) return;
              void sendInvite(email, inviteRole);
            }} style={{ display: "flex", flexWrap: "wrap", alignItems: "end", gap: 8 }}>
              <label style={{ flex: "1 1 220px" }}>
                <span style={{ display: "block", marginBottom: 6 }}>Invite by email</span>
                <input type="email" required value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} placeholder="teammate@example.com" />
              </label>
              <label>
                <span style={{ display: "block", marginBottom: 6 }}>Invitation role</span>
                <select aria-label="Invitation role" value={inviteRole} onChange={(event) => setInviteRole(event.target.value)} disabled={Boolean(busy)}>
                  {team.roles.filter(canAssign).map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
                </select>
              </label>
              <button type="submit" className="primary-action" disabled={Boolean(busy)}>Send invitation</button>
            </form>
          )}
          <div>
            <h3>Members</h3>
            <ul style={{ display: "grid", gap: 8, paddingLeft: 20 }}>
              {team.members.map((member) => <li key={member.userId}>
                <strong>{member.name || member.email}</strong> · {member.email} · {roleLabel(member.role)}
                {canManageMember(member.userId, member.role) && (
                  <span style={{ display: "inline-flex", flexWrap: "wrap", gap: 8, marginLeft: 8 }}>
                  <select aria-label={`Role for ${member.email}`} value={member.role} disabled={Boolean(busy)} onChange={(event) => {
                    const role = event.target.value;
                    void act(`role:${member.userId}`, () => service!.changeMemberRole(member.userId, team.ownerId, role), `Role updated for ${member.email}.`);
                  }}>
                    {team.roles.filter(canAssign).map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
                  </select>
                  <button type="button" className="btn-danger" style={{ marginLeft: 8 }} disabled={Boolean(busy)} onClick={() => {
                    if (window.confirm(`Remove ${member.email} from this workspace?`)) {
                      void act(`member:${member.userId}`, () => service!.removeMember(member.userId, team.ownerId), `${member.email} removed from this workspace.`);
                    }
                  }}>Remove</button>
                  </span>
                )}
              </li>)}
            </ul>
          </div>
          {team.role === "owner" && team.tier === "team" && <div>
            <h3>Custom roles</h3>
            <p>Every role can read workspace projects. Grant additional capabilities below. Billing, ownership, deletion and public report sharing remain with the owner.</p>
            {team.roles.filter((role) => !role.builtIn).length === 0 ? <p>No custom roles yet.</p> : <ul style={{ paddingLeft: 20 }}>
              {team.roles.filter((role) => !role.builtIn).map((role) => <li key={role.id} style={{ marginBottom: 8 }}>
                <strong>{role.name}</strong> � {role.permissions.map((permission) => permissionLabels[permission]).join(", ")}
                <button type="button" className="btn-secondary" disabled={Boolean(busy)} onClick={() => { setEditingRole(role); setRoleName(role.name); setRolePermissions(role.permissions); }}>Edit {role.name}</button>
                <button type="button" className="btn-subtle-danger" disabled={Boolean(busy)} onClick={() => {
                  if (window.confirm(`Delete ${role.name}? Reassign its members and revoke invitations first.`)) void act(`delete-role:${role.id}`, () => service!.deleteRole(team.ownerId, role.id), "Role deleted.");
                }}>Delete {role.name}</button>
              </li>)}
            </ul>}
            <form aria-label="Custom role" onSubmit={(event) => {
              event.preventDefault();
              void act("save-role", async () => { await service!.saveRole(team.ownerId, roleName.trim(), rolePermissions, editingRole?.id); }, "Custom role saved.");
            }} style={{ display: "grid", gap: 12 }}>
              <label>Role name<input required maxLength={60} value={roleName} onChange={(event) => setRoleName(event.target.value)} disabled={Boolean(busy)} /></label>
              <fieldset disabled={Boolean(busy)} style={{ display: "grid", gap: 8, margin: 0, border: "1px solid var(--line)", borderRadius: 8, padding: 12 }}>
                <legend>Capabilities</legend>
                {TEAM_PERMISSIONS.map((permission) => <label key={permission} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <input type="checkbox" checked={rolePermissions.includes(permission)} disabled={permission === "PROJECT_READ"} onChange={(event) => setRolePermissions((current) => event.target.checked ? [...current, permission] : current.filter((item) => item !== permission))} />
                  {permissionLabels[permission]}
                </label>)}
              </fieldset>
              <div style={{ display: "flex", gap: 8 }}>
                <button type="submit" className="primary-action" disabled={Boolean(busy) || !roleName.trim()}>{editingRole ? "Save role changes" : "Create role"}</button>
                {editingRole && <button type="button" className="btn-secondary" disabled={Boolean(busy)} onClick={() => { setEditingRole(null); setRoleName(""); setRolePermissions(["PROJECT_READ"]); }}>Cancel role edit</button>}
              </div>
            </form>
          </div>}
          {canManage && <div>
            <h3>Invitations</h3>
            {team.invitations.length === 0 ? <p>No invitations yet.</p> : <ul style={{ display: "grid", gap: 8, paddingLeft: 20 }}>
              {team.invitations.map((invitation) => <li key={invitation.id}>
                {invitation.email} · {invitation.status} · expires {new Date(invitation.expiresAt).toLocaleDateString()}
                {invitation.status === "pending" && canAssign(team.roles.find((role) => role.id === (invitation.role ?? "member"))) && <button type="button" className="btn-secondary" style={{ marginLeft: 8 }} disabled={Boolean(busy)} onClick={() => void act(`invitation:${invitation.id}`, () => service!.revokeInvitation(invitation.id), `Invitation for ${invitation.email} revoked.`)}>Revoke</button>}
                {invitation.status === "delivery_failed" && canAssign(team.roles.find((role) => role.id === (invitation.role ?? "member"))) && <button type="button" className="btn-secondary" style={{ marginLeft: 8 }} disabled={Boolean(busy)} onClick={() => void sendInvite(invitation.email, invitation.role ?? "member")}>Retry invitation</button>}
              </li>)}
            </ul>}
          </div>}
        </>}
      </div>
    </section>
  );
}

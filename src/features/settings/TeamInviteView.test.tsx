import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { ITeamService, TeamWorkspace } from "../../services/teamContracts";
import { TeamInviteView } from "./TeamInviteView";

const joinedTeam: TeamWorkspace = {
  ownerId: "owner-2", tier: "team", role: "member", members: [], invitations: [], permissions: ["PROJECT_READ"], roles: [{ id: "member", name: "Member", permissions: ["PROJECT_READ"], builtIn: true }],
};

function service(): ITeamService {
  return {
    getTeam: vi.fn(), listWorkspaces: vi.fn(), invite: vi.fn(), revokeInvitation: vi.fn(), removeMember: vi.fn(), leaveWorkspace: vi.fn(), declineInvitation: vi.fn().mockResolvedValue(undefined),
    changeMemberRole: vi.fn().mockResolvedValue(undefined), saveRole: vi.fn(), deleteRole: vi.fn().mockResolvedValue(undefined),
    acceptInvitation: vi.fn().mockResolvedValue(joinedTeam),
  };
}

describe("TeamInviteView", () => {
  it("accepts only after an explicit click and waits for refreshed account data", async () => {
    const teamService = service();
    const onAccepted = vi.fn().mockResolvedValue(undefined);
    render(<TeamInviteView token="secret-invite" service={teamService} onAccepted={onAccepted} onSwitchAccount={vi.fn()} />);

    expect(teamService.acceptInvitation).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: /Accept invitation/i }));
    await waitFor(() => expect(teamService.acceptInvitation).toHaveBeenCalledWith("secret-invite"));
    expect(onAccepted).toHaveBeenCalledOnce();
  });

  it("preserves the invitation for recovery after an account mismatch", async () => {
    const teamService = service();
    vi.mocked(teamService.acceptInvitation).mockRejectedValue(new Error("Invited email does not match this account"));
    const onAccepted = vi.fn();
    const onSwitchAccount = vi.fn().mockResolvedValue(undefined);
    render(<TeamInviteView token="secret-invite" service={teamService} onAccepted={onAccepted} onSwitchAccount={onSwitchAccount} />);

    await userEvent.click(screen.getByRole("button", { name: /Accept invitation/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/email does not match/i);
    expect(onAccepted).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: /Sign in with invited account/i }));
    expect(onSwitchAccount).toHaveBeenCalledOnce();
  });

  it("declines the invitation before leaving the invite page", async () => {
    const teamService = service();
    const onDecline = vi.fn();
    render(<TeamInviteView token="secret-invite" service={teamService} onAccepted={vi.fn()} onSwitchAccount={vi.fn()} onDecline={onDecline} />);

    await userEvent.click(screen.getByRole("button", { name: /Decline invitation/i }));
    await waitFor(() => expect(teamService.declineInvitation).toHaveBeenCalledWith("secret-invite"));
    expect(onDecline).toHaveBeenCalledOnce();
  });

  it("keeps the invitation available when decline fails", async () => {
    const teamService = service();
    vi.mocked(teamService.declineInvitation).mockRejectedValue(new Error("Please sign in with the invited account"));
    const onDecline = vi.fn();
    render(<TeamInviteView token="secret-invite" service={teamService} onAccepted={vi.fn()} onSwitchAccount={vi.fn()} onDecline={onDecline} />);

    await userEvent.click(screen.getByRole("button", { name: /Decline invitation/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/invited account/i);
    expect(onDecline).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: /Decline invitation/i })).toBeEnabled();
  });
});

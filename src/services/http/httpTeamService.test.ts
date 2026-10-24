import { afterEach, describe, expect, it, vi } from "vitest";
import { HttpTeamService } from "./httpTeamService";

afterEach(() => vi.unstubAllGlobals());

describe("HttpTeamService", () => {
  it("sends workspace and role on every management mutation", async () => {
    const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(new Response("{}", { status: 200 })));
    vi.stubGlobal("fetch", fetchMock);
    const service = new HttpTeamService();
    await service.invite("Member@example.com", "owner/2", "observer");
    await service.changeMemberRole("member/1", "owner/2", "observer");
    await service.saveRole("owner/2", "Observer", ["PROJECT_READ"], "observer");
    await service.deleteRole("owner/2", "observer");
    await service.removeMember("member/1", "owner/2");
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ email: "member@example.com", ownerId: "owner/2", role: "observer" });
    expect(fetchMock.mock.calls[1][0]).toMatch(/\/members\/member%2F1\/role$/);
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ ownerId: "owner/2", role: "observer" });
    expect(fetchMock.mock.calls[2][1].method).toBe("PUT");
    expect(fetchMock.mock.calls[3][0]).toMatch(/\/roles\/observer\?ownerId=owner%2F2$/);
    expect(fetchMock.mock.calls[4][0]).toMatch(/\/members\/member%2F1\?ownerId=owner%2F2$/);
  });
  it("addresses selected workspaces and sends opaque invite tokens only to acceptance", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ workspaces: [{ ownerId: "owner-2", ownerName: "Other", tier: "team", role: "member" }] }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ownerId: "owner-2", tier: "team", role: "member", members: [], invitations: [] }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ownerId: "owner-2", tier: "team", role: "member", members: [], invitations: [] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const service = new HttpTeamService();

    expect(await service.listWorkspaces()).toHaveLength(1);
    await service.getTeam("owner-2");
    await service.acceptInvitation("opaque-secret");

    expect(fetchMock.mock.calls[1][0]).toMatch(/\/api\/team\?ownerId=owner-2$/);
    expect(fetchMock.mock.calls[2][0]).toMatch(/\/api\/team\/invitations\/accept$/);
    expect(JSON.parse(fetchMock.mock.calls[2][1].body)).toEqual({ token: "opaque-secret" });
  });

  it("sends decline and leave to the authenticated lifecycle endpoints", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);
    const service = new HttpTeamService();

    await service.declineInvitation("opaque-secret");
    await service.leaveWorkspace("owner/2");

    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/team\/invitations\/decline$/);
    expect(fetchMock.mock.calls[0][1].method).toBe("POST");
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ token: "opaque-secret" });
    expect(fetchMock.mock.calls[1][0]).toMatch(/\/api\/team\/workspaces\/owner%2F2\/leave$/);
    expect(fetchMock.mock.calls[1][1].method).toBe("POST");
  });
});

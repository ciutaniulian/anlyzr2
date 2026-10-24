import { afterEach, describe, expect, it } from "vitest";
import { captureTeamInviteToken, clearTeamInviteToken, readTeamInviteToken } from "./teamInviteToken";

afterEach(() => {
  clearTeamInviteToken();
  window.history.replaceState({}, "", "/");
});

describe("Team invite token handling", () => {
  it("captures a fragment token and removes it from browser history before authentication", () => {
    window.history.replaceState({}, "", "/team/invite#token=opaque-secret");
    captureTeamInviteToken();

    expect(window.location.href).not.toContain("opaque-secret");
    expect(window.location.pathname).toBe("/team/invite");
    expect(readTeamInviteToken()).toBe("opaque-secret");
    clearTeamInviteToken();
    expect(readTeamInviteToken()).toBeNull();
  });
});

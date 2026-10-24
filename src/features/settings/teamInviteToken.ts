const STORAGE_KEY = "anlyzr_team_invite_token";
let memoryToken: string | null = null;

export function captureTeamInviteToken(): void {
  if (window.location.pathname !== "/team/invite") return;
  const token = new URLSearchParams(window.location.hash.replace(/^#/, "")).get("token");
  if (!token) return;
  memoryToken = token;
  try {
    sessionStorage.setItem(STORAGE_KEY, token);
  } catch {
    // Keep the token in memory if tab storage is unavailable.
  }
  window.history.replaceState(window.history.state, "", `${window.location.pathname}${window.location.search}`);
}

export function readTeamInviteToken(): string | null {
  if (memoryToken) return memoryToken;
  try {
    return sessionStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function clearTeamInviteToken(): void {
  memoryToken = null;
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // No persisted token exists when storage is unavailable.
  }
}

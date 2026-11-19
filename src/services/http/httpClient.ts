const ENV = (import.meta as unknown as { env?: Record<string, string> }).env ?? {};
export const BASE_URL = (ENV.VITE_API_URL ?? (["demo", "test"].includes(ENV.VITE_APP_MODE) ? "http://127.0.0.1:8080" : "")).replace(/\/$/, "");
const TOKEN_KEY = "anlyzr_auth_token";
const REFRESH_KEY = "anlyzr_refresh_token";
export const AUTH_EXPIRED_EVENT = "anlyzr:session-expired";
let sessionRevision = 0;
let refreshing: { revision: number; promise: Promise<string | null> } | null = null;
let renewed: { revision: number; previousToken: string; token: string } | null = null;
export function getSessionRevision(): number { return sessionRevision; }

export class HttpError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "HttpError";
  }
}

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  sessionRevision++;
  writeStoredToken(token);
}

function writeStoredToken(token: string | null): void {
  try {
    if (!token) { localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(REFRESH_KEY); }
    else localStorage.setItem(TOKEN_KEY, token);
  } catch {
    // Ignore storage errors in test runners
  }
}

export function setStoredSession(session: { token: string; refreshToken?: string } | null, preserveRevision = false): void {
  const previousToken = getStoredToken();
  if (preserveRevision) {
    writeStoredToken(session?.token ?? null);
    if (session && previousToken) renewed = {
      revision: sessionRevision,
      previousToken: renewed?.revision === sessionRevision ? renewed.previousToken : previousToken,
      token: session.token,
    };
  } else setStoredToken(session?.token ?? null);
  try {
    if (session?.refreshToken) localStorage.setItem(REFRESH_KEY, session.refreshToken);
    else localStorage.removeItem(REFRESH_KEY);
  } catch { /* Storage can be unavailable in private browsing. */ }
}

function expireSession(token: string | null): void {
  if (!token || getStoredToken() !== token) return;
  setStoredToken(null);
  window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
}

async function renewSession(token: string): Promise<string | null> {
  const revision = sessionRevision;
  if (getStoredToken() !== token) {
    return renewed?.revision === revision && renewed.previousToken === token && renewed.token === getStoredToken()
      ? renewed.token : null;
  }
  let refreshToken: string | null;
  try { refreshToken = localStorage.getItem(REFRESH_KEY); } catch { return null; }
  if (!refreshToken) return null;
  if (refreshing?.revision === revision) return refreshing.promise;
  const promise = (async () => {
    let response: Response;
    try {
      response = await fetch(`${BASE_URL}/api/auth/refresh`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken }),
      });
    } catch { throw new HttpError("Could not renew your session. Please retry the connection.", 503); }
    if (sessionRevision !== revision) return null;
    if ([400, 401, 403].includes(response.status)) { expireSession(token); return null; }
    if (!response.ok) throw new HttpError("Could not renew your session. Please retry.", response.status);
    const data = await response.json() as { token?: string };
    if (sessionRevision !== revision) return null;
    if (!data.token) throw new HttpError("Could not renew your session. Please retry.", 503);
    try { localStorage.setItem(TOKEN_KEY, data.token); } catch { return null; }
    renewed = { revision, previousToken: token, token: data.token };
    return data.token;
  })();
  refreshing = { revision, promise };
  try { return await promise; }
  finally { if (refreshing?.promise === promise) refreshing = null; }
}

export async function httpFetch<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  return request<T>(endpoint, options, true);
}

async function request<T>(endpoint: string, options: RequestInit, allowRefresh: boolean): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> | undefined),
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${endpoint}`, {
      ...options,
      headers,
    });
  } catch (err) {
    if (err instanceof TypeError || (err as Error)?.name === "TypeError") {
      throw new Error(
        `Failed to connect to backend at ${BASE_URL}. Ensure the Spring Boot backend is running, or set VITE_APP_MODE=demo in .env to use standalone demo mode.`
      );
    }
    throw err;
  }

  if (!response.ok) {
    let serverMessage = "";
    try {
      const errorJson = await response.json();
      if (errorJson.message) serverMessage = errorJson.message;
      else if (errorJson.error) serverMessage = errorJson.error;
    } catch {
      // Ignore body parsing failure
    }

    if (response.status === 401) {
      const isPublicAuth = /^\/api\/auth\/(login|register|oauth|refresh|forgot-password|reset-password)$/.test(endpoint);
      if (allowRefresh && token && !isPublicAuth && await renewSession(token))
        return request<T>(endpoint, options, false);
      // A late response must not clear a session established after this request.
      if (!isPublicAuth) expireSession(token);
      const detail = serverMessage ? `: ${serverMessage}` : "";
      throw new HttpError(`401 Unauthorized${detail}. Please sign in again.`, 401);
    }

    if (response.status === 403) {
      throw new HttpError(serverMessage || "You do not have permission to perform this action.", 403);
    }

    const errorMessage = serverMessage || `HTTP Error ${response.status}`;
    throw new HttpError(errorMessage, response.status);
  }

  if (response.status === 204) {
    return {} as T;
  }

  return response.json() as Promise<T>;
}

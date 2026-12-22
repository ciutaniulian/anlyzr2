import type { AuthSession, AuthUser } from "../../domain/auth";
import type {
  ApiKeyMetadata,
  IAuthService,
  IssuedApiKey,
  McpDeviceApprovalPayload,
  McpDeviceApprovalResult,
  McpDeviceChallengeInfo,
} from "../contracts";
import { mockDelay } from "./mockTransport";

const STORAGE_KEY = "anlyzr_auth_session";

export const DEMO_USER: AuthUser = {
  id: "usr-founder-1",
  name: "Alex Vance",
  email: "alex@anlyzr.dev",
  role: "founder",
  createdAt: "2026-08-01T08:00:00.000Z",
};

function getStoredSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function setStoredSession(session: AuthSession | null) {
  try {
    if (!session) {
      localStorage.removeItem(STORAGE_KEY);
    } else {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore storage quota errors in restricted test environments
  }
}

let currentSession: AuthSession | null = getStoredSession();

export async function login(email: string, password: string): Promise<AuthSession> {
  if (!password.trim()) throw new Error("Password is required.");
  await mockDelay(220);
  const namePart = email.split("@")[0] || "User";
  const formattedName = namePart.charAt(0).toUpperCase() + namePart.slice(1);
  const user: AuthUser = {
    id: `usr-${Date.now()}`,
    name: email.includes("alex") ? "Alex Vance" : formattedName,
    email: email.trim().toLowerCase(),
    role: "founder",
    createdAt: new Date().toISOString(),
  };
  const session: AuthSession = {
    user,
    token: `mock-jwt-token-${Date.now()}`,
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
  };
  currentSession = session;
  setStoredSession(session);
  return session;
}

export async function register(name: string, email: string, password: string): Promise<AuthSession> {
  if (!password.trim()) throw new Error("Password is required.");
  await mockDelay(280);
  const user: AuthUser = {
    id: `usr-${Date.now()}`,
    name: name.trim() || "New Founder",
    email: email.trim().toLowerCase(),
    role: "founder",
    createdAt: new Date().toISOString(),
  };
  const session: AuthSession = {
    user,
    token: `mock-jwt-token-${Date.now()}`,
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
  };
  currentSession = session;
  setStoredSession(session);
  return session;
}

export async function logout(): Promise<void> {
  await mockDelay(100);
  currentSession = null;
  setStoredSession(null);
}

export async function getSession(): Promise<AuthSession | null> {
  await mockDelay(60);
  return currentSession ? JSON.parse(JSON.stringify(currentSession)) : null;
}

let demoApiKeys: ApiKeyMetadata[] = [];

export async function listApiKeys(): Promise<ApiKeyMetadata[]> {
  await mockDelay(60);
  return demoApiKeys.map((key) => ({ ...key, scopes: [...key.scopes] }));
}

export async function createApiKey(payload: { name: string; scopes: string[]; expiresAt?: string }): Promise<IssuedApiKey> {
  await mockDelay(120);
  const key: IssuedApiKey = {
    id: `demo-key-${Date.now()}`,
    name: payload.name.trim(),
    scopes: [...payload.scopes],
    createdAt: new Date().toISOString(),
    expiresAt: payload.expiresAt || null,
    revokedAt: null,
    apiKey: `anlyzr_demo_${Math.random().toString(36).slice(2)}`,
  };
  const metadata: ApiKeyMetadata = { id: key.id, name: key.name, scopes: key.scopes, createdAt: key.createdAt, expiresAt: key.expiresAt, revokedAt: key.revokedAt };
  demoApiKeys = [metadata, ...demoApiKeys];
  return key;
}

export async function revokeApiKey(id: string): Promise<void> {
  await mockDelay(60);
  demoApiKeys = demoApiKeys.map((key) => key.id === id ? { ...key, revokedAt: new Date().toISOString() } : key);
}

export async function getMcpDeviceChallenge(userCode: string): Promise<McpDeviceChallengeInfo | null> {
  await mockDelay(40);
  const clean = userCode.trim().toUpperCase();
  if (!clean) return null;
  return {
    userCode: clean,
    clientName: "Anlyzr MCP CLI / IDE Bridge",
    requestedScopes: ["mcp:read", "mcp:write"],
    status: "pending",
    expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
  };
}

export async function approveMcpDeviceChallenge(payload: McpDeviceApprovalPayload): Promise<McpDeviceApprovalResult> {
  await mockDelay(80);
  const clean = payload.userCode.trim().toUpperCase();
  if (!clean) {
    throw new Error("Verification code is required.");
  }
  const approved = payload.decision ? payload.decision === "approve" : payload.approved;
  return {
    status: approved ? "approved" : "denied",
    userCode: clean,
    message: approved
      ? "Approved — you can return to your IDE / terminal"
      : "Denied — device authorization challenge was rejected",
  };
}

export const mockAuthService: IAuthService = {
  login,
  register,
  async forgotPassword() { return { message: "If that email address is registered, password reset instructions have been sent.", success: true }; },
  async resetPassword() { return { message: "Password has been reset successfully.", success: true }; },
  logout,
  getSession,
  listApiKeys,
  createApiKey,
  revokeApiKey,
  getMcpDeviceChallenge,
  approveMcpDeviceChallenge,
};

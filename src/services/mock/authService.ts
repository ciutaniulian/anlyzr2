import type { AuthSession, AuthUser } from "../../domain/auth";
import type { IAuthService } from "../contracts";
import { mockDelay } from "./mockTransport";

const STORAGE_KEY = "analyzr_auth_session";

const DEMO_USER: AuthUser = {
  id: "usr-founder-1",
  name: "Alex Vance",
  email: "alex@analyzr.dev",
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

// Initial session fallback for smooth demo testing
let currentSession: AuthSession | null = getStoredSession() ?? {
  user: DEMO_USER,
  token: "mock-jwt-token-demo-session",
  expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
};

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

export const mockAuthService: IAuthService = {
  login,
  register,
  logout,
  getSession,
};

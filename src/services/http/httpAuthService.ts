import type { AuthSession } from "../../domain/auth";
import type {
  ApiKeyMetadata,
  IAuthService,
  IssuedApiKey,
  McpDeviceApprovalPayload,
  McpDeviceApprovalResult,
  McpDeviceChallengeInfo,
} from "../contracts";
import { HttpError, httpFetch, setStoredSession, getSessionRevision } from "./httpClient";

export interface MessageResponse {
  message: string;
  success: boolean;
}

export class HttpAuthService implements IAuthService {
  async login(email: string, password: string): Promise<AuthSession> {
    const session = await httpFetch<AuthSession>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    setStoredSession(session);
    return session;
  }

  async register(name: string, email: string, password: string): Promise<AuthSession> {
    const session = await httpFetch<AuthSession>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ name, email, password }),
    });
    setStoredSession(session);
    return session;
  }

  async logout(): Promise<void> {
    const revision = getSessionRevision();
    try {
      await httpFetch<void>("/api/auth/logout", { method: "POST" });
    } finally {
      if (getSessionRevision() === revision) setStoredSession(null);
    }
  }

  async getSession(): Promise<AuthSession | null> {
    const revision = getSessionRevision();
    try {
      const session = await httpFetch<AuthSession>("/api/auth/session");
      if (getSessionRevision() !== revision) return null;
      setStoredSession(session, true);
      return session;
    } catch (error) {
      if (error instanceof HttpError && error.status === 401) return null;
      throw error;
    }
  }

  async forgotPassword(email: string): Promise<MessageResponse> {
    return httpFetch<MessageResponse>("/api/auth/forgot-password", {
      method: "POST",
      body: JSON.stringify({ email: email.trim().toLowerCase() }),
    });
  }

  async resetPassword(token: string, password: string): Promise<MessageResponse> {
    return httpFetch<MessageResponse>("/api/auth/reset-password", {
      method: "POST",
      body: JSON.stringify({ token: token.trim(), password }),
    });
  }

  async listApiKeys(): Promise<ApiKeyMetadata[]> {
    return httpFetch<ApiKeyMetadata[]>("/api/auth/api-keys");
  }

  async createApiKey(payload: { name: string; scopes: string[]; expiresAt?: string }): Promise<IssuedApiKey> {
    return httpFetch<IssuedApiKey>("/api/auth/api-keys", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  async revokeApiKey(id: string): Promise<void> {
    await httpFetch<void>(`/api/auth/api-keys/${encodeURIComponent(id)}`, { method: "DELETE" });
  }

  async getMcpDeviceChallenge(userCode: string): Promise<McpDeviceChallengeInfo | null> {
    const clean = userCode.trim();
    if (!clean) return null;
    try {
      const raw = await httpFetch<{
        userCode?: string;
        clientName?: string;
        requestedScopes?: string[] | string;
        scopes?: string[] | string;
        status?: McpDeviceChallengeInfo["status"];
        expiresAt?: string;
      }>(`/api/auth/mcp-device/verify?code=${encodeURIComponent(clean)}`);
      const rawScopes = raw.requestedScopes ?? raw.scopes;
      const requestedScopes = Array.isArray(rawScopes)
        ? rawScopes
        : typeof rawScopes === "string"
          ? rawScopes.split(",").map((s) => s.trim()).filter(Boolean)
          : ["mcp:read", "mcp:write"];
      return {
        userCode: raw.userCode || clean,
        clientName: raw.clientName || "Anlyzr MCP Bridge",
        requestedScopes: requestedScopes.length > 0 ? requestedScopes : ["mcp:read", "mcp:write"],
        status: raw.status,
        expiresAt: raw.expiresAt,
      };
    } catch (error) {
      if (error instanceof HttpError && error.status === 404) {
        return null;
      }
      throw error;
    }
  }

  async approveMcpDeviceChallenge(payload: McpDeviceApprovalPayload): Promise<McpDeviceApprovalResult> {
    const decision = payload.decision ?? (payload.approved ? "approve" : "deny");
    const response = await httpFetch<{
      status?: string;
      userCode?: string;
      message?: string;
    }>("/api/auth/mcp-device/approve", {
      method: "POST",
      body: JSON.stringify({
        userCode: payload.userCode.trim(),
        approved: payload.approved,
        decision,
      }),
    });
    const status = response?.status === "denied" || !payload.approved ? "denied" : "approved";
    return {
      status,
      userCode: response?.userCode ?? payload.userCode.trim(),
      message: response?.message,
    };
  }
}

export const httpAuthService = new HttpAuthService();

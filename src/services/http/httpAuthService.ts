import type { AuthSession } from "../../domain/auth";
import type { ApiKeyMetadata, IAuthService, IssuedApiKey } from "../contracts";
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
}

export const httpAuthService = new HttpAuthService();

import type { AuthSession } from "../../domain/auth";
import type { IAuthService } from "../contracts";
import { httpFetch, setStoredToken } from "./httpClient";

export class HttpAuthService implements IAuthService {
  async login(email: string, password: string): Promise<AuthSession> {
    const session = await httpFetch<AuthSession>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    setStoredToken(session.token);
    return session;
  }

  async register(name: string, email: string, password: string): Promise<AuthSession> {
    const session = await httpFetch<AuthSession>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ name, email, password }),
    });
    setStoredToken(session.token);
    return session;
  }

  async logout(): Promise<void> {
    try {
      await httpFetch<void>("/api/auth/logout", { method: "POST" });
    } finally {
      setStoredToken(null);
    }
  }

  async getSession(): Promise<AuthSession | null> {
    try {
      return await httpFetch<AuthSession>("/api/auth/session");
    } catch {
      setStoredToken(null);
      return null;
    }
  }
}

export const httpAuthService: IAuthService = new HttpAuthService();

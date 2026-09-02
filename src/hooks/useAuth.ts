import { useCallback, useEffect, useState } from "react";
import type { AuthSession } from "../domain/auth";
import { activeAuthService } from "../services/serviceFactory";

export function useAuth() {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const initAuth = useCallback(async () => {
    setIsLoading(true);
    try {
      const active = await activeAuthService.getSession();
      setSession(active);
    } catch {
      setSession(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void initAuth();
  }, [initAuth]);

  async function login(email: string, password: string) {
    if (!password.trim()) throw new Error("Password is required.");
    setIsLoading(true);
    try {
      const s = await activeAuthService.login(email, password);
      setSession(s);
      return s;
    } finally {
      setIsLoading(false);
    }
  }

  async function register(name: string, email: string, password: string) {
    if (!password.trim()) throw new Error("Password is required.");
    setIsLoading(true);
    try {
      const s = await activeAuthService.register(name, email, password);
      setSession(s);
      return s;
    } finally {
      setIsLoading(false);
    }
  }

  async function logout() {
    setIsLoading(true);
    try {
      await activeAuthService.logout();
      setSession(null);
    } finally {
      setIsLoading(false);
    }
  }

  return {
    user: session?.user ?? null,
    session,
    isAuthenticated: Boolean(session),
    isLoading,
    login,
    register,
    logout,
  };
}

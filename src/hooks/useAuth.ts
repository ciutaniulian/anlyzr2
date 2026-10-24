import { useCallback, useEffect, useState } from "react";
import type { AuthSession } from "../domain/auth";
import { activeAuthService } from "../services/serviceFactory";
import { AUTH_EXPIRED_EVENT } from "../services/http/httpClient";

export function useAuth() {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const initAuth = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const active = await activeAuthService.getSession();
      setSession(active);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not confirm your session. Please retry.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const expire = () => { setSession(null); setError(null); };
    window.addEventListener(AUTH_EXPIRED_EVENT, expire);
    void initAuth();
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, expire);
  }, [initAuth]);

  async function login(email: string, password: string) {
    if (!password.trim()) throw new Error("Password is required.");
    setIsLoading(true);
    setError(null);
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
    setError(null);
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
    setError(null);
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
    error,
    retry: initAuth,
    login,
    register,
    logout,
  };
}

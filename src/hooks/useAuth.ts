import { useCallback, useEffect, useState } from "react";
import type { AuthSession } from "../domain/auth";
import { mockAuthService } from "../services/mock/authService";

export function useAuth() {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const initAuth = useCallback(async () => {
    setIsLoading(true);
    try {
      const active = await mockAuthService.getSession();
      setSession(active);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void initAuth();
  }, [initAuth]);

  async function login(email: string, password?: string) {
    setIsLoading(true);
    try {
      const s = await mockAuthService.login(email, password);
      setSession(s);
      return s;
    } finally {
      setIsLoading(false);
    }
  }

  async function register(name: string, email: string, password?: string) {
    setIsLoading(true);
    try {
      const s = await mockAuthService.register(name, email, password);
      setSession(s);
      return s;
    } finally {
      setIsLoading(false);
    }
  }

  async function logout() {
    setIsLoading(true);
    try {
      await mockAuthService.logout();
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

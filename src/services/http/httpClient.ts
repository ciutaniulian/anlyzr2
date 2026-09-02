const BASE_URL = ((import.meta as unknown as { env?: Record<string, string> }).env?.VITE_API_URL) || "http://127.0.0.1:8080";
const TOKEN_KEY = "analyzr_auth_token";

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (!token) localStorage.removeItem(TOKEN_KEY);
    else localStorage.setItem(TOKEN_KEY, token);
  } catch {
    // Ignore storage errors in test runners
  }
}

export async function httpFetch<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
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

    if (response.status === 401 || response.status === 403) {
      // Clear expired/invalid token
      setStoredToken(null);
      const detail = serverMessage ? `: ${serverMessage}` : "";
      throw new Error(
        `403 Forbidden${detail}. You must be signed in to validate or modify projects. Please log in at /login or switch to demo mode by setting VITE_APP_MODE=demo in .env.`
      );
    }

    const errorMessage = serverMessage || `HTTP Error ${response.status}`;
    throw new Error(errorMessage);
  }

  if (response.status === 204) {
    return {} as T;
  }

  return response.json() as Promise<T>;
}

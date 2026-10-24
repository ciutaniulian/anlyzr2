export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: "founder" | "operator" | "builder";
  avatarUrl?: string;
  createdAt: string;
}

export interface AuthSession {
  user: AuthUser;
  token: string;
  refreshToken?: string;
  expiresAt: string;
}

import type { DossierProject } from "../dossier/reportTypes";

export const INTEGRATIONS_STORAGE_KEY = "anlyzr_workspace_integrations_v1";

export type AiModelProvider = "aws_bedrock";
export type OutboundEmailProvider = "aws_ses";

export interface WorkspaceIntegrationsConfig {
  aiProvider: AiModelProvider;
  awsRegion: string;
  aiModelId: string;
  emailProvider: OutboundEmailProvider;
  updatedAt?: string;
}

export const DEFAULT_INTEGRATIONS_CONFIG: WorkspaceIntegrationsConfig = {
  aiProvider: "aws_bedrock",
  awsRegion: "eu-central-1",
  aiModelId: "eu.amazon.nova-lite-v1:0",
  emailProvider: "aws_ses",
};

export function loadIntegrationsConfig(): WorkspaceIntegrationsConfig {
  if (typeof window === "undefined") {
    return { ...DEFAULT_INTEGRATIONS_CONFIG };
  }
  try {
    const raw = window.localStorage.getItem(INTEGRATIONS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_INTEGRATIONS_CONFIG };
    const parsed = JSON.parse(raw) as Partial<WorkspaceIntegrationsConfig>;
    return {
      aiProvider: "aws_bedrock",
      awsRegion: typeof parsed.awsRegion === "string" && parsed.awsRegion.trim()
        ? parsed.awsRegion.trim()
        : DEFAULT_INTEGRATIONS_CONFIG.awsRegion,
      aiModelId: typeof parsed.aiModelId === "string" && parsed.aiModelId.trim()
        ? parsed.aiModelId.trim()
        : DEFAULT_INTEGRATIONS_CONFIG.aiModelId,
      emailProvider: "aws_ses",
      ...(typeof parsed.updatedAt === "string" ? { updatedAt: parsed.updatedAt } : {}),
    };
  } catch {
    return { ...DEFAULT_INTEGRATIONS_CONFIG };
  }
}

export function saveIntegrationsConfig(
  updates: Partial<WorkspaceIntegrationsConfig>
): WorkspaceIntegrationsConfig {
  const current = loadIntegrationsConfig();
  const next: WorkspaceIntegrationsConfig = {
    ...current,
    ...(typeof updates.awsRegion === "string" && updates.awsRegion.trim()
      ? { awsRegion: updates.awsRegion.trim() }
      : {}),
    ...(typeof updates.aiModelId === "string" && updates.aiModelId.trim()
      ? { aiModelId: updates.aiModelId.trim() }
      : {}),
    aiProvider: "aws_bedrock",
    emailProvider: "aws_ses",
    updatedAt: new Date().toISOString(),
  };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(INTEGRATIONS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Storage may be unavailable in restricted contexts.
    }
  }
  return next;
}

export function clearIntegrationsConfig(): void {
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(INTEGRATIONS_STORAGE_KEY);
    } catch {
      // Ignore storage errors.
    }
  }
}

const TOKEN_PATTERN = /\b((?:sk|rk)_live_[a-zA-Z0-9_]+|whsec_[a-zA-Z0-9_]+|SG\.[a-zA-Z0-9._-]+|re_[a-zA-Z0-9_]+|AKIA[0-9A-Z]{16}|anlyzr_live_[a-zA-Z0-9_]+)\b/g;
const STRIPPED_KEYS = new Set(["integrations", "credentials", "apiKeys", "secrets"]);

function sanitizeValue(val: unknown): unknown {
  if (typeof val === "string") {
    return val.replace(TOKEN_PATTERN, "[REDACTED]");
  }
  if (Array.isArray(val)) {
    return val.map(sanitizeValue);
  }
  if (val && typeof val === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val)) {
      if (STRIPPED_KEYS.has(k)) continue;
      out[k] = sanitizeValue(v);
    }
    return out;
  }
  return val;
}

/**
 * Strips credential patterns and secret fields before creating or rendering a public dossier export.
 */
export function sanitizeProjectForDossier<T extends DossierProject>(project: T): T {
  return sanitizeValue(structuredClone(project)) as T;
}

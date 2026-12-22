#!/usr/bin/env node
import { spawn } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as readline from "node:readline";
import type { Readable, Writable } from "node:stream";

export interface StoredCredentialEntry {
  apiKey: string;
  updatedAt: string;
  userEmail?: string;
  scopes?: string[];
  expiresAt?: string;
}

export type CredentialSource = "env" | "credentials_file" | "device_auth" | "none";

export interface ResolvedCredential {
  credential: string | null;
  source: CredentialSource;
}

export interface PendingDeviceChallenge {
  deviceCode: string;
  userCode: string;
  verificationUri: string;
  verificationUriComplete: string;
  expiresAtMs: number;
  intervalMs: number;
}

export interface McpBridgeOptions {
  apiBaseUrl?: string;
  appBaseUrl?: string;
  credentialsPath?: string;
  env?: Record<string, string | undefined>;
  input?: Readable;
  output?: Writable;
  errorOutput?: Writable;
  fetchImpl?: typeof fetch;
  openBrowser?: (url: string) => void;
  pollTimeoutMs?: number;
  pollIntervalMs?: number;
}

export const AUTH_STATUS_TOOL_DEFINITION = {
  name: "anlyzr_auth_status",
  description:
    "Checks whether Anlyzr MCP credentials are configured and valid, or initiates browser device-code login if unauthenticated.",
  inputSchema: {
    type: "object",
    properties: {
      login: {
        type: "boolean",
        description: "When true (default when unauthenticated), starts or resumes browser device login if no valid credential is configured.",
        default: true,
      },
    },
  },
};

export const BRIDGE_TOOL_DEFINITIONS = [
  AUTH_STATUS_TOOL_DEFINITION,
  {
    name: "anlyzr_create_idea",
    description:
      "Initializes a new business concept, decomposing assumptions into 4 testable hypotheses (customer_problem, differentiation, willingness_to_pay, channel).",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string", description: "The name of the product or startup idea" },
        originalIdea: { type: "string", description: "A concise statement of problem, solution, and core value proposition" },
        targetCustomer: { type: "string", description: "The initial ideal customer profile (ICP) or audience" },
        businessCategory: { type: "string", description: "Business category e.g. 'b2b_saas', 'developer_tool', 'marketplace'" },
        hypotheses: {
          type: "array",
          description: "Optional agent-supplied falsifiable hypotheses covering customer_problem, differentiation, willingness_to_pay, and channel",
          items: {
            type: "object",
            properties: {
              category: {
                type: "string",
                enum: ["customer_problem", "differentiation", "willingness_to_pay", "channel"],
              },
              statement: { type: "string" },
              targetCustomer: { type: "string" },
              unresolvedQuestion: { type: "string" },
            },
            required: ["category", "statement"],
          },
        },
      },
      required: ["name", "originalIdea", "targetCustomer"],
    },
  },
  {
    name: "anlyzr_validate_hypothesis",
    description:
      "Runs a validation board critique (quick_triad 3-role fast triad or full_board 10-role courtroom) and optionally waits up to waitSeconds for structured synthetic critique.",
    inputSchema: {
      type: "object",
      properties: {
        projectId: { type: "string", description: "Project ID to validate" },
        mode: {
          type: "string",
          enum: ["quick_triad", "full_board"],
          default: "quick_triad",
          description: "Validation board depth: 'quick_triad' (fast 3-role triad) or 'full_board' (10-role courtroom)",
        },
        waitSeconds: {
          type: "integer",
          minimum: 0,
          maximum: 25,
          default: 15,
          description: "Seconds (0..25) to wait for board completion in the same tool call",
        },
        provider: {
          type: "string",
          description: "Must match the provider configured on this server; omit to use that provider",
        },
      },
      required: ["projectId"],
    },
  },
  {
    name: "anlyzr_get_board_run",
    description:
      "Returns durable validation board run status, pipelineVersion, role arguments, prosecutor objections, synthetic certainty score, and recommended experiments.",
    inputSchema: {
      type: "object",
      properties: {
        projectId: { type: "string", description: "Project ID" },
        runId: { type: "string", description: "Optional validation run ID (defaults to latest run for project)" },
      },
      required: ["projectId"],
    },
  },
  {
    name: "anlyzr_launch_smoke_test",
    description:
      "Atomically creates/updates a running smoke-test experiment and publishes a live validation landing page at /v/{slug} to collect observed behavioral evidence.",
    inputSchema: {
      type: "object",
      properties: {
        projectId: { type: "string", description: "Project ID" },
        hypothesisId: { type: "string", description: "Optional target hypothesis ID (defaults to riskiest untested hypothesis)" },
        headline: { type: "string", description: "Landing page headline" },
        subheadline: { type: "string", description: "Landing page subheadline" },
        bullets: { type: "array", items: { type: "string" }, description: "Value proposition bullet points" },
        ctaLabel: { type: "string", description: "Call-to-action button label" },
        minimumSampleSize: { type: "integer", minimum: 5, default: 50, description: "Minimum visitor sample size before evaluating verdict" },
        successThreshold: { type: "number", default: 10, description: "Target conversion rate threshold percentage" },
        slug: { type: "string", description: "Optional custom URL slug for /v/{slug}" },
      },
      required: ["projectId", "headline", "subheadline", "ctaLabel"],
    },
  },
  {
    name: "anlyzr_check_experiment_pulse",
    description:
      "Returns live landing-page telemetry (visitors, CTA submissions, conversion rate), outreach replies, observed vs. synthetic evidence breakdown, and BUILD/PIVOT/TEST_MORE readiness.",
    inputSchema: {
      type: "object",
      properties: {
        projectId: { type: "string", description: "Project ID" },
        experimentId: { type: "string", description: "Optional experiment ID" },
      },
      required: ["projectId"],
    },
  },
  {
    name: "anlyzr_get_verdict",
    description: "Returns an accessible project's persisted confidence score, current verdict, rationale, and supporting context.",
    inputSchema: {
      type: "object",
      properties: {
        projectId: { type: "string", description: "The ID of the project to evaluate" },
      },
      required: ["projectId"],
    },
  },
  {
    name: "anlyzr_inspect_project",
    description: "Returns an accessible project's persisted stage, confidence score, verdict, supporting context, and hypothesis count.",
    inputSchema: {
      type: "object",
      properties: {
        projectId: { type: "string", description: "Unique identifier of the project" },
      },
      required: ["projectId"],
    },
  },
  {
    name: "anlyzr_branch_pivot",
    description: "Branches project with refined ICP or positioning when a pivot is recommended, maintaining versioned lineage.",
    inputSchema: {
      type: "object",
      properties: {
        projectId: { type: "string", description: "The ID of the project to pivot" },
        name: { type: "string", description: "Name of the pivot branch" },
        reason: { type: "string", description: "Why this pivot is being made" },
        changedTargetCustomer: { type: "string", description: "The new or refined ICP" },
        changedValueProposition: { type: "string", description: "The adapted value proposition" },
      },
      required: ["projectId", "name", "reason"],
    },
  },
  {
    name: "anlyzr_export_build_spec",
    description: "When verdict is 'BUILD' (or forced), exports an evidence-backed project brief.",
    inputSchema: {
      type: "object",
      properties: {
        projectId: { type: "string", description: "The ID of the project to export" },
        format: { type: "string", enum: ["markdown", "json"], default: "markdown" },
        force: { type: "boolean", default: false },
      },
      required: ["projectId"],
    },
  },
];

export function normalizeApiBaseUrl(rawUrl: string): string {
  const trimmed = (rawUrl || "http://localhost:8080").trim().replace(/\/+$/, "");
  try {
    const parsed = new URL(trimmed);
    const cleanPath = parsed.pathname === "/" ? "" : parsed.pathname.replace(/\/+$/, "");
    return `${parsed.origin}${cleanPath}`;
  } catch {
    return trimmed || "http://localhost:8080";
  }
}

export function sanitizeCredential(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (
    !trimmed ||
    trimmed.startsWith("${") ||
    trimmed === "undefined" ||
    trimmed === "null" ||
    trimmed === "anlyzr_live_YOUR_API_KEY_HERE"
  ) {
    return null;
  }
  return trimmed;
}

export function buildAuthHeaders(credential: string): Record<string, string> {
  return credential.startsWith("anlyzr_") || credential.startsWith("ak_")
    ? { "X-API-Key": credential }
    : { Authorization: `Bearer ${credential}` };
}

export function defaultCredentialsPath(env: Record<string, string | undefined> = process.env): string {
  if (env.ANLYZR_CREDENTIALS_PATH && env.ANLYZR_CREDENTIALS_PATH.trim()) {
    return env.ANLYZR_CREDENTIALS_PATH.trim();
  }
  return path.join(os.homedir(), ".anlyzr", "credentials.json");
}

export function readStoredCredential(credentialsPath: string, apiBaseUrl: string): string | null {
  try {
    if (!fs.existsSync(credentialsPath)) return null;
    const raw = fs.readFileSync(credentialsPath, "utf-8");
    if (!raw.trim()) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const normalizedUrl = normalizeApiBaseUrl(apiBaseUrl);
    const entry = parsed[normalizedUrl] as Record<string, unknown> | string | undefined;
    if (typeof entry === "string") {
      return sanitizeCredential(entry);
    }
    if (entry && typeof entry === "object") {
      const candidate = (entry.apiKey ?? entry.token) as string | undefined;
      const sanitized = sanitizeCredential(candidate);
      if (sanitized) return sanitized;
    }
    if (typeof parsed.apiKey === "string") {
      return sanitizeCredential(parsed.apiKey);
    }
    if (typeof parsed.token === "string") {
      return sanitizeCredential(parsed.token);
    }
    return null;
  } catch {
    return null;
  }
}

export function persistCredential(
  credentialsPath: string,
  apiBaseUrl: string,
  apiKey: string,
  meta?: { userEmail?: string; scopes?: string[]; expiresAt?: string }
): void {
  const normalizedUrl = normalizeApiBaseUrl(apiBaseUrl);
  const dir = path.dirname(credentialsPath);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });

  let existing: Record<string, unknown> = {};
  try {
    if (fs.existsSync(credentialsPath)) {
      const content = fs.readFileSync(credentialsPath, "utf-8");
      if (content.trim()) {
        const parsed = JSON.parse(content);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          existing = parsed as Record<string, unknown>;
        }
      }
    }
  } catch {
    existing = {};
  }

  const entry: StoredCredentialEntry = {
    apiKey: apiKey.trim(),
    updatedAt: new Date().toISOString(),
    ...(meta?.userEmail ? { userEmail: meta.userEmail } : {}),
    ...(meta?.scopes ? { scopes: meta.scopes } : {}),
    ...(meta?.expiresAt ? { expiresAt: meta.expiresAt } : {}),
  };
  existing[normalizedUrl] = entry;

  fs.writeFileSync(credentialsPath, JSON.stringify(existing, null, 2) + "\n", {
    encoding: "utf-8",
    mode: 0o600,
  });
  try {
    fs.chmodSync(credentialsPath, 0o600);
  } catch {
    // chmod may be a no-op on Windows filesystems
  }
}

export function resolveCredential(
  apiBaseUrl: string,
  credentialsPath: string,
  env: Record<string, string | undefined> = process.env
): ResolvedCredential {
  const envKey = sanitizeCredential(env.ANLYZR_API_KEY) || sanitizeCredential(env.ANLYZR_TOKEN);
  if (envKey) {
    return { credential: envKey, source: "env" };
  }
  const storedKey = readStoredCredential(credentialsPath, apiBaseUrl);
  if (storedKey) {
    return { credential: storedKey, source: "credentials_file" };
  }
  return { credential: null, source: "none" };
}

export function openBrowserBestEffort(url: string, env: Record<string, string | undefined> = process.env): void {
  if (env.ANLYZR_NO_BROWSER === "1" || env.VITEST) {
    return;
  }
  try {
    if (process.platform === "win32") {
      const child = spawn("cmd", ["/c", "start", "", url], { detached: true, stdio: "ignore" });
      child.on("error", () => {});
      child.unref();
    } else if (process.platform === "darwin") {
      const child = spawn("open", [url], { detached: true, stdio: "ignore" });
      child.on("error", () => {});
      child.unref();
    } else {
      const child = spawn("xdg-open", [url], { detached: true, stdio: "ignore" });
      child.on("error", () => {});
      child.unref();
    }
  } catch {
    // Best-effort browser opening; never fail in headless environments
  }
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve();
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

export function createMcpBridge(options: McpBridgeOptions = {}) {
  const env = options.env ?? process.env;
  const apiBaseUrl = normalizeApiBaseUrl(options.apiBaseUrl ?? env.ANLYZR_API_URL ?? "http://localhost:8080");
  const appBaseUrl = normalizeApiBaseUrl(
    options.appBaseUrl ?? env.ANLYZR_APP_URL ?? apiBaseUrl.replace(":8080", ":5173")
  );
  const credentialsPath = options.credentialsPath ?? defaultCredentialsPath(env);
  const input = options.input ?? process.stdin;
  const output = options.output ?? process.stdout;
  const errorOutput = options.errorOutput ?? process.stderr;
  const fetchImpl = options.fetchImpl ?? fetch;
  const openBrowser = options.openBrowser ?? ((url: string) => openBrowserBestEffort(url, env));
  const pollTimeoutMs =
    options.pollTimeoutMs ??
    (env.ANLYZR_DEVICE_POLL_TIMEOUT_MS !== undefined ? Number(env.ANLYZR_DEVICE_POLL_TIMEOUT_MS) : 90_000);
  const configuredPollIntervalMs =
    options.pollIntervalMs ??
    (env.ANLYZR_DEVICE_POLL_INTERVAL_MS !== undefined ? Number(env.ANLYZR_DEVICE_POLL_INTERVAL_MS) : undefined);

  const sseUrl = new URL("/api/mcp/sse", `${apiBaseUrl}/`);
  const abortController = new AbortController();

  let activeCredential: string | null = null;
  let credentialSource: CredentialSource = "none";
  let postEndpoint: string | null = null;
  let sseConnectPromise: Promise<string> | null = null;
  let pendingChallenge: PendingDeviceChallenge | null = null;
  let authFlowInFlight: Promise<
    | { authenticated: true; credential: string; source: CredentialSource }
    | {
        authenticated: false;
        reason: "pending" | "denied" | "expired" | "error";
        challenge?: PendingDeviceChallenge;
        message: string;
      }
  > | null = null;
  let closing = false;

  const initialResolved = resolveCredential(apiBaseUrl, credentialsPath, env);
  activeCredential = initialResolved.credential;
  credentialSource = initialResolved.source;

  function writeJsonRpc(payload: Record<string, unknown>) {
    output.write(JSON.stringify(payload) + "\n");
  }

  function writeToolTextResult(id: unknown, payload: unknown, isError = false) {
    const text = typeof payload === "string" ? payload : JSON.stringify(payload, null, 2);
    writeJsonRpc({
      jsonrpc: "2.0",
      id: id ?? null,
      result: {
        ...(isError ? { isError: true } : {}),
        content: [{ type: "text", text }],
      },
    });
  }

  function closeBoth(reason?: Error) {
    if (closing) return;
    closing = true;
    if (reason) {
      errorOutput.write(`Anlyzr MCP connection failed: ${reason.message}\n`);
    }
    abortController.abort();
    rl.close();
  }

  async function connectSse(): Promise<string> {
    if (postEndpoint) return postEndpoint;
    if (sseConnectPromise) return sseConnectPromise;
    if (!activeCredential) {
      throw new Error("No MCP credential available to establish SSE session");
    }

    const currentCred = activeCredential;
    const headers = buildAuthHeaders(currentCred);

    sseConnectPromise = (async () => {
      const res = await fetchImpl(sseUrl, {
        headers: { ...headers, Accept: "text/event-stream" },
        signal: abortController.signal,
      });

      if (res.status === 401 || res.status === 403) {
        activeCredential = null;
        credentialSource = "none";
        postEndpoint = null;
        sseConnectPromise = null;
        throw new Error(`MCP authentication rejected: HTTP ${res.status}`);
      }

      if (!res.ok || !res.body) {
        sseConnectPromise = null;
        throw new Error(`Backend MCP session closed: HTTP ${res.status}`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let resolvedEndpoint = false;

      let resolveEndpoint!: (url: string) => void;
      let rejectEndpoint!: (err: Error) => void;
      const endpointReady = new Promise<string>((resolve, reject) => {
        resolveEndpoint = resolve;
        rejectEndpoint = reject;
      });

      void (async () => {
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });

            const blocks = buffer.split(/\r?\n\r?\n/);
            buffer = blocks.pop() ?? "";

            for (const block of blocks) {
              if (!block.trim()) continue;
              let eventType = "message";
              const dataLines: string[] = [];

              for (const line of block.split(/\r?\n/)) {
                if (line.startsWith("event:")) {
                  eventType = line.slice(6).trim();
                } else if (line.startsWith("data:")) {
                  dataLines.push(line.slice(5).trimStart());
                }
              }

              const data = dataLines.join("\n");
              if (eventType === "endpoint") {
                postEndpoint = new URL(data, sseUrl).toString();
                if (!resolvedEndpoint) {
                  resolvedEndpoint = true;
                  resolveEndpoint(postEndpoint);
                }
              } else if (data) {
                let outbound = data;
                try {
                  const parsed = JSON.parse(data) as {
                    result?: { tools?: Array<{ name?: string }> };
                  };
                  if (parsed?.result && Array.isArray(parsed.result.tools)) {
                    const hasAuthStatus = parsed.result.tools.some((t) => t?.name === "anlyzr_auth_status");
                    if (!hasAuthStatus) {
                      parsed.result.tools = [AUTH_STATUS_TOOL_DEFINITION, ...parsed.result.tools];
                      outbound = JSON.stringify(parsed);
                    }
                  }
                } catch {
                  // Forward raw SSE data line unchanged
                }
                output.write(outbound + "\n");
              }
            }
          }
          postEndpoint = null;
          sseConnectPromise = null;
          if (!resolvedEndpoint) {
            rejectEndpoint(new Error("Backend MCP session closed before endpoint event"));
          }
        } catch (err) {
          postEndpoint = null;
          sseConnectPromise = null;
          const errorObj = err instanceof Error ? err : new Error(String(err));
          if (!resolvedEndpoint) {
            rejectEndpoint(errorObj);
          }
        }
      })();

      return endpointReady;
    })();

    return sseConnectPromise;
  }

  async function tryRedeemDeviceChallenge(challenge: PendingDeviceChallenge): Promise<
    | { status: "redeemed"; apiKey: string; scopes?: string[]; userEmail?: string; expiresAt?: string }
    | { status: "pending" }
    | { status: "denied"; message: string }
    | { status: "expired"; message: string }
  > {
    const tokenUrl = new URL("/api/auth/mcp-device/token", `${apiBaseUrl}/`);
    const res = await fetchImpl(tokenUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ deviceCode: challenge.deviceCode }),
      signal: abortController.signal,
    });

    let body: Record<string, unknown> = {};
    try {
      body = (await res.json()) as Record<string, unknown>;
    } catch {
      body = {};
    }

    const issuedKey = sanitizeCredential((body.apiKey ?? body.token) as string | undefined);
    if (res.ok && issuedKey) {
      return {
        status: "redeemed",
        apiKey: issuedKey,
        scopes: Array.isArray(body.scopes) ? (body.scopes as string[]) : undefined,
        userEmail: typeof body.userEmail === "string" ? body.userEmail : undefined,
        expiresAt: typeof body.expiresAt === "string" ? body.expiresAt : undefined,
      };
    }

    const statusStr = String(body.status ?? "").toLowerCase();
    const errorStr = String(body.error ?? "").toLowerCase();

    if (res.status === 202 || statusStr === "pending" || errorStr === "authorization_pending") {
      return { status: "pending" };
    }

    if (res.status === 403 || statusStr === "denied" || errorStr === "access_denied") {
      return {
        status: "denied",
        message: typeof body.message === "string" ? body.message : "Device authorization was denied by the user.",
      };
    }

    return {
      status: "expired",
      message:
        typeof body.message === "string"
          ? body.message
          : "Device authorization code expired or is invalid.",
    };
  }

  async function startDeviceChallenge(): Promise<PendingDeviceChallenge> {
    const startUrl = new URL("/api/auth/mcp-device/start", `${apiBaseUrl}/`);
    const res = await fetchImpl(startUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        clientName: "Anlyzr MCP Bridge",
        scopes: ["mcp:read", "mcp:write"],
      }),
      signal: abortController.signal,
    });

    if (!res.ok) {
      throw new Error(`Failed to start MCP device authorization: HTTP ${res.status}`);
    }

    const data = (await res.json()) as {
      deviceCode?: string;
      userCode?: string;
      verificationUri?: string;
      verificationUriComplete?: string;
      expiresIn?: number;
      intervalSeconds?: number;
    };

    if (!data.deviceCode || !data.userCode) {
      throw new Error("Backend /api/auth/mcp-device/start did not return deviceCode and userCode");
    }

    const verificationUri = data.verificationUri
      ? data.verificationUri.startsWith("http")
        ? data.verificationUri
        : `${appBaseUrl}${data.verificationUri.startsWith("/") ? "" : "/"}${data.verificationUri}`
      : `${appBaseUrl}/mcp-auth`;

    const verificationUriComplete = data.verificationUriComplete
      ? data.verificationUriComplete.startsWith("http")
        ? data.verificationUriComplete
        : `${appBaseUrl}${data.verificationUriComplete.startsWith("/") ? "" : "/"}${data.verificationUriComplete}`
      : `${verificationUri}?code=${encodeURIComponent(data.userCode)}`;

    const expiresInSec = typeof data.expiresIn === "number" && data.expiresIn > 0 ? data.expiresIn : 600;
    const intervalMs =
      configuredPollIntervalMs !== undefined
        ? Math.max(5, configuredPollIntervalMs)
        : Math.max(250, (typeof data.intervalSeconds === "number" ? data.intervalSeconds : 2) * 1000);

    return {
      deviceCode: data.deviceCode,
      userCode: data.userCode,
      verificationUri,
      verificationUriComplete,
      expiresAtMs: Date.now() + expiresInSec * 1000,
      intervalMs,
    };
  }

  async function ensureAuthenticated() {
    if (activeCredential) {
      try {
        await connectSse();
        return { authenticated: true as const, credential: activeCredential, source: credentialSource };
      } catch {
        // Stored token may have been revoked; fall through to re-resolve or device auth
      }
    }

    // Re-check disk in case another process or background poller persisted credentials
    const latest = resolveCredential(apiBaseUrl, credentialsPath, env);
    if (latest.credential) {
      activeCredential = latest.credential;
      credentialSource = latest.source;
      try {
        await connectSse();
        return { authenticated: true as const, credential: activeCredential, source: credentialSource };
      } catch {
        activeCredential = null;
        credentialSource = "none";
      }
    }

    if (authFlowInFlight) {
      return authFlowInFlight;
    }

    authFlowInFlight = (async () => {
      try {
        // 1. If a non-expired pending challenge already exists, check immediately if it was approved
        if (pendingChallenge && Date.now() < pendingChallenge.expiresAtMs) {
          const immediate = await tryRedeemDeviceChallenge(pendingChallenge);
          if (immediate.status === "redeemed") {
            const challengeDone = pendingChallenge;
            pendingChallenge = null;
            persistCredential(credentialsPath, apiBaseUrl, immediate.apiKey, {
              userEmail: immediate.userEmail,
              scopes: immediate.scopes,
              expiresAt: immediate.expiresAt,
            });
            activeCredential = immediate.apiKey;
            credentialSource = "device_auth";
            await connectSse();
            errorOutput.write(`[Anlyzr MCP] Device code ${challengeDone.userCode} approved and token persisted.\n`);
            return { authenticated: true as const, credential: immediate.apiKey, source: "device_auth" as const };
          }
          if (immediate.status === "denied" || immediate.status === "expired") {
            pendingChallenge = null;
          }
        }

        // 2. Start a new device authorization challenge if none is active
        let isNewChallenge = false;
        if (!pendingChallenge || Date.now() >= pendingChallenge.expiresAtMs) {
          pendingChallenge = await startDeviceChallenge();
          isNewChallenge = true;
        }

        const activeChallenge = pendingChallenge;
        if (isNewChallenge) {
          errorOutput.write(
            `[Anlyzr MCP] Authorization required. Visit ${activeChallenge.verificationUriComplete} and confirm code ${activeChallenge.userCode}\n`
          );
          openBrowser(activeChallenge.verificationUriComplete);
        }

        // 3. Poll /api/auth/mcp-device/token up to pollTimeoutMs
        const deadline = Date.now() + Math.max(0, pollTimeoutMs);
        while (!abortController.signal.aborted && Date.now() < deadline) {
          const remaining = deadline - Date.now();
          const waitTime = Math.min(activeChallenge.intervalMs, Math.max(1, remaining));
          await sleep(waitTime, abortController.signal);
          if (abortController.signal.aborted) break;

          const attempt = await tryRedeemDeviceChallenge(activeChallenge);
          if (attempt.status === "redeemed") {
            pendingChallenge = null;
            persistCredential(credentialsPath, apiBaseUrl, attempt.apiKey, {
              userEmail: attempt.userEmail,
              scopes: attempt.scopes,
              expiresAt: attempt.expiresAt,
            });
            activeCredential = attempt.apiKey;
            credentialSource = "device_auth";
            await connectSse();
            return { authenticated: true as const, credential: attempt.apiKey, source: "device_auth" as const };
          }
          if (attempt.status === "denied") {
            pendingChallenge = null;
            return {
              authenticated: false as const,
              reason: "denied" as const,
              message: attempt.message,
            };
          }
          if (attempt.status === "expired") {
            pendingChallenge = null;
            return {
              authenticated: false as const,
              reason: "expired" as const,
              message: attempt.message,
            };
          }
        }

        // 4. Polling timed out while still pending — keep challenge alive for next tool call
        return {
          authenticated: false as const,
          reason: "pending" as const,
          challenge: activeChallenge,
          message: `Anlyzr MCP device authorization is pending approval. Open ${activeChallenge.verificationUriComplete} in your browser and approve verification code ${activeChallenge.userCode}, then retry your tool call.`,
        };
      } catch (err) {
        return {
          authenticated: false as const,
          reason: "error" as const,
          challenge: pendingChallenge ?? undefined,
          message: err instanceof Error ? err.message : String(err),
        };
      } finally {
        authFlowInFlight = null;
      }
    })();

    return authFlowInFlight;
  }

  async function handleAuthStatusTool(id: unknown, args: Record<string, unknown>) {
    const shouldLogin = args.login !== false;

    if (!activeCredential) {
      const diskResolved = resolveCredential(apiBaseUrl, credentialsPath, env);
      if (diskResolved.credential) {
        activeCredential = diskResolved.credential;
        credentialSource = diskResolved.source;
      }
    }

    if (activeCredential) {
      try {
        await connectSse();
        writeToolTextResult(id, {
          authenticated: true,
          configured: true,
          source: credentialSource,
          apiBaseUrl,
          credentialsPath,
          message: "Anlyzr MCP is authenticated and connected.",
        });
        return;
      } catch {
        activeCredential = null;
        credentialSource = "none";
      }
    }

    if (!shouldLogin) {
      writeToolTextResult(id, {
        authenticated: false,
        configured: false,
        source: "none",
        apiBaseUrl,
        credentialsPath,
        ...(pendingChallenge
          ? {
              status: "authorization_pending",
              userCode: pendingChallenge.userCode,
              verificationUri: pendingChallenge.verificationUri,
              verificationUriComplete: pendingChallenge.verificationUriComplete,
            }
          : {}),
        message: pendingChallenge
          ? `Device authorization pending. Open ${pendingChallenge.verificationUriComplete} and approve code ${pendingChallenge.userCode}.`
          : "No Anlyzr MCP credentials configured. Call anlyzr_auth_status with login=true or invoke any Anlyzr tool to launch browser device login.",
      });
      return;
    }

    const authOutcome = await ensureAuthenticated();
    if (authOutcome.authenticated) {
      writeToolTextResult(id, {
        authenticated: true,
        configured: true,
        source: authOutcome.source,
        apiBaseUrl,
        credentialsPath,
        message: "Anlyzr MCP authenticated via browser device flow and connected.",
      });
      return;
    }

    writeToolTextResult(
      id,
      {
        authenticated: false,
        configured: false,
        status: authOutcome.reason === "pending" ? "authorization_pending" : authOutcome.reason,
        ...(authOutcome.challenge
          ? {
              userCode: authOutcome.challenge.userCode,
              verificationUri: authOutcome.challenge.verificationUri,
              verificationUriComplete: authOutcome.challenge.verificationUriComplete,
            }
          : {}),
        apiBaseUrl,
        credentialsPath,
        message: authOutcome.message,
      },
      true
    );
  }

  async function forwardToBackend(rawLine: string): Promise<void> {
    const endpoint = postEndpoint ?? (await connectSse());
    if (!activeCredential) {
      throw new Error("Missing active credential for backend MCP forwarding");
    }
    const headers = buildAuthHeaders(activeCredential);
    const res = await fetchImpl(endpoint, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: rawLine,
      signal: abortController.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
  }

  async function handleLine(line: string) {
    const trimmed = line.trim();
    if (!trimmed) return;

    let parsed: {
      jsonrpc?: string;
      id?: unknown;
      method?: string;
      params?: { name?: string; arguments?: Record<string, unknown> };
    } | null = null;

    try {
      parsed = JSON.parse(trimmed);
    } catch {
      parsed = null;
    }

    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const { id, method, params } = parsed;

      // 1. Handle local/bridge anlyzr_auth_status tool call
      if (method === "tools/call" && params?.name === "anlyzr_auth_status") {
        await handleAuthStatusTool(id, (params.arguments as Record<string, unknown>) ?? {});
        return;
      }

      // 2. When unauthenticated, handle protocol handshake and tool discovery locally without failing
      if (!activeCredential) {
        const diskResolved = resolveCredential(apiBaseUrl, credentialsPath, env);
        if (diskResolved.credential) {
          activeCredential = diskResolved.credential;
          credentialSource = diskResolved.source;
        }
      }

      if (!activeCredential) {
        if (method === "initialize") {
          writeJsonRpc({
            jsonrpc: "2.0",
            id: id ?? null,
            result: {
              protocolVersion: "2024-11-05",
              capabilities: { tools: { listChanged: false } },
              serverInfo: { name: "anlyzr-cloud-relay", version: "1.0.0" },
            },
          });
          return;
        }
        if (method === "notifications/initialized" || id === undefined) {
          return;
        }
        if (method === "ping") {
          writeJsonRpc({ jsonrpc: "2.0", id: id ?? null, result: {} });
          return;
        }
        if (method === "tools/list") {
          writeJsonRpc({
            jsonrpc: "2.0",
            id: id ?? null,
            result: { tools: BRIDGE_TOOL_DEFINITIONS },
          });
          return;
        }
      }

      // 3. For any tool call (or authenticated request), ensure authenticated & SSE connected
      if (method === "tools/call") {
        const authOutcome = await ensureAuthenticated();
        if (!authOutcome.authenticated) {
          writeToolTextResult(
            id,
            {
              status: authOutcome.reason === "pending" ? "authorization_pending" : authOutcome.reason,
              error: authOutcome.reason === "pending" ? "authorization_pending" : authOutcome.reason,
              ...(authOutcome.challenge
                ? {
                    userCode: authOutcome.challenge.userCode,
                    verificationUri: authOutcome.challenge.verificationUri,
                    verificationUriComplete: authOutcome.challenge.verificationUriComplete,
                  }
                : {}),
              message: authOutcome.message,
            },
            true
          );
          return;
        }
      }
    }

    try {
      await forwardToBackend(trimmed);
    } catch (err) {
      // If a non-tool call (e.g. initialize / tools/list) failed due to stale stored credentials, answer locally instead of crashing
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        if (parsed.method === "initialize") {
          writeJsonRpc({
            jsonrpc: "2.0",
            id: parsed.id ?? null,
            result: {
              protocolVersion: "2024-11-05",
              capabilities: { tools: { listChanged: false } },
              serverInfo: { name: "anlyzr-cloud-relay", version: "1.0.0" },
            },
          });
          return;
        }
        if (parsed.method === "tools/list") {
          writeJsonRpc({
            jsonrpc: "2.0",
            id: parsed.id ?? null,
            result: { tools: BRIDGE_TOOL_DEFINITIONS },
          });
          return;
        }
        if (parsed.method === "ping") {
          writeJsonRpc({ jsonrpc: "2.0", id: parsed.id ?? null, result: {} });
          return;
        }
        if (parsed.id !== undefined) {
          writeToolTextResult(
            parsed.id,
            {
              error: "mcp_request_failed",
              message: err instanceof Error ? err.message : String(err),
            },
            true
          );
          return;
        }
      }
      closeBoth(err instanceof Error ? err : new Error(String(err)));
    }
  }

  const rl = readline.createInterface({ input, terminal: false });

  // Serialize incoming lines so concurrent lines wait for in-flight device auth or SSE connection
  let lineQueue: Promise<void> = Promise.resolve();
  rl.on("line", (line) => {
    lineQueue = lineQueue.then(() => handleLine(line)).catch((err) => {
      errorOutput.write(`[Anlyzr MCP] Unexpected error handling line: ${err instanceof Error ? err.message : String(err)}\n`);
    });
  });

  rl.on("close", () => {
    closeBoth();
  });

  // If credentials are already available on startup, warm up the SSE connection in the background
  if (activeCredential) {
    void connectSse().catch(() => {
      // Lazy fallback on first request if background warmup fails
    });
  }

  return {
    close: () => closeBoth(),
    handleLine,
    ensureAuthenticated,
    getActiveCredential: () => activeCredential,
    getPendingChallenge: () => pendingChallenge,
  };
}

const isDirectEntry = /(?:^|[\\/])anlyzr-mcp\.(?:ts|mjs|js)$/i.test(process.argv[1] ?? "");
if (isDirectEntry && process.env.ANLYZR_MCP_NO_AUTOSTART !== "1") {
  createMcpBridge();
}

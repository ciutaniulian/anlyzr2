import { BASE_URL } from "./http/httpClient";
import { usesMockServices } from "./serviceFactory";

export interface ClientErrorPayload {
  route: string;
  message: string;
  stack?: string;
  componentStack?: string;
}

export interface ReportClientErrorInput {
  route?: string;
  message: string;
  stack?: string;
  componentStack?: string;
}

const MAX_ROUTE_LENGTH = 256;
const MAX_MESSAGE_LENGTH = 500;
const MAX_STACK_LENGTH = 1500;
const MAX_COMPONENT_STACK_LENGTH = 1000;
const MAX_DEDUP_ENTRIES = 100;

const reportedKeys = new Set<string>();
let enabledOverride: boolean | null = null;

function truncate(value: string | undefined, maxLength: number): string | undefined {
  if (!value) return undefined;
  return value.length > maxLength ? value.slice(0, maxLength) : value;
}

function resolveCurrentRoute(): string {
  if (typeof window !== "undefined" && window.location?.pathname) {
    return window.location.pathname;
  }
  return "/";
}

function isReportingEnabled(): boolean {
  if (enabledOverride !== null) {
    return enabledOverride;
  }
  return !usesMockServices;
}

/**
 * Extracts a normalized message and optional stack trace from an unknown thrown value.
 */
export function extractErrorDetails(value: unknown, fallbackMessage = "Unknown error"): { message: string; stack?: string } {
  if (value instanceof Error) {
    return {
      message: value.message || fallbackMessage,
      stack: value.stack,
    };
  }
  if (typeof value === "string" && value.trim().length > 0) {
    return { message: value };
  }
  return { message: fallbackMessage };
}

/**
 * Test-only hook to override mock/test-mode suppression and clear session deduplication state.
 */
export function resetClientErrorReporter(options?: { enabled?: boolean | null }): void {
  reportedKeys.clear();
  enabledOverride = options?.enabled ?? null;
}

/**
 * Reports a frontend crash payload to `/api/client-errors` using `navigator.sendBeacon`
 * with a fire-and-forget `fetch` fallback, deduplicated per session.
 */
export function reportClientError(input: ReportClientErrorInput): boolean {
  try {
    if (!isReportingEnabled()) {
      return false;
    }

    const route = truncate(input.route ?? resolveCurrentRoute(), MAX_ROUTE_LENGTH) ?? "/";
    const message = truncate(input.message || "Unknown error", MAX_MESSAGE_LENGTH) ?? "Unknown error";
    const stack = truncate(input.stack, MAX_STACK_LENGTH);
    const componentStack = truncate(input.componentStack, MAX_COMPONENT_STACK_LENGTH);

    const dedupKey = `${route}\0${message}\0${(stack ?? "").split("\n")[0] ?? ""}`;
    if (reportedKeys.has(dedupKey)) {
      return false;
    }
    if (reportedKeys.size >= MAX_DEDUP_ENTRIES) {
      reportedKeys.clear();
    }
    reportedKeys.add(dedupKey);

    const payload: ClientErrorPayload = {
      route,
      message,
      ...(stack ? { stack } : {}),
      ...(componentStack ? { componentStack } : {}),
    };

    const endpoint = `${BASE_URL}/api/client-errors`;
    const body = JSON.stringify(payload);

    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      const blob = new Blob([body], { type: "application/json" });
      if (navigator.sendBeacon(endpoint, blob)) {
        return true;
      }
    }

    if (typeof fetch === "function") {
      void fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        keepalive: true,
      }).catch(() => {
        // Ignore network errors from fire-and-forget crash reporting.
      });
      return true;
    }

    return false;
  } catch {
    return false;
  }
}

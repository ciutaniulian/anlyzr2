import { BASE_URL, httpFetch } from "./httpClient";

export interface McpRelayHealth {
  status: "ready";
  serverInfo: { name: string; version: string };
  protocolVersion: string;
  transport: "sse";
  capabilities: { tools: { listChanged: boolean } };
  endpoints: { sse: string; messages: string };
  tools: { name: string; description: string }[];
  validationAvailable: boolean;
}

export function mcpEndpoint(path: string): string {
  return new URL(`${BASE_URL.replace(/\/$/, "")}${path}`, window.location.origin).href;
}

export async function checkMcpRelay(signal?: AbortSignal): Promise<McpRelayHealth> {
  const result = await httpFetch<McpRelayHealth>("/api/mcp/health", { signal });
  if (result?.status !== "ready" || result.serverInfo?.name !== "anlyzr-cloud-relay"
    || typeof result.serverInfo.version !== "string" || result.protocolVersion !== "2024-11-05"
    || result.transport !== "sse" || typeof result.capabilities?.tools?.listChanged !== "boolean"
    || result.endpoints?.sse !== "/api/mcp/sse" || result.endpoints?.messages !== "/api/mcp/messages"
    || !Array.isArray(result.tools) || !result.tools.every(tool => tool && typeof tool.name === "string" && typeof tool.description === "string")
    || typeof result.validationAvailable !== "boolean") {
    throw new Error("The backend did not return a valid Anlyzr relay handshake.");
  }
  return result;
}

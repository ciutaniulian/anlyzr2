#!/usr/bin/env node
import * as readline from "node:readline";

const apiBaseUrl = process.env.ANLYZR_API_URL || "http://localhost:8080";
const credential = process.env.ANLYZR_API_KEY || process.env.ANLYZR_TOKEN;

if (!credential) {
  console.error("Set ANLYZR_API_KEY to a scoped MCP token before starting Anlyzr MCP.");
  process.exit(1);
}

const headers: Record<string, string> = credential.startsWith("anlyzr_") || credential.startsWith("ak_")
  ? { "X-API-Key": credential }
  : { Authorization: `Bearer ${credential}` };

const sseUrl = new URL("/api/mcp/sse", apiBaseUrl);
const abortController = new AbortController();
let postEndpoint: string | null = null;
let endpointResolver: ((url: string) => void) | null = null;
let endpointRejecter: ((err: Error) => void) | null = null;
const endpointPromise = new Promise<string>((resolve, reject) => {
  endpointResolver = resolve;
  endpointRejecter = reject;
});

let closing = false;
function closeBoth(reason?: Error) {
  if (closing) return;
  closing = true;
  if (reason) {
    console.error(`Anlyzr MCP connection failed: ${reason.message}`);
    process.exitCode = 1;
  }
  endpointRejecter?.(reason ?? new Error("MCP bridge closed before endpoint received"));
  abortController.abort();
  rl.close();
}

const rl = readline.createInterface({ input: process.stdin, terminal: false });

rl.on("line", async (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  try {
    const endpoint = postEndpoint ?? (await endpointPromise);
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: trimmed,
      signal: abortController.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
  } catch (err) {
    closeBoth(err instanceof Error ? err : new Error(String(err)));
  }
});

rl.on("close", () => {
  closeBoth();
});

async function runSSE() {
  try {
    const res = await fetch(sseUrl, {
      headers: { ...headers, Accept: "text/event-stream" },
      signal: abortController.signal,
    });
    if (!res.ok || !res.body) {
      throw new Error(`Backend MCP session closed: HTTP ${res.status}`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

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
          endpointResolver?.(postEndpoint);
        } else if (data) {
          process.stdout.write(data + "\n");
        }
      }
    }
    closeBoth(new Error("Backend MCP session closed"));
  } catch (err) {
    if (!closing && !abortController.signal.aborted) {
      closeBoth(err instanceof Error ? err : new Error(String(err)));
    }
  }
}

void runSSE();

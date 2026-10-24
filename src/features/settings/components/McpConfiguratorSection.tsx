import { useEffect, useState } from "react";
import {
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  Globe,
  Key,
  Network,
  Terminal,
  Wrench,
} from "lucide-react";
import type { ApiKeyMetadata, IAuthService } from "../../../services/contracts";
import { activeAuthService, usesMockServices } from "../../../services/serviceFactory";
import { checkMcpRelay, mcpEndpoint, type McpRelayHealth } from "../../../services/http/httpMcpService";
import { OPENAPI_YAML_SPEC } from "./openApiSpec";

interface CopySnippetProps {
  label: string;
  buttonLabel: string;
  code: string;
  fieldId: string;
  copiedField: string | null;
  onCopy: (text: string, fieldId: string, label: string) => void;
  copyLabel?: string;
  fontSize?: string;
}

function CopySnippet({
  label,
  buttonLabel,
  code,
  fieldId,
  copiedField,
  onCopy,
  copyLabel,
  fontSize = "11.5px",
}: CopySnippetProps) {
  const isCopied = copiedField === fieldId;
  const isLarge = fontSize === "12.5px";
  return (
    <div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: isLarge ? "4px" : "3px",
        }}
      >
        <span
          style={{
            fontSize: isLarge ? "12px" : "11px",
            fontWeight: isLarge ? 600 : undefined,
            color: isLarge ? "var(--ink, #1d1d1f)" : "var(--muted, #86868b)",
          }}
        >
          {label}
        </span>
        <button
          type="button"
          className="btn-secondary"
          style={{
            fontSize: isLarge ? "11.5px" : "11px",
            padding: "2px 8px",
            gap: "4px",
          }}
          onClick={() => onCopy(code, fieldId, copyLabel || label)}
        >
          {isCopied ? (
            <Check size={isLarge ? 12 : 11} color="var(--accent)" />
          ) : (
            <Copy size={isLarge ? 12 : 11} />
          )}
          {isCopied ? "Copied!" : buttonLabel}
        </button>
      </div>
      <div
        style={{
          fontFamily: "var(--font-mono, monospace)",
          fontSize,
          padding: "8px 12px",
          background: "rgba(0,0,0,0.03)",
          borderRadius: "6px",
          border: "1px solid var(--line, #e5e5ea)",
          color: "var(--ink, #1d1d1f)",
          wordBreak: "break-all",
        }}
      >
        {code}
      </div>
    </div>
  );
}

interface McpConfiguratorSectionProps {
  authService?: IAuthService;
  onNotice?: (msg: string) => void;
  checkRelay?: typeof checkMcpRelay;
}

export function McpConfiguratorSection({ authService = activeAuthService, onNotice, checkRelay = usesMockServices ? undefined : checkMcpRelay }: McpConfiguratorSectionProps) {
  const [relay, setRelay] = useState<McpRelayHealth | null>(null);
  const [relayError, setRelayError] = useState<string | null>(null);
  const [isCheckingRelay, setIsCheckingRelay] = useState(Boolean(checkRelay));
  const [apiKey, setApiKey] = useState<string>("");
  const [issuedKeyId, setIssuedKeyId] = useState<string | null>(null);
  const [keys, setKeys] = useState<ApiKeyMetadata[]>([]);
  const [keyName, setKeyName] = useState("My MCP client");
  const [allowWrite, setAllowWrite] = useState(false);
  const [keyError, setKeyError] = useState<string | null>(null);
  const [checkedAt, setCheckedAt] = useState(0);
  const [isKeyVisible, setIsKeyVisible] = useState(false);
  const [isGeneratingKey, setIsGeneratingKey] = useState(false);
  const [clientTab, setClientTab] = useState<"cursor" | "claude" | "antigravity" | "chatgpt" | "cli">("cursor");
  const [copiedField, setCopiedField] = useState<string | null>(null);

  useEffect(() => {
    setRelay(null);
    setRelayError(null);
    setIsCheckingRelay(Boolean(checkRelay));
    if (!checkRelay) return;
    const controller = new AbortController();
    const timeout = setTimeout(() => {
      setRelayError("The backend relay check timed out.");
      setIsCheckingRelay(false);
      controller.abort();
    }, 5000);
    void checkRelay(controller.signal).then((health) => {
      if (!controller.signal.aborted) setRelay(health);
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setRelayError(error instanceof Error ? error.message : "Could not verify the relay.");
    }).finally(() => {
      clearTimeout(timeout);
      if (!controller.signal.aborted) setIsCheckingRelay(false);
    });
    return () => { clearTimeout(timeout); controller.abort(); };
  }, [checkRelay]);

  useEffect(() => {
    let isMounted = true;
    void authService
      .listApiKeys()
      .then((listed) => {
        if (isMounted) { setKeys(listed); setCheckedAt(Date.now()); }
      })
      .catch((error: unknown) => {
        if (isMounted) setKeyError(error instanceof Error ? error.message : "Could not load API tokens.");
      });
    return () => {
      isMounted = false;
    };
  }, [authService]);

  async function handleCreateKey() {
    setIsGeneratingKey(true);
    setKeyError(null);
    try {
      const issued = await authService.createApiKey({
        name: keyName.trim() || "My MCP client",
        scopes: allowWrite ? ["mcp:read", "mcp:write"] : ["mcp:read"],
      });
      setApiKey(issued.apiKey);
      setIssuedKeyId(issued.id);
      setKeys((current) => [{ id: issued.id, name: issued.name, scopes: issued.scopes, createdAt: issued.createdAt, expiresAt: issued.expiresAt, revokedAt: issued.revokedAt }, ...current]);
      setCheckedAt(Date.now());
      onNotice?.("API token created. Copy it now; it will not be shown again after you leave this page.");
    } catch (error) {
      setKeyError(error instanceof Error ? error.message : "Could not create API token.");
    } finally {
      setIsGeneratingKey(false);
    }
  }

  async function handleRevokeKey(id: string) {
    setKeyError(null);
    try {
      await authService.revokeApiKey(id);
      setKeys((current) => current.map((key) => key.id === id ? { ...key, revokedAt: new Date().toISOString() } : key));
      if (issuedKeyId === id) { setApiKey(""); setIssuedKeyId(null); }
      onNotice?.("API token revoked.");
    } catch (error) {
      setKeyError(error instanceof Error ? error.message : "Could not revoke API token.");
    }
  }

  function handleCopy(text: string, fieldId: string, label: string) {
    void navigator.clipboard.writeText(text);
    setCopiedField(fieldId);
    onNotice?.(`Copied ${label} to clipboard.`);
    setTimeout(() => setCopiedField(null), 2200);
  }

  const sseEndpoint = mcpEndpoint("/api/mcp/sse");
  const messagesEndpoint = mcpEndpoint("/api/mcp/messages");
  const relayStatus = relay ? "Active" : isCheckingRelay ? "Checking" : "Not verified";

  // Cursor Configuration (.cursor/mcp.json) with native SSE transport
  const cursorConfig = {
    mcpServers: {
      anlyzr: {
        url: sseEndpoint,
        headers: {
          "X-API-Key": apiKey || "anlyzr_live_YOUR_API_KEY_HERE",
        },
      },
    },
  };

  // Claude Desktop Configuration (claude_desktop_config.json) with mcp-remote bridge
  const claudeDesktopConfig = {
    mcpServers: {
      anlyzr: {
        command: "npx",
        args: [
          "-y",
          "mcp-remote",
          sseEndpoint,
          "--header",
          `X-API-Key: ${apiKey || "anlyzr_live_YOUR_API_KEY_HERE"}`,
        ],
      },
    },
  };

  // Antigravity Configuration (mcp_config.json) wiring to local stdio bridge
  const antigravityConfig = {
    mcpServers: {
      anlyzr: {
        command: "npx",
        args: ["-y", "tsx", "scripts/anlyzr-mcp.ts"],
        env: {
          ANLYZR_API_URL: window.location.origin.replace(":5173", ":8080"),
          ANLYZR_API_KEY: apiKey || "${ANLYZR_API_KEY}",
        },
      },
    },
  };

  // Portable desktop plugin settings; the bundled bridge is installed with the package.
  const chatgptDesktopConfig = {
    $schema: "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json",
    mcpServers: {
      anlyzr: {
        type: "stdio",
        command: "node",
        args: ["${PLUGIN_ROOT}/server/anlyzr-mcp.mjs"],
        cwd: "${PLUGIN_ROOT}",
        env: {
          ANLYZR_API_URL: new URL(sseEndpoint).origin,
          ANLYZR_API_KEY: apiKey || "anlyzr_live_YOUR_API_KEY_HERE",
        },
      },
    },
  };

  const antigravityGlobalPs =
    'New-Item -ItemType SymbolicLink -Path "$HOME\\.gemini\\config\\plugins\\anlyzr" -Target (Get-Item ".\\plugins\\anlyzr").FullName';
  const antigravityGlobalBash =
    'ln -s "$(pwd)/plugins/anlyzr" "$HOME/.gemini/config/plugins/anlyzr"';
  const antigravityWorkspacePs =
    'New-Item -ItemType Directory -Force -Path ".agents\\plugins\\anlyzr"; Copy-Item -Recurse -Force "plugins\\anlyzr\\*" ".agents\\plugins\\anlyzr\\"';
  const antigravityWorkspaceBash =
    'mkdir -p .agents/plugins/anlyzr && cp -r plugins/anlyzr/* .agents/plugins/anlyzr/';

  function handleDownloadConfig(overrideTarget?: "cursor" | "claude" | "antigravity" | "chatgpt" | "openapi") {
    const target = overrideTarget || clientTab;
    let filename = "mcp_config.json";
    let content = "";
    let mimeType = "application/json";

    if (target === "openapi") {
      filename = "openapi.yaml";
      content = OPENAPI_YAML_SPEC;
      mimeType = "text/yaml;charset=utf-8";
    } else if (target === "cursor") {
      filename = "cursor-mcp.json";
      content = JSON.stringify(cursorConfig, null, 2);
      mimeType = "application/json";
    } else if (target === "claude") {
      filename = "claude_desktop_config.json";
      content = JSON.stringify(claudeDesktopConfig, null, 2);
      mimeType = "application/json";
    } else if (target === "antigravity") {
      filename = "mcp_config.json";
      content = JSON.stringify(antigravityConfig, null, 2);
      mimeType = "application/json";
    } else if (target === "chatgpt") {
      filename = "mcp.json";
      content = JSON.stringify(chatgptDesktopConfig, null, 2);
      mimeType = "application/json";
    }

    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotice?.(`Downloaded ${filename}.`);
  }

  const activeJson =
    clientTab === "cursor"
      ? JSON.stringify(cursorConfig, null, 2)
      : clientTab === "claude"
      ? JSON.stringify(claudeDesktopConfig, null, 2)
      : clientTab === "antigravity"
      ? JSON.stringify(antigravityConfig, null, 2)
      : JSON.stringify(chatgptDesktopConfig, null, 2);

  const tools = [
    { name: "anlyzr_inspect_project", desc: "Inspects project overview, validation stage, certainty score & hypotheses" },
    { name: "anlyzr_validate_hypothesis", desc: "Queues a durable validation board run; review progress and results in the workspace" },
    { name: "anlyzr_get_verdict", desc: "Returns mathematical certainty score (0-100) & official BUILD/PIVOT verdict" },
    { name: "anlyzr_create_idea", desc: "Initializes project & decomposes core assumptions into testable hypotheses" },
    { name: "anlyzr_branch_pivot", desc: "Creates versioned alternative branch with new ICP or value proposition" },
    { name: "anlyzr_export_build_spec", desc: "Exports an evidence-backed project brief; MVP scope and architecture remain to be decided" },
  ];

  return (
    <section className="panel" aria-label="Anlyzr MCP Configurator">
      <header className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <h2>AI Integrations</h2>
          <span>Connect autonomous AI assistants (Cursor, Claude Desktop, Gemini) to Anlyzr MCP</span>
        </div>
        <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
          <span className="status status-promising" style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
            <Terminal size={13} /> Local Stdio configuration
          </span>
          <span className={`status ${relay ? "status-promising" : "status-watch"}`} style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "11px" }}>
            <Network size={13} /> Cloud Relay: {relayStatus}
          </span>
        </div>
      </header>

      <div className="panel-body" style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
        <article className="data-card" aria-label="Anlyzr MCP integration preview" style={{ marginBottom: "4px" }}>
          <div className="row-between">
            <div>
              <strong style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
                <Network size={16} color="var(--accent, #0071e3)" /> Anlyzr MCP Cloud Relay
              </strong>
              <p style={{ margin: "4px 0 0 0", fontSize: "13px" }}>
                Production Model Context Protocol (MCP) server with live SSE streaming transport and HTTP JSON-RPC 2.0 relay for remote AI coding agents.
              </p>
            </div>
            <span className={`status ${relay ? "status-promising" : "status-watch"}`}>Cloud Relay {relayStatus}</span>
          </div>
        </article>
        {!checkRelay && <p>Demo configuration only. A production backend handshake is required to verify the cloud relay.</p>}
        {relayError && <p role="alert">Relay verification failed: {relayError}</p>}
        {relay && <p>Backend handshake verified. Validation board execution: {relay.validationAvailable ? "Enabled" : "Disabled"}. Relay connectivity does not verify AI provider credentials.</p>}

        {/* Live Cloud Relay Endpoints */}
        <div
          style={{
            background: "var(--card-bg, #ffffff)",
            border: "1px solid var(--line, #e5e5ea)",
            borderRadius: "10px",
            padding: "16px 20px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "12px" }}>
            <Globe size={16} color="var(--accent, #0071e3)" />
            <strong style={{ fontSize: "14px" }}>Live Cloud Relay Endpoints</strong>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: "12px" }}>
            <CopySnippet
              label="Server-Sent Events (SSE) Streaming Endpoint"
              buttonLabel="Copy SSE URL"
              code={sseEndpoint}
              fieldId="sse"
              copyLabel="SSE Endpoint"
              fontSize="12.5px"
              copiedField={copiedField}
              onCopy={handleCopy}
            />
            <CopySnippet
              label="HTTP JSON-RPC Upstream Messages Endpoint"
              buttonLabel="Copy Messages URL"
              code={messagesEndpoint}
              fieldId="messages"
              copyLabel="Messages Endpoint"
              fontSize="12.5px"
              copiedField={copiedField}
              onCopy={handleCopy}
            />
          </div>
        </div>
        <p>The SSE connection returns a session-specific messages URL. Send JSON-RPC requests to that URL, including its sessionId; responses arrive on the SSE stream.</p>

        {/* API Key Management Box */}
        <div
          style={{
            background: "var(--card-bg, #ffffff)",
            border: "1px solid var(--line, #e5e5ea)",
            borderRadius: "10px",
            padding: "16px 20px",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px", flexWrap: "wrap", gap: "8px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <Key size={16} color="var(--accent, #0071e3)" />
              <strong style={{ fontSize: "14px" }}>MCP API tokens</strong>
            </div>
            <div style={{ display: "flex", gap: "8px" }}>
              <button
                type="button"
                className="btn-secondary"
                style={{ fontSize: "12px", padding: "4px 10px", gap: "6px" }}
                disabled={!apiKey}
                onClick={() => setIsKeyVisible(!isKeyVisible)}
              >
                {isKeyVisible ? <EyeOff size={13} /> : <Eye size={13} />}
                {isKeyVisible ? "Hide" : "Show"}
              </button>
              <button
                type="button"
                className="btn-secondary"
                style={{ fontSize: "12px", padding: "4px 10px", gap: "6px" }}
                disabled={!apiKey}
                onClick={() => handleCopy(apiKey, "key", "API Key")}
              >
                {copiedField === "key" ? <Check size={13} color="var(--accent)" /> : <Copy size={13} />}
                {copiedField === "key" ? "Copied!" : "Copy Key"}
              </button>
            </div>
          </div>

          <div style={{ display: "flex", gap: 10, alignItems: "end", flexWrap: "wrap", marginBottom: 12 }}>
            <label style={{ display: "grid", gap: 4 }}>
              <span>Token name</span>
              <input value={keyName} onChange={(event) => setKeyName(event.target.value)} maxLength={80} />
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <input type="checkbox" checked={allowWrite} onChange={(event) => setAllowWrite(event.target.checked)} />
              Allow write actions
            </label>
            <button type="button" className="btn-primary" disabled={isGeneratingKey || !keyName.trim()} onClick={() => void handleCreateKey()}>
              {isGeneratingKey ? "Creating..." : "Create token"}
            </button>
          </div>
          {keyError && <p role="alert" style={{ color: "var(--bad)" }}>{keyError}</p>}
          <p style={{ fontSize: 12, color: "var(--muted)" }}>New tokens can read MCP data. Enable write actions only for clients that need to change projects.</p>
          <ul style={{ display: "grid", gap: 8, paddingLeft: 20 }}>
            {keys.map((key) => {
              const expired = Boolean(key.expiresAt && new Date(key.expiresAt).getTime() <= checkedAt);
              return <li key={key.id}>
                <strong>{key.name}</strong> · {key.scopes.join(", ")} · {key.revokedAt ? "Revoked" : expired ? "Expired" : "Active"}
                {!key.revokedAt && !expired && (
                  <button type="button" className="btn-subtle-danger" style={{ marginLeft: 8 }} aria-label={`Revoke ${key.name}`} onClick={() => void handleRevokeKey(key.id)}>Revoke</button>
                )}
              </li>;
            })}
          </ul>

          <div
            style={{
              fontFamily: "var(--font-mono, monospace)",
              fontSize: "13px",
              padding: "10px 14px",
              background: "rgba(0,0,0,0.03)",
              borderRadius: "6px",
              border: "1px solid var(--line, #e5e5ea)",
              letterSpacing: "0.5px",
              wordBreak: "break-all",
              color: "var(--ink, #1d1d1f)",
            }}
          >
            {apiKey ? (isKeyVisible ? apiKey : `${apiKey.slice(0, 12)}${"•".repeat(24)}`) : "Existing token secrets cannot be retrieved. Create a new token to see and copy its value once."}
          </div>
          <p style={{ fontSize: "12px", color: "var(--muted, #86868b)", margin: "8px 0 0 0" }}>
            Copy the newly issued token now. Pass it as <code>ANLYZR_API_KEY</code> or in the <code>X-API-Key</code> request header. It will not be shown again after you leave this page.
          </p>
        </div>

        {/* Client Configurator Tabs */}
        <div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px", flexWrap: "wrap", gap: "10px" }}>
            <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
              <button
                type="button"
                className={clientTab === "cursor" ? "btn-primary" : "btn-secondary"}
                style={{ fontSize: "12.5px", padding: "5px 14px" }}
                onClick={() => setClientTab("cursor")}
              >
                Cursor (~/.cursor/mcp.json)
              </button>
              <button
                type="button"
                className={clientTab === "claude" ? "btn-primary" : "btn-secondary"}
                style={{ fontSize: "12.5px", padding: "5px 14px" }}
                onClick={() => setClientTab("claude")}
              >
                Claude Desktop
              </button>
              <button
                type="button"
                className={clientTab === "antigravity" ? "btn-primary" : "btn-secondary"}
                style={{ fontSize: "12.5px", padding: "5px 14px" }}
                onClick={() => setClientTab("antigravity")}
              >
                Antigravity
              </button>
              <button
                type="button"
                className={clientTab === "chatgpt" ? "btn-primary" : "btn-secondary"}
                style={{ fontSize: "12.5px", padding: "5px 14px" }}
                onClick={() => setClientTab("chatgpt")}
              >
                ChatGPT
              </button>
              <button
                type="button"
                className={clientTab === "cli" ? "btn-primary" : "btn-secondary"}
                style={{ fontSize: "12.5px", padding: "5px 14px" }}
                onClick={() => setClientTab("cli")}
              >
                CLI / Stdio
              </button>
            </div>

            {clientTab !== "cli" && clientTab !== "chatgpt" && (
              <div style={{ display: "flex", gap: "8px" }}>
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ fontSize: "12px", padding: "5px 12px", gap: "6px" }}
                  onClick={() => handleCopy(activeJson, "json", "MCP Configuration JSON")}
                >
                  {copiedField === "json" ? <Check size={13} color="var(--accent)" /> : <Copy size={13} />}
                  {copiedField === "json" ? "Copied!" : "Copy JSON"}
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  style={{ fontSize: "12px", padding: "5px 12px", gap: "6px" }}
                  onClick={() => handleDownloadConfig()}
                >
                  <Download size={13} /> Download Config
                </button>
              </div>
            )}
          </div>

          {clientTab === "cli" ? (
            <div
              style={{
                background: "#1d1d1f",
                color: "#f5f5f7",
                padding: "16px",
                borderRadius: "8px",
                fontFamily: "var(--font-mono, monospace)",
                fontSize: "12.5px",
                lineHeight: 1.6,
              }}
            >
              <div style={{ color: "var(--accent, #2997ff)", marginBottom: "8px" }}># Connect to Anlyzr MCP via SSE or Stdio</div>
              <pre style={{ margin: 0, whiteSpace: "pre-wrap" }}>
{`# 1. Connect via Cloud Relay SSE:
curl -N -H "Accept: text/event-stream" -H "X-API-Key: ${apiKey || "YOUR_API_TOKEN_HERE"}" "${sseEndpoint}"

# 2. Or execute via local Stdio transport:
npm run mcp`}
              </pre>
            </div>
          ) : clientTab === "chatgpt" ? (
            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              {/* ChatGPT Desktop (Native MCP) */}
              <div
                style={{
                  background: "var(--card-bg, #ffffff)",
                  border: "1px solid var(--line, #e5e5ea)",
                  borderRadius: "10px",
                  padding: "16px 20px",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px", flexWrap: "wrap", gap: "8px" }}>
                  <div>
                    <strong style={{ fontSize: "14px", display: "inline-flex", alignItems: "center", gap: "8px" }}>
                      <Network size={16} color="var(--accent, #0071e3)" /> ChatGPT desktop plugin
                    </strong>
                    <p style={{ margin: "4px 0 0 0", fontSize: "12.5px", color: "var(--muted, #86868b)" }}>
                      Install the Anlyzr desktop plugin package, then place this settings file alongside its manifest and bundled server. A settings file alone does not install the plugin. Requires Node 22 or later and a locally executing chat.
                    </p>
                  </div>
                  <div style={{ display: "flex", gap: "8px" }}>
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ fontSize: "12px", padding: "4px 10px", gap: "6px" }}
                      onClick={() => handleCopy(activeJson, "chatgpt-json", "ChatGPT plugin MCP settings")}
                    >
                      {copiedField === "chatgpt-json" ? <Check size={13} color="var(--accent)" /> : <Copy size={13} />}
                      {copiedField === "chatgpt-json" ? "Copied!" : "Copy plugin MCP settings"}
                    </button>
                    <button
                      type="button"
                      className="btn-primary"
                      style={{ fontSize: "12px", padding: "4px 10px", gap: "6px" }}
                      onClick={() => handleDownloadConfig("chatgpt")}
                    >
                      <Download size={13} /> Download plugin settings
                    </button>
                  </div>
                </div>
                <div
                  style={{
                    background: "#1d1d1f",
                    color: "#f5f5f7",
                    padding: "14px",
                    borderRadius: "8px",
                    fontFamily: "var(--font-mono, monospace)",
                    fontSize: "12px",
                    lineHeight: 1.5,
                    overflowX: "auto",
                  }}
                >
                  <pre style={{ margin: 0 }}>{activeJson}</pre>
                </div>
              </div>

              {/* ChatGPT Web (Custom GPT Action with OpenAPI) */}
              <div
                style={{
                  background: "var(--card-bg, #ffffff)",
                  border: "1px solid var(--line, #e5e5ea)",
                  borderRadius: "10px",
                  padding: "16px 20px",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px", flexWrap: "wrap", gap: "8px" }}>
                  <div>
                    <strong style={{ fontSize: "14px", display: "inline-flex", alignItems: "center", gap: "8px" }}>
                      <Globe size={16} color="var(--accent, #0071e3)" /> ChatGPT Web (Custom GPT Action)
                    </strong>
                    <p style={{ margin: "4px 0 0 0", fontSize: "12.5px", color: "var(--muted, #86868b)" }}>
                      Configure a Custom GPT Action in ChatGPT Web using Anlyzr's OpenAPI 3.1.0 specification with <code>X-API-Key</code> authentication.
                    </p>
                  </div>
                  <div style={{ display: "flex", gap: "8px" }}>
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ fontSize: "12px", padding: "4px 10px", gap: "6px" }}
                      onClick={() => handleCopy(OPENAPI_YAML_SPEC, "openapi", "OpenAPI Specification")}
                    >
                      {copiedField === "openapi" ? <Check size={13} color="var(--accent)" /> : <Copy size={13} />}
                      {copiedField === "openapi" ? "Copied!" : "Copy OpenAPI Spec"}
                    </button>
                    <button
                      type="button"
                      className="btn-primary"
                      style={{ fontSize: "12px", padding: "4px 10px", gap: "6px" }}
                      onClick={() => handleDownloadConfig("openapi")}
                    >
                      <Download size={13} /> Download OpenAPI Spec
                    </button>
                  </div>
                </div>

                <div style={{ fontSize: "12px", color: "var(--ink, #1d1d1f)", margin: "8px 0 12px 0", lineHeight: 1.6 }}>
                  <strong>Setup Steps:</strong>
                  <ol style={{ margin: "4px 0 0 0", paddingLeft: "18px" }}>
                    <li>In ChatGPT Web, navigate to <strong>Explore GPTs</strong> &rarr; <strong>Create a GPT</strong> &rarr; <strong>Configure</strong>.</li>
                    <li>Under <strong>Actions</strong>, click <strong>Create new action</strong>.</li>
                    <li>Under <strong>Authentication</strong>, select <strong>API Key</strong>, Auth Type <strong>Custom</strong>, and Header Name <strong><code>X-API-Key</code></strong>.</li>
                    <li>Paste your Anlyzr MCP token into the Value field.</li>
                    <li>Paste or import the OpenAPI specification below into the <strong>Schema</strong> box.</li>
                  </ol>
                </div>

                <div
                  style={{
                    background: "#1d1d1f",
                    color: "#f5f5f7",
                    padding: "14px",
                    borderRadius: "8px",
                    fontFamily: "var(--font-mono, monospace)",
                    fontSize: "12px",
                    lineHeight: 1.5,
                    maxHeight: "320px",
                    overflowY: "auto",
                    overflowX: "auto",
                  }}
                >
                  <pre style={{ margin: 0 }}>{OPENAPI_YAML_SPEC}</pre>
                </div>
              </div>
            </div>
          ) : (
            <>
              <div
                style={{
                  background: "#1d1d1f",
                  color: "#f5f5f7",
                  padding: "16px",
                  borderRadius: "8px",
                  fontFamily: "var(--font-mono, monospace)",
                  fontSize: "12px",
                  lineHeight: 1.5,
                  overflowX: "auto",
                }}
              >
                <pre style={{ margin: 0 }}>{activeJson}</pre>
              </div>

              {clientTab === "antigravity" && (
                <div
                  style={{
                    marginTop: "16px",
                    background: "var(--card-bg, #ffffff)",
                    border: "1px solid var(--line, #e5e5ea)",
                    borderRadius: "10px",
                    padding: "16px 20px",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
                    <Terminal size={16} color="var(--accent, #0071e3)" />
                    <strong style={{ fontSize: "14px" }}>Antigravity Plugin Installation</strong>
                  </div>
                  <p style={{ fontSize: "12.5px", color: "var(--muted, #86868b)", margin: "0 0 14px 0" }}>
                    Anlyzr is packaged as a native Antigravity plugin in <code>plugins/anlyzr</code>. Register it globally across all Antigravity workspaces or locally in this workspace:
                  </p>

                  <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: "14px" }}>
                    <div>
                      <div style={{ fontSize: "12px", fontWeight: 600, color: "var(--ink, #1d1d1f)", marginBottom: "6px" }}>
                        Global Installation (All Workspaces)
                      </div>
                      <div style={{ display: "grid", gap: "8px" }}>
                        <CopySnippet
                          label="PowerShell (Windows)"
                          buttonLabel="Copy PowerShell"
                          code={antigravityGlobalPs}
                          fieldId="ag-gl-ps"
                          copyLabel="Global PowerShell command"
                          copiedField={copiedField}
                          onCopy={handleCopy}
                        />
                        <CopySnippet
                          label="Bash (macOS / Linux)"
                          buttonLabel="Copy Bash"
                          code={antigravityGlobalBash}
                          fieldId="ag-gl-bash"
                          copyLabel="Global Bash command"
                          copiedField={copiedField}
                          onCopy={handleCopy}
                        />
                      </div>
                    </div>

                    <div>
                      <div style={{ fontSize: "12px", fontWeight: 600, color: "var(--ink, #1d1d1f)", marginBottom: "6px" }}>
                        Active Workspace Installation (<code>.agents/plugins/anlyzr</code>)
                      </div>
                      <div style={{ display: "grid", gap: "8px" }}>
                        <CopySnippet
                          label="PowerShell (Windows)"
                          buttonLabel="Copy PowerShell"
                          code={antigravityWorkspacePs}
                          fieldId="ag-ws-ps"
                          copyLabel="Workspace PowerShell command"
                          copiedField={copiedField}
                          onCopy={handleCopy}
                        />
                        <CopySnippet
                          label="Bash (macOS / Linux)"
                          buttonLabel="Copy Bash"
                          code={antigravityWorkspaceBash}
                          fieldId="ag-ws-bash"
                          copyLabel="Workspace Bash command"
                          copiedField={copiedField}
                          onCopy={handleCopy}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Registered tools reference */}
        <div>
          <h3 style={{ fontSize: "13px", textTransform: "uppercase", letterSpacing: "0.5px", color: "var(--muted, #86868b)", marginBottom: "10px", display: "flex", alignItems: "center", gap: "6px" }}>
            <Wrench size={14} /> {relay ? "Registered Autonomous Agent Tools" : "Agent Tool Reference"} ({relay ? relay.tools.length : tools.length})
          </h3>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "10px" }}>
            {(relay ? relay.tools.map(t => ({ name: t.name, desc: t.description })) : tools).map((t) => (
              <div
                key={t.name}
                style={{
                  background: "var(--card-bg, #ffffff)",
                  border: "1px solid var(--line, #e5e5ea)",
                  borderRadius: "8px",
                  padding: "10px 14px",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "4px" }}>
                  <Terminal size={12} color="var(--accent, #0071e3)" />
                  <code style={{ fontSize: "12px", fontWeight: 600, color: "var(--ink, #1d1d1f)" }}>{t.name}</code>
                </div>
                <p style={{ fontSize: "11.5px", color: "var(--muted, #86868b)", margin: 0 }}>{t.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

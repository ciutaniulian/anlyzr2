import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Bot,
  Check,
  ChevronRight,
  Code2,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileCode2,
  Ghost,
  Key,
  Network,
  Plus,
  SlidersVertical,
  Sparkles,
  Terminal,
  Wrench,
} from "lucide-react";
import { Modal } from "../../../components/ui/Modal";
import type { ApiKeyMetadata, IAuthService } from "../../../services/contracts";
import { checkMcpRelay, mcpEndpoint, type McpRelayHealth } from "../../../services/http/httpMcpService";
import { activeAuthService, usesMockServices } from "../../../services/serviceFactory";
import { OPENAPI_YAML_SPEC } from "./openApiSpec";

type AgentTargetId = "claude-code" | "codex" | "cursor" | "vscode" | "xcode" | "kiro" | "other" | "manual";
type OtherClientId = "antigravity" | "chatgpt" | "claude-desktop";

interface AgentCardSpec {
  id: Exclude<AgentTargetId, "manual">;
  label: string;
  configPath?: string;
  filename?: string;
  icon: typeof Sparkles;
  iconBg: string;
  iconColor: string;
}

const AGENT_CARDS: AgentCardSpec[] = [
  { id: "claude-code", label: "Claude Code", configPath: ".mcp.json", filename: "claude-mcp.json", icon: Sparkles, iconBg: "rgba(217, 119, 87, 0.14)", iconColor: "#d97757" },
  { id: "codex", label: "Codex", configPath: "~/.codex/mcp.json", filename: "codex-mcp.json", icon: Terminal, iconBg: "rgba(59, 130, 246, 0.14)", iconColor: "#2563eb" },
  { id: "cursor", label: "Cursor", configPath: "~/.cursor/mcp.json", filename: "cursor-mcp.json", icon: Code2, iconBg: "rgba(107, 114, 128, 0.14)", iconColor: "var(--ink)" },
  { id: "vscode", label: "VS Code", configPath: ".vscode/mcp.json", filename: "vscode-mcp.json", icon: FileCode2, iconBg: "rgba(14, 165, 233, 0.14)", iconColor: "#0284c7" },
  { id: "xcode", label: "Xcode", configPath: "Xcode MCP Client", filename: "xcode-mcp.json", icon: Wrench, iconBg: "rgba(37, 99, 235, 0.14)", iconColor: "#1d4ed8" },
  { id: "kiro", label: "Kiro", configPath: ".kiro/settings/mcp.json", filename: "kiro-mcp.json", icon: Ghost, iconBg: "rgba(147, 51, 234, 0.14)", iconColor: "#7e22ce" },
  { id: "other", label: "Other AI tools", icon: Bot, iconBg: "rgba(107, 114, 128, 0.14)", iconColor: "var(--muted)" },
];

const DEFAULT_TOOLS = [
  { name: "anlyzr_inspect_project", desc: "Inspects project overview, validation stage, certainty score & hypotheses" },
  { name: "anlyzr_validate_hypothesis", desc: "Queues a durable validation board run; review progress and results in the workspace" },
  { name: "anlyzr_get_verdict", desc: "Returns mathematical certainty score (0-100) & official BUILD/PIVOT verdict" },
  { name: "anlyzr_create_idea", desc: "Initializes project & decomposes core assumptions into testable hypotheses" },
  { name: "anlyzr_branch_pivot", desc: "Creates versioned alternative branch with new ICP or value proposition" },
  { name: "anlyzr_export_build_spec", desc: "Exports an evidence-backed project brief; MVP scope and architecture remain to be decided" },
];

function CopySnippet({
  label,
  buttonLabel,
  code,
  fieldId,
  copiedField,
  onCopy,
}: {
  label: string;
  buttonLabel: string;
  code: string;
  fieldId: string;
  copiedField: string | null;
  onCopy: (text: string, fieldId: string, label: string) => void;
}) {
  const isCopied = copiedField === fieldId;
  return (
    <div style={{ display: "grid", gap: "4px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
        <span style={{ fontSize: "12px", fontWeight: 600, color: "var(--ink)" }}>{label}</span>
        <button
          type="button"
          className="btn-secondary"
          style={{ fontSize: "11.5px", padding: "3px 9px", minHeight: "26px" }}
          onClick={() => onCopy(code, fieldId, label)}
        >
          {isCopied ? <Check size={12} color="var(--accent)" /> : <Copy size={12} />}
          {isCopied ? "Copied!" : buttonLabel}
        </button>
      </div>
      <pre
        style={{
          margin: 0,
          padding: "10px 12px",
          borderRadius: "8px",
          border: "1px solid var(--line)",
          background: "var(--bg-elevated, #1d1d1f)",
          color: "#f5f5f7",
          fontFamily: "var(--font-mono, monospace)",
          fontSize: "11.5px",
          lineHeight: 1.5,
          overflowX: "auto",
          whiteSpace: "pre-wrap",
          wordBreak: "break-all",
        }}
      >
        {code}
      </pre>
    </div>
  );
}

interface McpConfiguratorSectionProps {
  authService?: IAuthService;
  onNotice?: (msg: string) => void;
  checkRelay?: typeof checkMcpRelay;
  defaultOpen?: boolean;
}

export function McpConfiguratorSection({
  authService = activeAuthService,
  onNotice,
  checkRelay = usesMockServices ? undefined : checkMcpRelay,
  defaultOpen = false,
}: McpConfiguratorSectionProps) {
  const [relay, setRelay] = useState<McpRelayHealth | null>(null);
  const [relayError, setRelayError] = useState<string | null>(null);
  const [isCheckingRelay, setIsCheckingRelay] = useState(Boolean(checkRelay));
  const [keys, setKeys] = useState<ApiKeyMetadata[]>([]);
  const [checkedAt, setCheckedAt] = useState(0);
  const [apiKey, setApiKey] = useState("");
  const [issuedKeyId, setIssuedKeyId] = useState<string | null>(null);
  const [keyName, setKeyName] = useState("My MCP client");
  const [allowWrite, setAllowWrite] = useState(false);
  const [keyError, setKeyError] = useState<string | null>(null);
  const [isKeyVisible, setIsKeyVisible] = useState(false);
  const [isGeneratingKey, setIsGeneratingKey] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const [isModalOpen, setIsModalOpen] = useState(defaultOpen);
  const [selectedAgent, setSelectedAgent] = useState<AgentTargetId | null>(null);
  const [otherClient, setOtherClient] = useState<OtherClientId>("antigravity");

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
    void checkRelay(controller.signal)
      .then((health) => {
        if (!controller.signal.aborted) setRelay(health);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setRelayError(error instanceof Error ? error.message : "Could not verify the relay.");
        }
      })
      .finally(() => {
        clearTimeout(timeout);
        if (!controller.signal.aborted) setIsCheckingRelay(false);
      });
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [checkRelay]);

  useEffect(() => {
    let isMounted = true;
    void authService
      .listApiKeys()
      .then((listed) => {
        if (isMounted) {
          setKeys(listed);
          setCheckedAt(Date.now());
        }
      })
      .catch((error: unknown) => {
        if (isMounted) {
          setKeyError(error instanceof Error ? error.message : "Could not load API tokens.");
        }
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
      setKeys((current) => [
        {
          id: issued.id,
          name: issued.name,
          scopes: issued.scopes,
          createdAt: issued.createdAt,
          expiresAt: issued.expiresAt,
          revokedAt: issued.revokedAt,
        },
        ...current,
      ]);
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
      setKeys((current) =>
        current.map((key) => (key.id === id ? { ...key, revokedAt: new Date().toISOString() } : key))
      );
      if (issuedKeyId === id) {
        setApiKey("");
        setIssuedKeyId(null);
      }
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

  function triggerDownload(filename: string, content: string, mimeType = "application/json") {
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

  const sseEndpoint = mcpEndpoint("/api/mcp/sse");
  const messagesEndpoint = mcpEndpoint("/api/mcp/messages");
  const relayStatus = relay ? "Active" : isCheckingRelay ? "Checking" : "Not verified";
  const tokenPlaceholder = apiKey || "anlyzr_live_YOUR_API_KEY_HERE";
  const activeConnectionsCount = keys.filter((k) => {
    const expired = Boolean(k.expiresAt && new Date(k.expiresAt).getTime() <= checkedAt);
    return !k.revokedAt && !expired;
  }).length;

  function buildAgentSnippet(agent: Exclude<AgentTargetId, "other" | "manual">): {
    json: string;
    cli?: string;
    filename: string;
  } {
    const sseServer = { url: sseEndpoint, headers: { "X-API-Key": tokenPlaceholder } };
    if (agent === "vscode") {
      return {
        filename: "vscode-mcp.json",
        json: JSON.stringify({ servers: { anlyzr: { type: "sse", ...sseServer } } }, null, 2),
      };
    }
    const cli =
      agent === "claude-code"
        ? `claude mcp add --transport sse anlyzr "${sseEndpoint}" --header "X-API-Key: ${tokenPlaceholder}"`
        : agent === "codex"
        ? `codex mcp add anlyzr --url "${sseEndpoint}"`
        : undefined;
    const filename = AGENT_CARDS.find((card) => card.id === agent)?.filename ?? "mcp.json";
    return {
      filename,
      cli,
      json: JSON.stringify({ mcpServers: { anlyzr: sseServer } }, null, 2),
    };
  }

  const antigravityJson = JSON.stringify(
    {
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
    },
    null,
    2
  );

  const chatgptJson = JSON.stringify(
    {
      $schema: "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json",
      mcpServers: {
        anlyzr: {
          type: "stdio",
          command: "node",
          args: ["${PLUGIN_ROOT}/server/anlyzr-mcp.mjs"],
          cwd: "${PLUGIN_ROOT}",
          env: {
            ANLYZR_API_URL: new URL(sseEndpoint).origin,
            ANLYZR_API_KEY: tokenPlaceholder,
          },
        },
      },
    },
    null,
    2
  );

  const claudeDesktopJson = JSON.stringify(
    {
      mcpServers: {
        anlyzr: {
          command: "npx",
          args: ["-y", "mcp-remote", sseEndpoint, "--header", `X-API-Key: ${tokenPlaceholder}`],
        },
      },
    },
    null,
    2
  );

  const registeredTools = relay
    ? relay.tools.map((t) => ({ name: t.name, desc: t.description }))
    : DEFAULT_TOOLS;

  function closeModal() {
    setIsModalOpen(false);
    setSelectedAgent(null);
  }

  const activeCard =
    selectedAgent && selectedAgent !== "other" && selectedAgent !== "manual"
      ? AGENT_CARDS.find((c) => c.id === selectedAgent)
      : undefined;

  return (
    <section className="panel" aria-label="Anlyzr MCP Configurator">
      <header
        className="panel-header"
        style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}
      >
        <div>
          <h2>AI Integrations</h2>
          <span>Connect third-party agents to Anlyzr MCP</span>
        </div>
        <span
          className={`status ${relay ? "status-promising" : "status-watch"}`}
          style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "11px" }}
        >
          <Network size={13} /> Cloud Relay: {relayStatus}
        </span>
      </header>

      <div className="panel-body" style={{ display: "grid", gap: "10px", padding: "16px 20px" }}>
        {/* Compact Figma-style MCP bar */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px",
            padding: "10px 14px",
            borderRadius: "10px",
            border: "1px solid var(--line)",
            background: "var(--surface-solid)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <strong style={{ fontSize: "14px", fontWeight: 700, color: "var(--ink)" }}>MCP</strong>
            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              style={{
                padding: "3px 10px",
                borderRadius: "999px",
                border: "1px solid var(--line-strong)",
                background: "var(--surface-subtle)",
                color: "var(--ink)",
                fontSize: "12.5px",
                fontWeight: 500,
                cursor: "pointer",
              }}
            >
              {activeConnectionsCount} {activeConnectionsCount === 1 ? "connection" : "connections"}
            </button>
          </div>
          <button
            type="button"
            className="btn-secondary"
            aria-label="Configure Anlyzr MCP"
            onClick={() => setIsModalOpen(true)}
            style={{ padding: "6px 10px", minHeight: "32px" }}
          >
            <SlidersVertical size={15} />
          </button>
        </div>

        {!checkRelay && (
          <p style={{ margin: 0, fontSize: "12px", color: "var(--muted)" }}>
            Demo configuration only. A production backend handshake is required to verify the cloud relay.
          </p>
        )}
        {relayError && (
          <p role="alert" style={{ margin: 0, fontSize: "12.5px", color: "var(--bad)" }}>
            Relay verification failed: {relayError}
          </p>
        )}
        {relay && (
          <p style={{ margin: 0, fontSize: "12px", color: "var(--muted)" }}>
            Backend handshake verified. Validation board execution:{" "}
            {relay.validationAvailable ? "Enabled" : "Disabled"}.
          </p>
        )}
      </div>

      <Modal isOpen={isModalOpen} title="Anlyzr MCP" onClose={closeModal} maxWidth="640px">
        <div style={{ display: "grid", gap: "16px" }}>
          {selectedAgent === null ? (
            <>
              <div>
                <h3 style={{ margin: "0 0 4px 0", fontSize: "15px", fontWeight: 700, color: "var(--ink)" }}>
                  Integrate Anlyzr MCP with third-party agents
                </h3>
                <p style={{ margin: 0, fontSize: "13px", color: "var(--muted)" }}>
                  There are different ways to integrate depending on which agent or tool you use.
                </p>
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))",
                  gap: "10px",
                }}
              >
                {AGENT_CARDS.map((card) => {
                  const Icon = card.icon;
                  const isOther = card.id === "other";
                  return (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => setSelectedAgent(card.id)}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "10px",
                        padding: "12px 14px",
                        borderRadius: "10px",
                        border: "1px solid var(--line-strong)",
                        background: "var(--surface-solid)",
                        color: "var(--ink)",
                        cursor: "pointer",
                        fontSize: "13px",
                        fontWeight: 600,
                        textAlign: "left",
                      }}
                    >
                      <span style={{ display: "inline-flex", alignItems: "center", gap: "10px" }}>
                        <span
                          style={{
                            width: "26px",
                            height: "26px",
                            borderRadius: "7px",
                            background: card.iconBg,
                            color: card.iconColor,
                            display: "grid",
                            placeItems: "center",
                            flexShrink: 0,
                          }}
                        >
                          <Icon size={15} />
                        </span>
                        <span>{card.label}</span>
                      </span>
                      {isOther ? <ChevronRight size={15} color="var(--muted)" /> : <Plus size={15} color="var(--muted)" />}
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <div style={{ display: "grid", gap: "14px" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ fontSize: "12px", padding: "4px 10px" }}
                  onClick={() => setSelectedAgent(null)}
                >
                  <ArrowLeft size={14} /> Back to agents
                </button>
                <strong style={{ fontSize: "13.5px", color: "var(--ink)" }}>
                  {selectedAgent === "manual"
                    ? "Manual Setup & Relay"
                    : selectedAgent === "other"
                    ? "Other AI tools"
                    : activeCard?.label}
                </strong>
              </div>

              {/* Compact MCP API Token Bar */}
              <div
                style={{
                  padding: "12px 14px",
                  borderRadius: "10px",
                  border: "1px solid var(--line)",
                  background: "var(--surface-subtle)",
                  display: "grid",
                  gap: "10px",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "12.5px", fontWeight: 700, color: "var(--ink)" }}>
                    <Key size={14} color="var(--accent)" /> MCP API tokens
                  </span>
                  <div style={{ display: "flex", gap: "6px" }}>
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ fontSize: "11.5px", padding: "3px 8px", minHeight: "26px" }}
                      disabled={!apiKey}
                      onClick={() => setIsKeyVisible(!isKeyVisible)}
                    >
                      {isKeyVisible ? <EyeOff size={12} /> : <Eye size={12} />}
                      {isKeyVisible ? "Hide" : "Show"}
                    </button>
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ fontSize: "11.5px", padding: "3px 8px", minHeight: "26px" }}
                      disabled={!apiKey}
                      onClick={() => handleCopy(apiKey, "key", "API Key")}
                    >
                      {copiedField === "key" ? <Check size={12} color="var(--accent)" /> : <Copy size={12} />}
                      {copiedField === "key" ? "Copied!" : "Copy Key"}
                    </button>
                  </div>
                </div>

                <div style={{ display: "flex", gap: "8px", alignItems: "end", flexWrap: "wrap" }}>
                  <label style={{ display: "grid", gap: "3px", flex: "1 1 160px", fontSize: "12px" }}>
                    <span>Token name</span>
                    <input value={keyName} onChange={(e) => setKeyName(e.target.value)} maxLength={80} />
                  </label>
                  <label style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12px", paddingBottom: "6px" }}>
                    <input
                      type="checkbox"
                      checked={allowWrite}
                      onChange={(e) => setAllowWrite(e.target.checked)}
                      style={{ width: "auto", minHeight: "auto" }}
                    />
                    Allow write actions
                  </label>
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={isGeneratingKey || !keyName.trim()}
                    onClick={() => void handleCreateKey()}
                  >
                    {isGeneratingKey ? "Creating..." : "Create token"}
                  </button>
                </div>

                {keyError && <p role="alert" style={{ margin: 0, fontSize: "12px", color: "var(--bad)" }}>{keyError}</p>}

                <div
                  style={{
                    fontFamily: "var(--font-mono, monospace)",
                    fontSize: "12px",
                    padding: "7px 10px",
                    borderRadius: "6px",
                    border: "1px solid var(--line)",
                    background: "var(--surface-solid)",
                    color: "var(--ink)",
                    wordBreak: "break-all",
                  }}
                >
                  {apiKey
                    ? isKeyVisible
                      ? apiKey
                      : `${apiKey.slice(0, 12)}${"•".repeat(20)}`
                    : "Existing token secrets cannot be retrieved. Create a new token to see and copy its value once."}
                </div>

                {keys.length > 0 && (
                  <ul style={{ margin: 0, paddingLeft: "18px", display: "grid", gap: "4px", fontSize: "12px" }}>
                    {keys.map((key) => {
                      const expired = Boolean(key.expiresAt && new Date(key.expiresAt).getTime() <= checkedAt);
                      return (
                        <li key={key.id}>
                          <strong>{key.name}</strong> · {key.scopes.join(", ")} ·{" "}
                          {key.revokedAt ? "Revoked" : expired ? "Expired" : "Active"}
                          {!key.revokedAt && !expired && (
                            <button
                              type="button"
                              className="btn-subtle-danger"
                              style={{ marginLeft: "8px", minHeight: "22px", padding: "0 6px", fontSize: "11px" }}
                              aria-label={`Revoke ${key.name}`}
                              onClick={() => void handleRevokeKey(key.id)}
                            >
                              Revoke
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {activeCard && selectedAgent !== "other" && selectedAgent !== "manual" && (() => {
                const snippet = buildAgentSnippet(activeCard.id as Exclude<AgentTargetId, "other" | "manual">);
                return (
                  <div style={{ display: "grid", gap: "12px" }}>
                    {snippet.cli && (
                      <CopySnippet
                        label={`${activeCard.label} CLI command`}
                        buttonLabel="Copy Command"
                        code={snippet.cli}
                        fieldId={`${activeCard.id}-cli`}
                        copiedField={copiedField}
                        onCopy={handleCopy}
                      />
                    )}
                    <CopySnippet
                      label={`Configuration (${activeCard.configPath ?? snippet.filename})`}
                      buttonLabel="Copy JSON"
                      code={snippet.json}
                      fieldId={`${activeCard.id}-json`}
                      copiedField={copiedField}
                      onCopy={handleCopy}
                    />
                    <div style={{ display: "flex", justifyContent: "flex-end" }}>
                      <button
                        type="button"
                        className="btn-secondary"
                        style={{ fontSize: "12px" }}
                        onClick={() => triggerDownload(snippet.filename, snippet.json)}
                      >
                        <Download size={13} /> Download {snippet.filename}
                      </button>
                    </div>
                  </div>
                );
              })()}

              {selectedAgent === "other" && (
                <div style={{ display: "grid", gap: "12px" }}>
                  <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                    {(
                      [
                        { id: "antigravity", label: "Antigravity" },
                        { id: "chatgpt", label: "ChatGPT" },
                        { id: "claude-desktop", label: "Claude Desktop" },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        className={otherClient === tab.id ? "btn-primary" : "btn-secondary"}
                        style={{ fontSize: "12px" }}
                        onClick={() => setOtherClient(tab.id)}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  {otherClient === "antigravity" && (
                    <>
                      <CopySnippet
                        label="Antigravity MCP (mcp_config.json)"
                        buttonLabel="Copy JSON"
                        code={antigravityJson}
                        fieldId="antigravity-json"
                        copiedField={copiedField}
                        onCopy={handleCopy}
                      />
                      <div style={{ display: "flex", justifyContent: "flex-end" }}>
                        <button
                          type="button"
                          className="btn-secondary"
                          onClick={() => triggerDownload("mcp_config.json", antigravityJson)}
                        >
                          <Download size={13} /> Download mcp_config.json
                        </button>
                      </div>
                    </>
                  )}

                  {otherClient === "chatgpt" && (
                    <>
                      <CopySnippet
                        label="ChatGPT Desktop Plugin (mcp.json)"
                        buttonLabel="Copy JSON"
                        code={chatgptJson}
                        fieldId="chatgpt-json"
                        copiedField={copiedField}
                        onCopy={handleCopy}
                      />
                      <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end", flexWrap: "wrap" }}>
                        <button
                          type="button"
                          className="btn-secondary"
                          onClick={() => triggerDownload("mcp.json", chatgptJson)}
                        >
                          <Download size={13} /> Download mcp.json
                        </button>
                        <button
                          type="button"
                          className="btn-secondary"
                          onClick={() => handleCopy(OPENAPI_YAML_SPEC, "openapi", "OpenAPI Specification")}
                        >
                          {copiedField === "openapi" ? <Check size={13} /> : <Copy size={13} />}
                          {copiedField === "openapi" ? "Copied!" : "Copy OpenAPI Spec"}
                        </button>
                        <button
                          type="button"
                          className="btn-secondary"
                          onClick={() => triggerDownload("openapi.yaml", OPENAPI_YAML_SPEC, "text/yaml;charset=utf-8")}
                        >
                          <Download size={13} /> Download openapi.yaml
                        </button>
                      </div>
                    </>
                  )}

                  {otherClient === "claude-desktop" && (
                    <>
                      <CopySnippet
                        label="Claude Desktop (claude_desktop_config.json)"
                        buttonLabel="Copy JSON"
                        code={claudeDesktopJson}
                        fieldId="claude-desktop-json"
                        copiedField={copiedField}
                        onCopy={handleCopy}
                      />
                      <div style={{ display: "flex", justifyContent: "flex-end" }}>
                        <button
                          type="button"
                          className="btn-secondary"
                          onClick={() => triggerDownload("claude_desktop_config.json", claudeDesktopJson)}
                        >
                          <Download size={13} /> Download claude_desktop_config.json
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}

              {selectedAgent === "manual" && (
                <div style={{ display: "grid", gap: "12px" }}>
                  <CopySnippet
                    label="Server-Sent Events (SSE) Endpoint"
                    buttonLabel="Copy SSE URL"
                    code={sseEndpoint}
                    fieldId="sse"
                    copiedField={copiedField}
                    onCopy={handleCopy}
                  />
                  <CopySnippet
                    label="HTTP JSON-RPC Messages Endpoint"
                    buttonLabel="Copy Messages URL"
                    code={messagesEndpoint}
                    fieldId="messages"
                    copiedField={copiedField}
                    onCopy={handleCopy}
                  />
                  <CopySnippet
                    label="CLI / Stdio"
                    buttonLabel="Copy CLI"
                    code={`curl -N -H "Accept: text/event-stream" -H "X-API-Key: ${tokenPlaceholder}" "${sseEndpoint}"\n\n# Or local stdio:\nnpm run mcp`}
                    fieldId="cli"
                    copiedField={copiedField}
                    onCopy={handleCopy}
                  />
                  <div style={{ display: "grid", gap: "6px" }}>
                    <span style={{ fontSize: "12px", fontWeight: 600, color: "var(--ink)" }}>
                      Registered MCP Tools ({registeredTools.length})
                    </span>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "8px" }}>
                      {registeredTools.map((tool) => (
                        <div
                          key={tool.name}
                          style={{
                            padding: "8px 10px",
                            borderRadius: "8px",
                            border: "1px solid var(--line)",
                            background: "var(--surface-solid)",
                          }}
                        >
                          <code style={{ fontSize: "11.5px", fontWeight: 600, color: "var(--ink)" }}>{tool.name}</code>
                          <p style={{ margin: "2px 0 0 0", fontSize: "11px", color: "var(--muted)" }}>{tool.desc}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Figma-style modal footer */}
          <footer
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "12px",
              paddingTop: "14px",
              borderTop: "1px solid var(--line)",
            }}
          >
            <button
              type="button"
              className="btn-subtle"
              aria-pressed={selectedAgent === "manual"}
              onClick={() => setSelectedAgent(selectedAgent === "manual" ? null : "manual")}
              style={{ color: "var(--accent)", gap: "6px", fontSize: "12.5px" }}
            >
              <SlidersVertical size={14} /> Install manually
            </button>
            <button type="button" className="btn-primary" onClick={closeModal}>
              Done
            </button>
          </footer>
        </div>
      </Modal>
    </section>
  );
}

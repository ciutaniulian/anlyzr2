import { Cpu, ExternalLink, Mail, ShieldCheck } from "lucide-react";
import { Button } from "../../../components/ui/Button";
import { Drawer } from "../../../components/ui/Drawer";
import { loadIntegrationsConfig } from "../integrationsStore";
import { McpConfiguratorSection } from "./McpConfiguratorSection";

interface IntegrationsConfigPanelProps {
  compact?: boolean;
}

export function IntegrationsConfigPanel({ compact = false }: IntegrationsConfigPanelProps) {
  const config = loadIntegrationsConfig();

  return (
    <section
      className="panel"
      aria-label="Platform Runtime Configuration"
      style={{ padding: compact ? "16px" : "20px" }}
    >
      <header
        className="panel-header"
        style={{
          padding: 0,
          border: "none",
          marginBottom: "14px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "8px",
        }}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: "16px" }}>Platform Runtime (Managed)</h2>
          <span style={{ fontSize: "12px", color: "var(--muted)" }}>
            Fixed infrastructure providers managed by Anlyzr
          </span>
        </div>
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "5px",
            padding: "3px 10px",
            borderRadius: "999px",
            fontSize: "11px",
            fontWeight: 650,
            background: "rgba(16, 185, 129, 0.12)",
            color: "#059669",
            border: "1px solid rgba(16, 185, 129, 0.3)",
          }}
        >
          <ShieldCheck size={12} /> Dossier Export Isolated
        </span>
      </header>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: compact ? "1fr" : "repeat(auto-fit, minmax(240px, 1fr))",
          gap: "12px",
        }}
      >
        <div
          style={{
            padding: "14px",
            borderRadius: "10px",
            border: "1px solid var(--line)",
            background: "var(--surface-solid)",
            display: "grid",
            gap: "6px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13px", fontWeight: 700 }}>
            <Cpu size={15} color="var(--accent)" />
            <span>AI Inference — AWS Bedrock</span>
          </div>
          <p style={{ margin: 0, fontSize: "12.5px", color: "var(--muted)" }}>
            Managed server-side via <strong>AWS Bedrock</strong> ({config.aiModelId} · {config.awsRegion}).
          </p>
        </div>

        <div
          style={{
            padding: "14px",
            borderRadius: "10px",
            border: "1px solid var(--line)",
            background: "var(--surface-solid)",
            display: "grid",
            gap: "6px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13px", fontWeight: 700 }}>
            <Mail size={15} color="var(--accent)" />
            <span>Outbound Email — Amazon SES</span>
          </div>
          <p style={{ margin: 0, fontSize: "12.5px", color: "var(--muted)" }}>
            Cost-efficient transactional &amp; outreach dispatch via <strong>Amazon SES</strong> ($0.10/1,000 emails over STARTTLS SMTP).
          </p>
        </div>
      </div>
    </section>
  );
}

interface SettingsIntegrationsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenFullSettings?: () => void;
  onNotice?: (message: string) => void;
}

export function SettingsIntegrationsDrawer({
  isOpen,
  onClose,
  onOpenFullSettings,
  onNotice,
}: SettingsIntegrationsDrawerProps) {
  return (
    <Drawer
      isOpen={isOpen}
      title="MCP & Platform Runtime"
      subtitle="Connect third-party AI agents and review managed platform services"
      onClose={onClose}
    >
      <div style={{ display: "grid", gap: "16px" }}>
        <McpConfiguratorSection onNotice={onNotice} />
        <IntegrationsConfigPanel compact />

        {onOpenFullSettings && (
          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <Button
              type="button"
              variant="secondary"
              icon={<ExternalLink size={13} />}
              onClick={onOpenFullSettings}
            >
              Open Full Workspace Settings
            </Button>
          </div>
        )}
      </div>
    </Drawer>
  );
}

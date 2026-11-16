import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppShell } from "../../app/layout/AppShell";
import { mockProjects } from "../../mocks/mockProjects";
import { ValidationDossierView } from "../dossier/ValidationDossierView";
import {
  INTEGRATIONS_STORAGE_KEY,
  loadIntegrationsConfig,
  sanitizeProjectForDossier,
  saveIntegrationsConfig,
  type WorkspaceIntegrationsConfig,
} from "./integrationsStore";

describe("MCP & Managed Platform Runtime Drawer and Secret Isolation", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("opens from the sidebar MCP row, displays fixed AWS Bedrock and Amazon SES cards, and exposes no provider selectors or secret inputs", async () => {
    const user = userEvent.setup();
    render(
      <AppShell
        route={{ name: "home" }}
        projects={mockProjects}
        subscription={null}
        onNavigate={vi.fn()}
        onCommandOpen={vi.fn()}
        onNewProject={vi.fn()}
      >
        <div>Workspace Content</div>
      </AppShell>
    );

    await user.click(screen.getByRole("button", { name: "MCP connections" }));

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText(/AI Inference — AWS Bedrock/i)).toBeInTheDocument();
    expect(screen.getByText(/Outbound Email — Amazon SES/i)).toBeInTheDocument();

    expect(screen.queryByLabelText(/AI Model Provider/i)).toBeNull();
    expect(screen.queryByLabelText(/AWS Access Key ID/i)).toBeNull();
    expect(screen.queryByLabelText(/AWS Secret Access Key/i)).toBeNull();
    expect(screen.queryByLabelText(/Outbound Email Provider/i)).toBeNull();
    expect(screen.queryByLabelText(/Outbound Email API Key/i)).toBeNull();
    expect(screen.queryByLabelText(/Lead Enrichment Provider/i)).toBeNull();
    expect(screen.queryByLabelText(/Enrichment Provider API Key/i)).toBeNull();
    expect(screen.queryByLabelText(/Stripe Webhook Signing Secret/i)).toBeNull();
  });

  it("locks integrationsStore to aws_bedrock and aws_ses regardless of persisted or saved overrides", () => {
    localStorage.setItem(
      INTEGRATIONS_STORAGE_KEY,
      JSON.stringify({ aiProvider: "openai", emailProvider: "sendgrid", awsRegion: "eu-central-1" })
    );
    const loaded = loadIntegrationsConfig();
    expect(loaded.aiProvider).toBe("aws_bedrock");
    expect(loaded.emailProvider).toBe("aws_ses");

    const saved = saveIntegrationsConfig({
      aiProvider: "anthropic",
      emailProvider: "resend",
    } as unknown as Partial<WorkspaceIntegrationsConfig>);
    expect(saved.aiProvider).toBe("aws_bedrock");
    expect(saved.emailProvider).toBe("aws_ses");
  });

  it("strips API keys and webhook secrets from public dossier exports", () => {
    const projectWithAccidentalLeak = {
      ...mockProjects[1],
      originalIdea: "Invoice automation using re_super_secret_email_key_42 and whsec_stripe_secret_value_88",
      evidence: [
        {
          ...mockProjects[1].evidence[0],
          summary: "Captured note containing AKIAIOSFODNN7EXAMPLE",
        },
      ],
    };

    const sanitized = sanitizeProjectForDossier(projectWithAccidentalLeak);
    expect(sanitized.originalIdea).not.toContain("re_super_secret_email_key_42");
    expect(sanitized.originalIdea).not.toContain("whsec_stripe_secret_value_88");
    expect(sanitized.originalIdea).toContain("[REDACTED]");
    expect(sanitized.evidence[0].summary).not.toContain("AKIAIOSFODNN7EXAMPLE");

    render(<ValidationDossierView project={projectWithAccidentalLeak} isShared />);
    expect(screen.queryByText(/re_super_secret_email_key_42/)).not.toBeInTheDocument();
    expect(screen.queryByText(/whsec_stripe_secret_value_88/)).not.toBeInTheDocument();
    expect(screen.queryByText(/AKIAIOSFODNN7EXAMPLE/)).not.toBeInTheDocument();
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { OutreachConfiguratorSection } from "./OutreachConfiguratorSection";

const mode = vi.hoisted(() => ({ usesMockServices: false }));
vi.mock("../../../services/serviceFactory", () => mode);
vi.mock("../../../services/http/httpClient", () => ({ httpFetch: vi.fn() }));
import { httpFetch } from "../../../services/http/httpClient";

describe("Outreach configuration", () => {
  beforeEach(() => { vi.mocked(httpFetch).mockReset(); mode.usesMockServices = false; });

  it("shows unavailable state without invented settings and retries authoritative status", async () => {
    vi.mocked(httpFetch).mockRejectedValueOnce(new Error("Service unavailable")).mockResolvedValueOnce({
      providerStatus: "SMTP_READY", provider: "smtp", rateLimitPerHour: 12,
      maxRetries: 2, trackingEnabled: false, trackingSupported: false, inboundWebhookEnabled: false,
    });
    render(<OutreachConfiguratorSection />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Service unavailable");
    expect(screen.queryByText("Console Only (Dev)")).not.toBeInTheDocument();
    expect(screen.queryByText("50 emails / hr")).not.toBeInTheDocument();
    expect(screen.queryByText("Disabled (Privacy-safe)")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Retry outreach status" }));
    expect(await screen.findByText("SMTP Ready")).toBeInTheDocument();
    expect(screen.getByText("12 emails / hr")).toBeInTheDocument();
    expect(screen.getByText("Not supported")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(httpFetch).toHaveBeenCalledTimes(2);
  });

  it("labels explicit demo settings without fetching a real provider", async () => {
    mode.usesMockServices = true;
    render(<OutreachConfiguratorSection />);
    expect(await screen.findByText("Console Only (Dev)")).toBeInTheDocument();
    expect(screen.getByText(/Demo configuration/)).toBeInTheDocument();
    expect(screen.getByText("Not supported")).toBeInTheDocument();
    expect(httpFetch).not.toHaveBeenCalled();
  });
});

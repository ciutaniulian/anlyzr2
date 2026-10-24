import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { TavilyConfiguratorSection } from "./TavilyConfiguratorSection";
import * as researchHook from "../../../hooks/useResearchStatus";

vi.mock("../../../hooks/useResearchStatus");

describe("TavilyConfiguratorSection Adversarial States & Token Compliance", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it("renders active / configured state with status-promising badge", () => {
    const refreshMock = vi.fn();
    vi.mocked(researchHook.useResearchStatus).mockReturnValue({
      status: {
        state: "configured",
        externalAvailable: true,
        syntheticAvailable: true,
      },
      error: null,
      refresh: refreshMock,
    });

    render(<TavilyConfiguratorSection />);

    const badge = screen.getByText(/Server managed · Configured/i);
    expect(badge).toBeInTheDocument();
    expect(badge).toHaveClass("status-promising");
    expect(badge).not.toHaveClass("status-unknown");
    expect(badge).not.toHaveClass("status-weak");

    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("renders unconfigured / external unavailable state with status-unknown badge", () => {
    const refreshMock = vi.fn();
    vi.mocked(researchHook.useResearchStatus).mockReturnValue({
      status: {
        state: "unavailable",
        externalAvailable: false,
        syntheticAvailable: true,
      },
      error: null,
      refresh: refreshMock,
    });

    render(<TavilyConfiguratorSection />);

    const badge = screen.getByText(/Server managed · External unavailable/i);
    expect(badge).toBeInTheDocument();
    expect(badge).toHaveClass("status-unknown");
    expect(badge).not.toHaveClass("status-promising");

    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("renders checking / initial loading state when status is null", () => {
    const refreshMock = vi.fn();
    vi.mocked(researchHook.useResearchStatus).mockReturnValue({
      status: null,
      error: null,
      refresh: refreshMock,
    });

    render(<TavilyConfiguratorSection />);

    const badge = screen.getByText(/Server managed · Checking/i);
    expect(badge).toBeInTheDocument();
    expect(badge).toHaveClass("status-unknown");
  });

  it("renders error / unverified state with alert and status-weak badge", () => {
    const refreshMock = vi.fn();
    vi.mocked(researchHook.useResearchStatus).mockReturnValue({
      status: null,
      error: "Tavily upstream gateway unreachable (HTTP 502)",
      refresh: refreshMock,
    });

    render(<TavilyConfiguratorSection />);

    const badge = screen.getByText(/Server managed · Not verified/i);
    expect(badge).toBeInTheDocument();
    expect(badge).toHaveClass("status-weak");

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Tavily upstream gateway unreachable (HTTP 502)");
  });

  it("cleans up legacy secrets from localStorage upon mounting", () => {
    localStorage.setItem("anlyzr_tavily_api_key", "tvly-secret-123");
    localStorage.setItem("anlyzr_research_provider", "tavily");

    vi.mocked(researchHook.useResearchStatus).mockReturnValue({
      status: { state: "configured", externalAvailable: true, syntheticAvailable: true },
      error: null,
      refresh: vi.fn(),
    });

    render(<TavilyConfiguratorSection />);

    expect(localStorage.getItem("anlyzr_tavily_api_key")).toBeNull();
    expect(localStorage.getItem("anlyzr_research_provider")).toBeNull();
  });

  it("triggers refresh callback on button click and uses btn-secondary styling", () => {
    const refreshMock = vi.fn();
    vi.mocked(researchHook.useResearchStatus).mockReturnValue({
      status: { state: "configured", externalAvailable: true, syntheticAvailable: true },
      error: null,
      refresh: refreshMock,
    });

    render(<TavilyConfiguratorSection />);

    const refreshButton = screen.getByRole("button", { name: /Refresh research configuration/i });
    expect(refreshButton).toHaveClass("btn-secondary");

    fireEvent.click(refreshButton);
    expect(refreshMock).toHaveBeenCalledTimes(1);
  });
});

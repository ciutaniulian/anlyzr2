import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { CustomDomainCard, normalizeDomainInput } from "./components/CustomDomainCard";
import type { ICustomDomainService } from "../../services/contracts";
import type { CustomDomain } from "../../types/customDomain";

describe("CustomDomainCard", () => {
  const mockDomain: CustomDomain = {
    id: "dom-123",
    projectId: "proj-abc",
    landingPageId: "lp-xyz",
    domain: "validate.mybrand.com",
    verificationStatus: "pending",
    verificationToken: "token_test_123456",
    cnameTarget: "domains.anlyzr.dev",
    createdAt: "2026-09-01T12:00:00Z",
  };

  const createMockService = (overrides: Partial<ICustomDomainService> = {}): ICustomDomainService => ({
    addDomain: vi.fn().mockResolvedValue(mockDomain),
    listDomains: vi.fn().mockResolvedValue([mockDomain]),
    verifyDomain: vi.fn().mockResolvedValue({
      id: "dom-123",
      domain: "validate.mybrand.com",
      verificationStatus: "verified",
      verifiedAt: "2026-09-01T12:30:00Z",
    }),
    simulateVerifyDomain: vi.fn().mockResolvedValue({
      id: "dom-123",
      domain: "validate.mybrand.com",
      verificationStatus: "simulated",
      verifiedAt: "2026-09-01T12:30:00Z",
      simulated: true,
      message: "Domain simulated and verified in development mode.",
    }),
    deleteDomain: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  });

  it("normalizes domain input strings accurately", () => {
    expect(normalizeDomainInput("https://Validate.MyBrand.com:8080/")).toBe("validate.mybrand.com");
    expect(normalizeDomainInput("http://TRY.Acme.co/path")).toBe("try.acme.co");
    expect(normalizeDomainInput("  App.Company.io:3000  ")).toBe("app.company.io");
    expect(normalizeDomainInput("")).toBe("");
  });

  it("renders empty state with input and connect button when no domain is connected", () => {
    render(<CustomDomainCard projectId="proj-abc" service={createMockService()} />);

    expect(screen.getByText("Custom CNAME Domain")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("e.g. validate.mybrand.com")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Connect Domain/i })).toBeInTheDocument();
  });

  it("submits valid domain and switches to connected DNS setup view", async () => {
    const mockService = createMockService();
    const onDomainUpdated = vi.fn();
    const onNotice = vi.fn();

    render(
      <CustomDomainCard
        projectId="proj-abc"
        landingPageId="lp-xyz"
        service={mockService}
        onDomainUpdated={onDomainUpdated}
        onNotice={onNotice}
      />
    );

    const input = screen.getByPlaceholderText("e.g. validate.mybrand.com");
    await userEvent.type(input, "https://Validate.MyBrand.com:8080/");
    await userEvent.click(screen.getByRole("button", { name: /Connect Domain/i }));

    await waitFor(() => {
      expect(mockService.addDomain).toHaveBeenCalledWith("proj-abc", {
        domain: "validate.mybrand.com",
        landingPageId: "lp-xyz",
      });
      expect(screen.getByTestId("connected-domain-name")).toHaveTextContent("validate.mybrand.com");
      expect(screen.getByText("Pending DNS")).toBeInTheDocument();
      expect(onDomainUpdated).toHaveBeenCalledWith(mockDomain);
    });
  });

  it("displays DNS setup instructions including CNAME target and TXT challenge token", () => {
    render(<CustomDomainCard projectId="proj-abc" customDomain={mockDomain} service={createMockService()} />);

    expect(screen.getByTestId("connected-domain-name")).toHaveTextContent("validate.mybrand.com");
    expect(screen.getByText("DNS Setup Instructions")).toBeInTheDocument();
    expect(screen.getByText("domains.anlyzr.dev")).toBeInTheDocument();
    expect(screen.getByText("token_test_123456")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Verify DNS/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Simulate Verify \(Dev Mode\)/i })).toBeInTheDocument();
  });

  it("hides simulated verification in production while retaining real DNS verification", () => {
    const mockService = createMockService();
    render(<CustomDomainCard projectId="proj-abc" customDomain={mockDomain} service={mockService} allowSimulation={false} />);

    expect(screen.getByRole("button", { name: /Verify DNS/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Simulate Verify/i })).not.toBeInTheDocument();
    expect(mockService.simulateVerifyDomain).not.toHaveBeenCalled();
  });

  it("triggers DNS verification and shows error when verification fails", async () => {
    const mockService = createMockService({
      verifyDomain: vi.fn().mockResolvedValue({
        id: "dom-123",
        domain: "validate.mybrand.com",
        verificationStatus: "failed",
        errorMessage: "CNAME points to other.com instead of domains.anlyzr.dev",
      }),
    });

    render(<CustomDomainCard projectId="proj-abc" customDomain={mockDomain} service={mockService} />);

    await userEvent.click(screen.getByRole("button", { name: /Verify DNS/i }));

    await waitFor(() => {
      expect(mockService.verifyDomain).toHaveBeenCalledWith("proj-abc", "dom-123");
      expect(screen.getByText("Verification Failed")).toBeInTheDocument();
      expect(screen.getByTestId("domain-error-message")).toHaveTextContent("CNAME points to other.com instead of domains.anlyzr.dev");
    });
  });

  it("keeps DNS-confirmed domains pending until HTTPS activation", async () => {
    const mockService = createMockService({
      verifyDomain: vi.fn().mockResolvedValue({
        id: "dom-123",
        domain: "validate.mybrand.com",
        verificationStatus: "pending_activation",
        errorMessage: "DNS ownership confirmed. HTTPS certificate and routing activation are still pending.",
        message: "DNS ownership confirmed. HTTPS certificate and routing activation are still pending.",
      }),
    });

    render(<CustomDomainCard projectId="proj-abc" customDomain={mockDomain} service={mockService} />);
    await userEvent.click(screen.getByRole("button", { name: /Verify DNS/i }));

    await waitFor(() => {
      expect(screen.getByTestId("domain-status-badge")).toHaveTextContent("Pending HTTPS");
      expect(screen.getByTestId("domain-activation-message")).toHaveTextContent("HTTPS certificate and routing activation are still pending");
      expect(screen.queryByRole("link", { name: /Visit/i })).not.toBeInTheDocument();
    });
  });

  it("shows operator HTTPS provisioning without a live link", () => {
    render(<CustomDomainCard projectId="proj-abc" customDomain={{ ...mockDomain, verificationStatus: "provisioning" }} service={createMockService()} />);
    expect(screen.getByTestId("domain-status-badge")).toHaveTextContent("Activating HTTPS");
    expect(screen.getByTestId("domain-activation-message")).toHaveTextContent("cannot be disconnected until activation finishes");
    expect(screen.queryByRole("link", { name: /Visit/i })).not.toBeInTheDocument();
  });

  it("keeps simulated verification distinct from DNS verified status", async () => {
    const mockService = createMockService();
    const onDomainUpdated = vi.fn();

    render(
      <CustomDomainCard
        projectId="proj-abc"
        customDomain={mockDomain}
        service={mockService}
        onDomainUpdated={onDomainUpdated}
      />
    );

    await userEvent.click(screen.getByRole("button", { name: /Simulate Verify \(Dev Mode\)/i }));

    await waitFor(() => {
      expect(mockService.simulateVerifyDomain).toHaveBeenCalledWith("proj-abc", "dom-123");
      expect(screen.getByText("Dev Simulated")).toBeInTheDocument();
      expect(onDomainUpdated).toHaveBeenCalledWith(expect.objectContaining({ verificationStatus: "simulated", simulated: true }));
      expect(screen.queryByText("Verified Live")).not.toBeInTheDocument();
      expect(screen.queryByRole("link", { name: /Visit/i })).not.toBeInTheDocument();
    });
  });

  it("disconnects custom domain when delete button is clicked and confirmed", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const mockService = createMockService();
    const onDomainUpdated = vi.fn();

    render(
      <CustomDomainCard
        projectId="proj-abc"
        customDomain={mockDomain}
        service={mockService}
        onDomainUpdated={onDomainUpdated}
      />
    );

    await userEvent.click(screen.getByTestId("remove-domain-button"));

    await waitFor(() => {
      expect(mockService.deleteDomain).toHaveBeenCalledWith("proj-abc", "dom-123");
      expect(screen.getByPlaceholderText("e.g. validate.mybrand.com")).toBeInTheDocument();
      expect(onDomainUpdated).toHaveBeenCalledWith(null);
    });
  });
});

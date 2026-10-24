import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { PublicValidationPage } from "./PublicValidationPage";
import type { IPublicValidationService, PublicCtaSubmissionPayload, PublicValidationPageDto } from "../../services/contracts";

describe("PublicValidationPage (Custom Domain Mode)", () => {
  const mockDto: PublicValidationPageDto = {
    projectName: "Branded Validator",
    targetCustomer: "Enterprise Marketing Directors",
    category: "b2b_saas",
    page: {
      id: "page-domain-1",
      projectId: "proj-1",
      headline: "Accelerate Brand Validation with Custom Domains",
      subheadline: "Direct CNAME routing straight to high-converting landing pages.",
      audience: "Marketing Directors",
      hypothesis: "Founders want branded domains for landing pages.",
      valueProposition: "Launch and measure conversions on your own brand FQDN.",
      valuePropBullets: ["Automatic CNAME verification", "Genuine evidence ledger attribution"],
      cta: "Join waitlist",
      trustElements: ["SOC2 Type II", "100% Data Isolation"],
      pricingSignal: "Starts at $49/mo",
      state: "published",
      visitorCount: 15,
      signupCount: 3,
    },
  };

  const createMockService = (overrides: Partial<IPublicValidationService> = {}): IPublicValidationService => ({
    getPage: vi.fn().mockResolvedValue(null),
    recordPageView: vi.fn().mockResolvedValue(undefined),
    submitCta: vi.fn().mockResolvedValue(undefined),
    resolveCustomDomain: vi.fn().mockResolvedValue(mockDto),
    recordCustomDomainPageView: vi.fn().mockResolvedValue(undefined),
    submitCustomDomainCta: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  });

  it("resolves landing page by domain via resolveCustomDomain and triggers custom domain page view", async () => {
    const mockService = createMockService();
    const onNavigate = vi.fn();

    render(
      <PublicValidationPage
        domain="validate.mybrand.com"
        service={mockService}
        onNavigate={onNavigate}
      />
    );

    await waitFor(() => {
      expect(screen.getByText("Accelerate Brand Validation with Custom Domains")).toBeInTheDocument();
    });

    await waitFor(() => {
      expect(mockService.recordCustomDomainPageView).toHaveBeenCalledWith("validate.mybrand.com");
    });
    expect(mockService.resolveCustomDomain).toHaveBeenCalledWith("validate.mybrand.com");
    expect(mockService.getPage).not.toHaveBeenCalled();
    expect(mockService.recordPageView).not.toHaveBeenCalled();
  });

  it("submits CTA conversion attributed to the custom domain", async () => {
    const mockService = createMockService();

    render(
      <PublicValidationPage
        domain="validate.mybrand.com"
        service={mockService}
        onNavigate={vi.fn()}
      />
    );

    await waitFor(() => {
      expect(screen.getByText("Accelerate Brand Validation with Custom Domains")).toBeInTheDocument();
    });

    await userEvent.click(screen.getByRole("button", { name: /Join waitlist/i }));

    const emailInput = screen.getByPlaceholderText("jane@company.com");
    const nameInput = screen.getByPlaceholderText("Jane Doe");

    await userEvent.type(nameInput, "Sam Executive");
    await userEvent.type(emailInput, "sam@brand.com");
    await userEvent.click(screen.getByRole("button", { name: "Confirm" }));

    await waitFor(() => {
      expect(mockService.submitCustomDomainCta).toHaveBeenCalledWith("validate.mybrand.com", {
        email: "sam@brand.com",
        name: "Sam Executive",
        action: "Join waitlist",
      } satisfies PublicCtaSubmissionPayload);
      expect(screen.getByText("You're on the list!")).toBeInTheDocument();
    });
  });

  it("displays custom domain unlinked 404 message when domain is not recognized", async () => {
    const mockService = createMockService({
      resolveCustomDomain: vi.fn().mockResolvedValue(null),
    });

    render(
      <PublicValidationPage
        domain="unknown.brand.com"
        service={mockService}
        onNavigate={vi.fn()}
      />
    );

    await waitFor(() => {
      expect(screen.getByText("Validation page not found")).toBeInTheDocument();
      expect(screen.getByText(/The domain/i)).toBeInTheDocument();
      expect(screen.getByText("unknown.brand.com")).toBeInTheDocument();
    });
  });
});

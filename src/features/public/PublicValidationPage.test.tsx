import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { IPublicValidationService, PublicCtaSubmissionPayload, PublicValidationPageDto } from "../../services/contracts";
import { PublicValidationPage } from "./PublicValidationPage";

describe("PublicValidationPage Backend Boundary", () => {
  const mockDto: PublicValidationPageDto = {
    projectName: "Invoicer AI",
    targetCustomer: "Construction AP Directors",
    category: "b2b_saas",
    page: {
      id: "lp-test-1",
      projectId: "proj-1",
      slug: "invoicer-ai-test",
      hypothesis: "Automate invoice matching",
      audience: "Construction AP Directors",
      headline: "Automate Invoices in Real-Time",
      subheadline: "Stop losing subcontractor margin to manual reconciliation.",
      valueProposition: "Automated lien waivers and OCR verification in minutes.",
      valuePropBullets: ["Zero data entry", "Automated lien waiver tracking"],
      cta: "Join waitlist",
      trustElements: ["SOC2 Type II compliant", "30-day money-back guarantee"],
      pricingSignal: "Starts at $299/mo",
      state: "published_mock",
      visitorCount: 10,
      signupCount: 2,
    },
  };

  const createMockService = (overrides: Partial<IPublicValidationService> = {}): IPublicValidationService => ({
    getPage: vi.fn().mockResolvedValue(mockDto),
    recordPageView: vi.fn().mockResolvedValue(undefined),
    submitCta: vi.fn().mockResolvedValue(undefined),
    resolveCustomDomain: vi.fn().mockResolvedValue(mockDto),
    recordCustomDomainPageView: vi.fn().mockResolvedValue(undefined),
    submitCustomDomainCta: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  });

  it("resolves public page exclusively by slug via IPublicValidationService without requiring BusinessProject[]", async () => {
    const mockService = createMockService();

    const onNavigate = vi.fn();
    render(<PublicValidationPage slug="invoicer-ai-test" service={mockService} onNavigate={onNavigate} />);

    await waitFor(() => {
      expect(screen.getByText("Automate Invoices in Real-Time")).toBeInTheDocument();
    });

    expect(mockService.getPage).toHaveBeenCalledWith("invoicer-ai-test");
    expect(screen.getByText("Stop losing subcontractor margin to manual reconciliation.")).toBeInTheDocument();
    expect(screen.getByText("Automated lien waivers and OCR verification in minutes.")).toBeInTheDocument();
    expect(screen.getByText("Starts at $299/mo")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Join waitlist/i })).toBeInTheDocument();
  });

  it("triggers recordPageView with slug when public page is loaded", async () => {
    const mockService = createMockService();

    render(<PublicValidationPage slug="invoicer-ai-test" service={mockService} onNavigate={vi.fn()} />);

    await waitFor(() => {
      expect(mockService.recordPageView).toHaveBeenCalledWith("invoicer-ai-test");
    });
  });

  it("submits CTA conversion using slug and payload without private project IDs", async () => {
    const mockService = createMockService();

    render(<PublicValidationPage slug="invoicer-ai-test" service={mockService} onNavigate={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByText("Automate Invoices in Real-Time")).toBeInTheDocument();
    });

    await userEvent.click(screen.getByRole("button", { name: /Join waitlist/i }));

    const emailInput = screen.getByPlaceholderText("jane@company.com");
    const nameInput = screen.getByPlaceholderText("Jane Doe");

    await userEvent.type(nameInput, "Taylor Smith");
    await userEvent.type(emailInput, "taylor@construction.com");
    await userEvent.click(screen.getByRole("button", { name: "Confirm" }));

    await waitFor(() => {
      expect(mockService.submitCta).toHaveBeenCalledWith("invoicer-ai-test", {
        email: "taylor@construction.com",
        name: "Taylor Smith",
        action: "Join waitlist",
      } satisfies PublicCtaSubmissionPayload);
      expect(screen.getByText("You're on the list!")).toBeInTheDocument();
      expect(within(screen.getByRole("status")).getByText(/Invoicer AI/i)).toBeInTheDocument();
    });
  });

  it("renders 404 state when slug is not found", async () => {
    const mockService = createMockService({
      getPage: vi.fn().mockResolvedValue(null),
    });

    render(<PublicValidationPage slug="non-existent-slug" service={mockService} onNavigate={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByText("Validation page not found")).toBeInTheDocument();
      expect(screen.getByText(/The validation URL/i)).toBeInTheDocument();
    });
  });

  it("renders the Anlyzr provenance badge and opens its explanation", async () => {
    const mockService = createMockService();

    render(<PublicValidationPage slug="invoicer-ai-test" service={mockService} onNavigate={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByText("Validation page by Anlyzr")).toBeInTheDocument();
    });

    // Click the signature pill
    await userEvent.click(screen.getByText("Validation page by Anlyzr"));

    await waitFor(() => {
      expect(screen.getByText("Anlyzr Validation Provenance")).toBeInTheDocument();
      expect(within(screen.getByRole("dialog", { name: "Anlyzr Concept Provenance details" })).getByText(/Evidence Over Instinct/i)).toBeInTheDocument();
    });
  });

  it("does not count an owner preview as a public visit and shows the recorded signup count", async () => {
    const mockService = createMockService();

    render(<PublicValidationPage slug="invoicer-ai-test" service={mockService} isPreview onNavigate={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByText("Automate Invoices in Real-Time")).toBeInTheDocument();
    });

    expect(mockService.recordPageView).not.toHaveBeenCalled();
    expect(screen.getByText("2 recorded signups")).toBeInTheDocument();
    expect(screen.queryByText("14 recorded signups")).not.toBeInTheDocument();
  });

  it("renders How It Helps section with 3 benefit pillars and bullets", async () => {
    const mockService = createMockService();

    render(<PublicValidationPage slug="invoicer-ai-test" service={mockService} onNavigate={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByText(/How it helps you as Construction AP Directors/i)).toBeInTheDocument();
      expect(screen.getByText("Eliminate the Friction")).toBeInTheDocument();
      expect(screen.getByText("Automate & Streamline")).toBeInTheDocument();
      expect(screen.getByText("Accelerate Measurable ROI")).toBeInTheDocument();
      expect(screen.getByText("Zero data entry")).toBeInTheDocument();
    });
  });

  it("submits waitlist directly via the inline waitlist card on the page", async () => {
    const mockService = createMockService();

    render(<PublicValidationPage slug="invoicer-ai-test" service={mockService} onNavigate={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByText("Join the Early Access Waitlist")).toBeInTheDocument();
    });

    const inlineEmailInput = screen.getByLabelText("Your work email address");
    await userEvent.type(inlineEmailInput, "alex@contractor.com");

    const reserveBtn = screen.getByRole("button", { name: /Reserve My Spot/i });
    await userEvent.click(reserveBtn);

    await waitFor(() => {
      expect(mockService.submitCta).toHaveBeenCalledWith("invoicer-ai-test", {
        email: "alex@contractor.com",
        name: undefined,
        action: "Join waitlist",
      } satisfies PublicCtaSubmissionPayload);
      expect(screen.getByText(/You're on the waitlist!/i)).toBeInTheDocument();
      expect(screen.getByText(/Anlyzr Early Priority/i)).toBeInTheDocument();
    });
  });
});

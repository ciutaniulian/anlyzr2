import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { IPublicValidationService, PublicCtaSubmissionPayload, PublicValidationPageDto } from "../../services/contracts";
import { PublicValidationPage } from "./PublicValidationPage";

describe("PublicValidationPage Backend Boundary", () => {
  const mockDto: PublicValidationPageDto = {
    projectName: "Invoicer AI",
    targetCustomer: "Construction AP Directors",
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

  it("resolves public page exclusively by slug via IPublicValidationService without requiring BusinessProject[]", async () => {
    const mockService: IPublicValidationService = {
      getPage: vi.fn().mockResolvedValue(mockDto),
      recordPageView: vi.fn().mockResolvedValue(undefined),
      submitCta: vi.fn().mockResolvedValue(undefined),
    };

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
    const mockService: IPublicValidationService = {
      getPage: vi.fn().mockResolvedValue(mockDto),
      recordPageView: vi.fn().mockResolvedValue(undefined),
      submitCta: vi.fn().mockResolvedValue(undefined),
    };

    render(<PublicValidationPage slug="invoicer-ai-test" service={mockService} onNavigate={vi.fn()} />);

    await waitFor(() => {
      expect(mockService.recordPageView).toHaveBeenCalledWith("invoicer-ai-test");
    });
  });

  it("submits CTA conversion using slug and payload without private project IDs", async () => {
    const mockService: IPublicValidationService = {
      getPage: vi.fn().mockResolvedValue(mockDto),
      recordPageView: vi.fn().mockResolvedValue(undefined),
      submitCta: vi.fn().mockResolvedValue(undefined),
    };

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
      expect(screen.getByText(/Invoicer AI/i)).toBeInTheDocument();
    });
  });

  it("renders 404 state when slug is not found", async () => {
    const mockService: IPublicValidationService = {
      getPage: vi.fn().mockResolvedValue(null),
      recordPageView: vi.fn().mockResolvedValue(undefined),
      submitCta: vi.fn().mockResolvedValue(undefined),
    };

    render(<PublicValidationPage slug="non-existent-slug" service={mockService} onNavigate={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByText("Validation page not found")).toBeInTheDocument();
      expect(screen.getByText(/The validation URL/i)).toBeInTheDocument();
    });
  });
});

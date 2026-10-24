import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { isCustomDomainHost, parseRoute } from "../../app/routes";
import {
  resetMockState,
  getProject,
  addCustomDomain,
  simulateVerifyCustomDomain,
} from "../../services/mock/projectService";
import { mockPublicValidationService } from "../../services/mock/publicValidationService";
import { PublicValidationPage } from "./PublicValidationPage";
import type { IPublicValidationService, PublicValidationPageDto } from "../../services/contracts";

describe("Adversarial Custom Domain Host Resolution & Telemetry", () => {
  beforeEach(() => {
    resetMockState();
  });

  describe("1. Hostname Edge Cases & Normalization in routes.ts", () => {
    it("handles trailing dots, non-standard ports, IPv6, and similar-looking domains", () => {
      // Standard custom domains
      expect(isCustomDomainHost("validate.mybrand.com")).toBe(true);
      expect(isCustomDomainHost("brand.ai:8080")).toBe(true);
      expect(isCustomDomainHost("startup.io:443")).toBe(true);

      // System / Infrastructure domains must be excluded
      expect(isCustomDomainHost("localhost")).toBe(false);
      expect(isCustomDomainHost("localhost:3000")).toBe(false);
      expect(isCustomDomainHost("127.0.0.1")).toBe(false);
      expect(isCustomDomainHost("127.0.0.1:8080")).toBe(false);
      expect(isCustomDomainHost("0.0.0.0")).toBe(false);
      expect(isCustomDomainHost("::1")).toBe(false);
      expect(isCustomDomainHost("[::1]")).toBe(false);
      expect(isCustomDomainHost("[::1]:8080")).toBe(false);

      // Anlyzr infrastructure subdomains
      expect(isCustomDomainHost("anlyzr.dev")).toBe(false);
      expect(isCustomDomainHost("api.anlyzr.dev")).toBe(false);
      expect(isCustomDomainHost("domains.anlyzr.dev")).toBe(false);
      expect(isCustomDomainHost("preview.anlyzr.dev")).toBe(false);

      // Platform host exclusions
      expect(isCustomDomainHost("my-app.vercel.app")).toBe(false);
      expect(isCustomDomainHost("my-site.netlify.app")).toBe(false);

      // Lookalike / hyphens that are NOT subdomains of anlyzr.dev must be treated as custom domains
      expect(isCustomDomainHost("my-anlyzr.dev")).toBe(true);
      expect(isCustomDomainHost("anlyzr-clone.com")).toBe(true);
    });

    it("evaluates parseRoute with ?host=, ?domain=, port stripping, and path handling", () => {
      // ?host query bypass
      const routeHost = parseRoute("/any/path", "localhost", "?host=validate.customer.io");
      expect(routeHost).toEqual({
        name: "public_custom_domain",
        domain: "validate.customer.io",
      });

      // ?domain query bypass
      const routeDomain = parseRoute("/random", "localhost", "?domain=launch.myproduct.com");
      expect(routeDomain).toEqual({
        name: "public_custom_domain",
        domain: "launch.myproduct.com",
      });

      // Host header with port in window.location.hostname equivalent
      const routeFromPortHost = parseRoute("/", "validate.mybrand.com:8443");
      expect(routeFromPortHost).toEqual({
        name: "public_custom_domain",
        domain: "validate.mybrand.com:8443",
      });
    });
  });

  describe("2. Mock Service Telemetry Invariants & Multiple Conversions", () => {
    it("preserves individual telemetry events and evidence across multiple conversions on the same domain", async () => {
      const projectId = "proj-b2b";
      const domainName = "multi-lead.growthcorp.com";

      // Register and simulate-verify domain
      const dom = await addCustomDomain(projectId, { domain: domainName });
      await simulateVerifyCustomDomain(projectId, dom.id);

      const beforeProj = await getProject(projectId);
      const initialViews = beforeProj?.landingPages[0]?.visitorCount || 0;
      const initialClicks = beforeProj?.landingPages[0]?.ctaClickCount || 0;
      const initialSignups = beforeProj?.landingPages[0]?.signupCount || 0;

      // 1. Multiple Page Views
      await mockPublicValidationService.recordCustomDomainPageView(domainName);
      await mockPublicValidationService.recordCustomDomainPageView(domainName);
      await mockPublicValidationService.recordCustomDomainPageView(domainName);

      const afterViews = await mockPublicValidationService.resolveCustomDomain(domainName);
      expect(afterViews).not.toBeNull();
      expect(afterViews?.page.visitorCount).toBe(initialViews + 3);

      // 2. Multiple Conversions from different leads
      await mockPublicValidationService.submitCustomDomainCta(domainName, {
        email: "lead1@enterprise.org",
        name: "Lead One",
        action: "Request pilot",
      });

      await mockPublicValidationService.submitCustomDomainCta(domainName, {
        email: "lead2@enterprise.org",
        name: "Lead Two",
        action: "Request pilot",
      });

      // 3. Anonymous CTA click (no email)
      await mockPublicValidationService.submitCustomDomainCta(domainName, {
        action: "Request pilot",
      });

      const updatedProject = await getProject(projectId);
      expect(updatedProject).not.toBeNull();
      const updatedPage = updatedProject!.landingPages[0];

      // Total CTA clicks: 2 leads + 1 anonymous = 3 clicks
      expect(updatedPage.ctaClickCount).toBe(initialClicks + 3);
      // Total Signups: only the 2 with email
      expect(updatedPage.signupCount).toBe(initialSignups + 2);

      // Evidence Ledger: must have 2 evidence entries for the 2 valid leads
      const domainEvidence = updatedProject!.evidence.filter(
        (e) => e.dimension === "demand" && e.summary.includes(domainName)
      );
      expect(domainEvidence).toHaveLength(2);
      expect(domainEvidence.some((e) => e.summary.includes("lead1@enterprise.org"))).toBe(true);
      expect(domainEvidence.some((e) => e.summary.includes("lead2@enterprise.org"))).toBe(true);

      // Sources: genuine URL https://<domain>
      const sources = updatedProject!.sources.filter((s) => s.url === `https://${domainName}`);
      expect(sources).toHaveLength(1);
      expect(sources[0].type).toBe("analytics_event");
      expect(sources[0].publisher).toContain(domainName);
    });
  });

  describe("3. Component Error Handling & Resilience", () => {
    it("handles CTA submission failure and allows user retry", async () => {
      const mockDto: PublicValidationPageDto = {
        projectName: "Resilient SaaS",
        targetCustomer: "DevOps Teams",
        category: "developer_tool",
        page: {
          id: "page-err-1",
          projectId: "proj-1",
          headline: "Resilient Custom Domain",
          subheadline: "Tested under simulated failures.",
          audience: "DevOps",
          hypothesis: "Teams need zero-downtime routing.",
          valueProposition: "Never drop a lead.",
          valuePropBullets: ["Fast recovery"],
          cta: "Request pilot",
          trustElements: ["High Availability"],
          pricingSignal: "Free Tier Available",
          state: "published",
          visitorCount: 10,
          signupCount: 2,
        },
      };

      let failNext = true;
      const failingService: IPublicValidationService = {
        getPage: vi.fn().mockResolvedValue(null),
        recordPageView: vi.fn().mockResolvedValue(undefined),
        submitCta: vi.fn().mockResolvedValue(undefined),
        resolveCustomDomain: vi.fn().mockResolvedValue(mockDto),
        recordCustomDomainPageView: vi.fn().mockResolvedValue(undefined),
        submitCustomDomainCta: vi.fn().mockImplementation(() => {
          if (failNext) {
            failNext = false;
            return Promise.reject(new Error("Network disconnect"));
          }
          return Promise.resolve();
        }),
      };

      render(
        <PublicValidationPage
          domain="resilient.brand.com"
          service={failingService}
          onNavigate={vi.fn()}
        />
      );

      await waitFor(() => {
        expect(screen.getByText("Resilient Custom Domain")).toBeInTheDocument();
      });

      const emailInput = screen.getByPlaceholderText("you@company.com");
      await userEvent.type(emailInput, "devops@resilient.org");
      fireEvent.submit(emailInput.closest("form")!);

      // Expect error notice displayed
      await waitFor(() => {
        expect(screen.getByRole("alert")).toBeInTheDocument();
        expect(screen.getByText(/We couldn’t send your request/i)).toBeInTheDocument();
      });

      // Retry submission (should now succeed)
      fireEvent.submit(emailInput.closest("form")!);

      await waitFor(() => {
        expect(screen.getByRole("status")).toBeInTheDocument();
        expect(screen.getByText(/Your request is in/i)).toBeInTheDocument();
      });
      expect(failingService.submitCustomDomainCta).toHaveBeenCalledTimes(2);
    }, 15000);
  });
});

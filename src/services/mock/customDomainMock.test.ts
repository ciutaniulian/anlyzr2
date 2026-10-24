import { beforeEach, describe, expect, it } from "vitest";
import {
  resetMockState,
  getProject,
} from "./projectService";
import { mockCustomDomainService } from "./customDomainService";
import { mockPublicValidationService } from "./publicValidationService";

describe("MockCustomDomainService & MockPublicValidationService", () => {
  beforeEach(() => {
    resetMockState();
  });

  it("handles the complete custom domain lifecycle in memory", async () => {
    const projectId = "proj-b2b";

    // 1. Add custom domain
    const created = await mockCustomDomainService.addDomain(projectId, {
      domain: "https://Validate.Acme.co:8080/",
    });
    expect(created.id).toBeDefined();
    expect(created.domain).toBe("validate.acme.co");
    expect(created.verificationStatus).toBe("pending");
    expect(created.cnameTarget).toBe("domains.anlyzr.dev");
    expect(created.verificationToken).toContain("token_");

    // 2. List domains
    const domains = await mockCustomDomainService.listDomains(projectId);
    expect(domains.some((d) => d.id === created.id)).toBe(true);

    // 3. Verify DNS (in mock mode reports pending / unverified instructions)
    const verifyRes = await mockCustomDomainService.verifyDomain(projectId, created.id);
    expect(verifyRes.verificationStatus).toBe("pending");
    expect(verifyRes.errorMessage).toBeDefined();

    // Before verification, public resolution returns null
    const unverifiedResolution = await mockPublicValidationService.resolveCustomDomain("validate.acme.co");
    expect(unverifiedResolution).toBeNull();

    // 4. Simulate Verify (Dev Mode)
    const simRes = await mockCustomDomainService.simulateVerifyDomain(projectId, created.id);
    expect(simRes.verificationStatus).toBe("simulated");
    expect(simRes.simulated).toBe(true);

    // 5. Public resolution after verification
    const resolved = await mockPublicValidationService.resolveCustomDomain("validate.acme.co");
    expect(resolved).not.toBeNull();
    expect(resolved?.projectName).toBe("AI invoice reconciliation for construction contractors");
    const initialViews = resolved?.page.visitorCount || 0;

    // 6. Record custom domain page view
    await mockPublicValidationService.recordCustomDomainPageView("validate.acme.co");
    const resolvedAfterView = await mockPublicValidationService.resolveCustomDomain("validate.acme.co");
    expect(resolvedAfterView?.page.visitorCount).toBe(initialViews + 1);

    // 7. Submit CTA conversion via custom domain
    await mockPublicValidationService.submitCustomDomainCta("validate.acme.co", {
      email: "lead@acmecorp.com",
      name: "Alex Leader",
      action: "Join waitlist",
    });

    // Verify counter incremented on project
    const updatedProject = await getProject(projectId);
    expect(updatedProject).not.toBeNull();
    const updatedPage = updatedProject!.landingPages[0];
    expect(updatedPage.ctaClickCount).toBeGreaterThan(0);
    expect(updatedPage.signupCount).toBeGreaterThan(0);

    // Verify genuine Evidence Ledger attribution
    const domainSource = updatedProject!.sources.find((s) => s.url === "https://validate.acme.co");
    expect(domainSource).toBeDefined();
    expect(domainSource?.type).toBe("analytics_event");
    expect(domainSource?.publisher).toContain("validate.acme.co");

    const domainEvidence = updatedProject!.evidence.find(
      (e) => e.dimension === "demand" && e.summary.includes("lead@acmecorp.com")
    );
    expect(domainEvidence).toBeDefined();
    expect(domainEvidence?.status).toBe("verified");

    // 8. Delete domain
    await mockCustomDomainService.deleteDomain(projectId, created.id);
    const domainsAfterDelete = await mockCustomDomainService.listDomains(projectId);
    expect(domainsAfterDelete.some((d) => d.id === created.id)).toBe(false);

    // Resolution returns null after deletion
    const resolvedAfterDelete = await mockPublicValidationService.resolveCustomDomain("validate.acme.co");
    expect(resolvedAfterDelete).toBeNull();
  });
});

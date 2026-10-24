import type { IPublicValidationService, PublicCtaSubmissionPayload, PublicValidationPageDto } from "../contracts";
import {
  getPublicPageBySlug,
  recordPublicCtaBySlug,
  recordPublicPageviewBySlug,
  getPublicPageByDomain,
  recordPublicPageviewByDomain,
  recordPublicCtaByDomain,
} from "./projectService";

export class MockPublicValidationService implements IPublicValidationService {
  async getPage(slug: string): Promise<PublicValidationPageDto | null> {
    return getPublicPageBySlug(slug);
  }

  async recordPageView(slug: string): Promise<void> {
    return recordPublicPageviewBySlug(slug);
  }

  async submitCta(slug: string, payload: PublicCtaSubmissionPayload): Promise<void> {
    return recordPublicCtaBySlug(slug, payload);
  }

  async resolveCustomDomain(domain: string): Promise<PublicValidationPageDto | null> {
    return getPublicPageByDomain(domain);
  }

  async recordCustomDomainPageView(domain: string): Promise<void> {
    return recordPublicPageviewByDomain(domain);
  }

  async submitCustomDomainCta(domain: string, payload: PublicCtaSubmissionPayload): Promise<void> {
    return recordPublicCtaByDomain(domain, payload);
  }
}

export const mockPublicValidationService: IPublicValidationService = new MockPublicValidationService();

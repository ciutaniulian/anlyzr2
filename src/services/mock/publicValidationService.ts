import type { IPublicValidationService, PublicCtaSubmissionPayload, PublicValidationPageDto } from "../contracts";
import { getPublicPageBySlug, recordPublicCtaBySlug, recordPublicPageviewBySlug } from "./projectService";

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
}

export const mockPublicValidationService: IPublicValidationService = new MockPublicValidationService();

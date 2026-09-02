import type { IPublicValidationService, PublicCtaSubmissionPayload, PublicValidationPageDto } from "../contracts";
import { httpFetch } from "./httpClient";

export class HttpPublicValidationService implements IPublicValidationService {
  async getPage(slug: string): Promise<PublicValidationPageDto | null> {
    try {
      return await httpFetch<PublicValidationPageDto>(`/api/public/v/${slug}`);
    } catch {
      return null;
    }
  }

  async recordPageView(slug: string): Promise<void> {
    try {
      await httpFetch<void>(`/api/public/v/${slug}/view`, { method: "POST" });
    } catch {
      // Ignore telemetry failure
    }
  }

  async submitCta(slug: string, payload: PublicCtaSubmissionPayload): Promise<void> {
    await httpFetch<void>(`/api/public/v/${slug}/conversion`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }
}

export const httpPublicValidationService: IPublicValidationService = new HttpPublicValidationService();

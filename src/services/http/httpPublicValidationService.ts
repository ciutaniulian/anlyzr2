import type { IPublicValidationService, PublicCtaSubmissionPayload, PublicValidationPageDto } from "../contracts";
import { HttpError, httpFetch } from "./httpClient";

export class HttpPublicValidationService implements IPublicValidationService {
  async getPage(slug: string): Promise<PublicValidationPageDto | null> {
    try {
      return await httpFetch<PublicValidationPageDto>(`/api/public/v/${slug}`);
    } catch (error) {
      if (error instanceof HttpError && error.status === 404) return null;
      throw error;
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

  async resolveCustomDomain(domain: string): Promise<PublicValidationPageDto | null> {
    try {
      return await httpFetch<PublicValidationPageDto>(`/api/public/custom-domain/resolve?domain=${encodeURIComponent(domain)}`);
    } catch (error) {
      if (error instanceof HttpError && error.status === 404) return null;
      throw error;
    }
  }

  async recordCustomDomainPageView(domain: string): Promise<void> {
    try {
      await httpFetch<void>(`/api/public/custom-domain/view?domain=${encodeURIComponent(domain)}`, { method: "POST" });
    } catch {
      // Ignore telemetry failure
    }
  }

  async submitCustomDomainCta(domain: string, payload: PublicCtaSubmissionPayload): Promise<void> {
    await httpFetch<void>(`/api/public/custom-domain/conversion`, {
      method: "POST",
      body: JSON.stringify({
        domain,
        email: payload.email,
        name: payload.name,
        action: payload.action,
        notes: payload.notes,
      }),
    });
  }
}

export const httpPublicValidationService: IPublicValidationService = new HttpPublicValidationService();

import type { IPublicValidationService } from "../contracts";
import {
  getPublicPageBySlug,
  recordPublicCtaBySlug,
  recordPublicPageviewBySlug,
  getPublicPageByDomain,
  recordPublicPageviewByDomain,
  recordPublicCtaByDomain,
} from "./projectService";

export const mockPublicValidationService: IPublicValidationService = {
  getPage: getPublicPageBySlug,
  recordPageView: recordPublicPageviewBySlug,
  submitCta: recordPublicCtaBySlug,
  resolveCustomDomain: getPublicPageByDomain,
  recordCustomDomainPageView: recordPublicPageviewByDomain,
  submitCustomDomainCta: recordPublicCtaByDomain,
};

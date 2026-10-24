export type CustomDomainStatus = "pending" | "pending_activation" | "provisioning" | "verified" | "failed" | "simulated";

export interface CustomDomain {
  id: string;
  projectId: string;
  landingPageId?: string;
  domain: string;
  verificationStatus: CustomDomainStatus;
  verificationToken: string;
  cnameTarget: string;
  createdAt: string;
  verifiedAt?: string;
  lastCheckedAt?: string;
  errorMessage?: string;
  simulated?: boolean;
}

export interface AddCustomDomainPayload {
  domain: string;
  landingPageId?: string;
}

export interface VerifyCustomDomainResponse {
  id: string;
  domain: string;
  verificationStatus: CustomDomainStatus;
  verifiedAt?: string;
  errorMessage?: string;
  simulated?: boolean;
  message?: string;
}

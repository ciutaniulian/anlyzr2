import type { ICustomDomainService } from "../contracts";
import type { CustomDomain, AddCustomDomainPayload, VerifyCustomDomainResponse } from "../../types/customDomain";
import { httpFetch } from "./httpClient";

export class HttpCustomDomainService implements ICustomDomainService {
  async addDomain(projectId: string, payload: AddCustomDomainPayload): Promise<CustomDomain> {
    return await httpFetch<CustomDomain>(`/api/projects/${projectId}/domains`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  async listDomains(projectId: string): Promise<CustomDomain[]> {
    return await httpFetch<CustomDomain[]>(`/api/projects/${projectId}/domains`);
  }

  async verifyDomain(projectId: string, domainId: string): Promise<VerifyCustomDomainResponse> {
    return await httpFetch<VerifyCustomDomainResponse>(`/api/projects/${projectId}/domains/${domainId}/verify`, {
      method: "POST",
    });
  }

  async simulateVerifyDomain(projectId: string, domainId: string): Promise<VerifyCustomDomainResponse> {
    return await httpFetch<VerifyCustomDomainResponse>(`/api/projects/${projectId}/domains/${domainId}/simulate-verify`, {
      method: "POST",
    });
  }

  async deleteDomain(projectId: string, domainId: string): Promise<void> {
    await httpFetch<void>(`/api/projects/${projectId}/domains/${domainId}`, {
      method: "DELETE",
    });
  }
}

export const httpCustomDomainService: ICustomDomainService = new HttpCustomDomainService();

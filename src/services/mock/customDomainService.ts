import type { ICustomDomainService } from "../contracts";
import type { AddCustomDomainPayload, CustomDomain, VerifyCustomDomainResponse } from "../../types/customDomain";
import {
  addCustomDomain,
  listCustomDomains,
  verifyCustomDomain,
  simulateVerifyCustomDomain,
  deleteCustomDomain,
} from "./projectService";

export class MockCustomDomainService implements ICustomDomainService {
  async addDomain(projectId: string, payload: AddCustomDomainPayload): Promise<CustomDomain> {
    return addCustomDomain(projectId, payload);
  }

  async listDomains(projectId: string): Promise<CustomDomain[]> {
    return listCustomDomains(projectId);
  }

  async verifyDomain(projectId: string, domainId: string): Promise<VerifyCustomDomainResponse> {
    return verifyCustomDomain(projectId, domainId);
  }

  async simulateVerifyDomain(projectId: string, domainId: string): Promise<VerifyCustomDomainResponse> {
    return simulateVerifyCustomDomain(projectId, domainId);
  }

  async deleteDomain(projectId: string, domainId: string): Promise<void> {
    return deleteCustomDomain(projectId, domainId);
  }
}

export const mockCustomDomainService: ICustomDomainService = new MockCustomDomainService();

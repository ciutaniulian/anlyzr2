import type { ICustomDomainService } from "../contracts";
import {
  addCustomDomain,
  listCustomDomains,
  verifyCustomDomain,
  simulateVerifyCustomDomain,
  deleteCustomDomain,
} from "./projectService";

export const mockCustomDomainService: ICustomDomainService = {
  addDomain: addCustomDomain,
  listDomains: listCustomDomains,
  verifyDomain: verifyCustomDomain,
  simulateVerifyDomain: simulateVerifyCustomDomain,
  deleteDomain: deleteCustomDomain,
};

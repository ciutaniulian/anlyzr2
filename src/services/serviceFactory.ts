import type { IAuthService, ICustomDomainService, IProjectService, IPublicValidationService, ISubscriptionService } from "./contracts";
import { mockAuthService } from "./mock/authService";
import * as mockProjectFunctions from "./mock/projectService";
import { mockPublicValidationService } from "./mock/publicValidationService";
import { mockCustomDomainService } from "./mock/customDomainService";
import { httpAuthService } from "./http/httpAuthService";
import { httpProjectService } from "./http/httpProjectService";
import { httpPublicValidationService } from "./http/httpPublicValidationService";
import { httpSubscriptionService } from "./http/httpSubscriptionService";
import { httpCustomDomainService } from "./http/httpCustomDomainService";

const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;

export type AppMode = "demo" | "test" | "production";

function resolveAppMode(value: string | undefined, viteMode: string | undefined): AppMode {
  if (viteMode === "test") return "test";
  if (value === "demo" || value === "test" || value === "production") return value;
  return "production";
}

/** Production is the fallback; mock services require an explicit local mode. */
export const appMode = resolveAppMode(env?.VITE_APP_MODE, env?.MODE);
export const usesMockServices = appMode === "demo" || appMode === "test";
export const isDemoMode = appMode === "demo";

export const mockProjectService: IProjectService = {
  listProjects: mockProjectFunctions.listProjects,
  getProject: mockProjectFunctions.getProject,
  createProject: mockProjectFunctions.createProject,
  updateProject: mockProjectFunctions.updateProject,
  archiveProject: mockProjectFunctions.archiveProject,
  restoreProject: mockProjectFunctions.restoreProject,
  deleteProject: mockProjectFunctions.deleteProject,
  createHypothesis: mockProjectFunctions.createHypothesis,
  updateHypothesis: mockProjectFunctions.updateHypothesis,
  setCurrentHypothesis: mockProjectFunctions.setCurrentHypothesis,
  updateHypothesisStatus: mockProjectFunctions.updateHypothesisStatus,
  recordDecision: mockProjectFunctions.recordDecision,
  runResearch: mockProjectFunctions.runResearch,
  addEvidence: mockProjectFunctions.addEvidence,
  attachEvidenceToHypothesis: mockProjectFunctions.attachEvidenceToHypothesis,
  createBranch: mockProjectFunctions.createBranch,
  updateBranch: mockProjectFunctions.updateBranch,
  updateBranchStatus: mockProjectFunctions.updateBranchStatus,
  selectBranch: mockProjectFunctions.selectBranch,
  promoteBranch: mockProjectFunctions.promoteBranch,
  createCampaign: mockProjectFunctions.createCampaign,
  createProspect: mockProjectFunctions.createProspect,
  discoverProspects: mockProjectFunctions.discoverProspects,
  updateProspectState: mockProjectFunctions.updateProspectState,
  bulkUpdateProspects: mockProjectFunctions.bulkUpdateProspects,
  draftOutreachMessage: mockProjectFunctions.draftOutreachMessage,
  saveOutreachMessage: mockProjectFunctions.saveOutreachMessage,
  updateOutreachMessageState: mockProjectFunctions.updateOutreachMessageState,
  approveCampaign: mockProjectFunctions.approveCampaign,
  recordCampaignReplies: mockProjectFunctions.recordCampaignReplies,
  synthesizeReplies: mockProjectFunctions.synthesizeReplies,
  createExperiment: mockProjectFunctions.createExperiment,
  updateExperiment: mockProjectFunctions.updateExperiment,
  updateExperimentStatus: mockProjectFunctions.updateExperimentStatus,
  duplicateExperiment: mockProjectFunctions.duplicateExperiment,
  recordExperimentResult: mockProjectFunctions.recordExperimentResult,
  updateLandingPage: mockProjectFunctions.updateLandingPage,
  publishLandingPage: mockProjectFunctions.publishLandingPage,
  unpublishLandingPage: mockProjectFunctions.unpublishLandingPage,
  recordLandingPageMetrics: mockProjectFunctions.recordLandingPageMetrics,
  updateIcp: mockProjectFunctions.updateIcp,
  updateValidationCategory: mockProjectFunctions.updateValidationCategory,
  recordMetric: mockProjectFunctions.recordMetric,
  deleteMetric: mockProjectFunctions.deleteMetric,
  launchMarketingExperiment: mockProjectFunctions.launchMarketingExperiment,
  startAutonomousValidation: mockProjectFunctions.startAutonomousValidation,
  dispatchCampaign: mockProjectFunctions.dispatchCampaign,
  getCampaignDeliveryStatus: mockProjectFunctions.getCampaignDeliveryStatus,
  reconcileCampaignDelivery: async () => { throw new Error("Provider delivery reconciliation requires a server workspace."); },
  retryCampaignDelivery: async () => { throw new Error("Provider delivery retry requires a server workspace."); },
};

export const activeAuthService: IAuthService = usesMockServices ? mockAuthService : httpAuthService;
export function selectProjectService(mode: AppMode): IProjectService {
  return mode === "demo" || mode === "test" ? mockProjectService : httpProjectService;
}
export const activeProjectService: IProjectService = selectProjectService(appMode);
export const activePublicValidationService: IPublicValidationService = usesMockServices
  ? mockPublicValidationService
  : httpPublicValidationService;
export const activeSubscriptionService: ISubscriptionService = usesMockServices
  ? {
      getSubscription: mockProjectFunctions.getSubscription,
      updateSubscription: mockProjectFunctions.updateSubscription,
      beginCheckout: mockProjectFunctions.beginCheckout,
      openCustomerPortal: mockProjectFunctions.openCustomerPortal,
    }
  : httpSubscriptionService;
export const activeCustomDomainService: ICustomDomainService = usesMockServices
  ? mockCustomDomainService
  : httpCustomDomainService;


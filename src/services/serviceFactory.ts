import type { IAuthService, IProjectService, IPublicValidationService, ISubscriptionService } from "./contracts";
import { mockAuthService } from "./mock/authService";
import * as mockProjectFunctions from "./mock/projectService";
import { mockPublicValidationService } from "./mock/publicValidationService";
import { httpAuthService } from "./http/httpAuthService";
import { httpProjectService } from "./http/httpProjectService";
import { httpPublicValidationService } from "./http/httpPublicValidationService";
import { httpSubscriptionService } from "./http/httpSubscriptionService";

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
  runMockResearch: mockProjectFunctions.runMockResearch,
  addEvidence: mockProjectFunctions.addEvidence,
  attachEvidenceToHypothesis: mockProjectFunctions.attachEvidenceToHypothesis,
  createBranch: mockProjectFunctions.createBranch,
  updateBranch: mockProjectFunctions.updateBranch,
  updateBranchStatus: mockProjectFunctions.updateBranchStatus,
  promoteBranch: mockProjectFunctions.promoteBranch,
  updateProspectState: mockProjectFunctions.updateProspectState,
  bulkUpdateProspects: mockProjectFunctions.bulkUpdateProspects,
  saveOutreachMessage: mockProjectFunctions.saveOutreachMessage,
  updateOutreachMessageState: mockProjectFunctions.updateOutreachMessageState,
  approveCampaign: mockProjectFunctions.approveCampaign,
  recordCampaignReplies: mockProjectFunctions.recordCampaignReplies,
  createExperiment: mockProjectFunctions.createExperiment,
  updateExperiment: mockProjectFunctions.updateExperiment,
  updateExperimentStatus: mockProjectFunctions.updateExperimentStatus,
  duplicateExperiment: mockProjectFunctions.duplicateExperiment,
  recordExperimentResult: mockProjectFunctions.recordExperimentResult,
  updateLandingPage: mockProjectFunctions.updateLandingPage,
  publishLandingPage: mockProjectFunctions.publishLandingPage,
  recordLandingPageMetrics: mockProjectFunctions.recordLandingPageMetrics,
  updateIcp: mockProjectFunctions.updateIcp,
  updateValidationCategory: mockProjectFunctions.updateValidationCategory,
  recordMetric: mockProjectFunctions.recordMetric,
  deleteMetric: mockProjectFunctions.deleteMetric,
  launchMarketingExperiment: mockProjectFunctions.launchMarketingExperiment,
  startAutonomousValidation: mockProjectFunctions.startAutonomousValidation,
};

export const activeAuthService: IAuthService = usesMockServices ? mockAuthService : httpAuthService;
export const activeProjectService: IProjectService = usesMockServices ? mockProjectService : httpProjectService;
export const activePublicValidationService: IPublicValidationService = usesMockServices
  ? mockPublicValidationService
  : httpPublicValidationService;
export const activeSubscriptionService: ISubscriptionService = usesMockServices
  ? {
      getSubscription: async () => ({
        tier: "free",
        creditsRemaining: 25,
        creditsTotal: 25,
        limits: [
          { key: "research_unlimited", label: "Unlimited Market Research", included: false },
          { key: "experiments_unlimited", label: "Unlimited Experiments", included: false },
          { key: "landing_pages_publish", label: "Public Landing Pages", included: false },
        ],
      }),
      updateSubscription: async () => ({
        tier: "free",
        creditsRemaining: 25,
        creditsTotal: 25,
        limits: [],
      }),
      beginCheckout: async () => ({
        checkoutUrl: "http://localhost:5173/settings?checkout_success=true",
        sessionId: "cs_mock_123",
      }),
    }
  : httpSubscriptionService;

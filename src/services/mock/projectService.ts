import type { BusinessProject, ProjectDraft } from "../../domain/project";
import { createMockProject, mockProjects, mockSubscription } from "../../mocks/mockProjects";
import type { Subscription, SubscriptionTier } from "../../domain/subscription";
import { mockDelay, shouldMockFail } from "./mockTransport";

let projects = [...mockProjects];
let subscription: Subscription = { ...mockSubscription };

export async function listProjects(): Promise<BusinessProject[]> {
  await mockDelay();
  return projects;
}

export async function getProject(projectId: string): Promise<BusinessProject | null> {
  await mockDelay(140);
  return projects.find((project) => project.id === projectId) ?? null;
}

export async function createProject(draft: ProjectDraft): Promise<BusinessProject> {
  await mockDelay(520);
  if (shouldMockFail(`${draft.idea} ${draft.targetCustomer}`)) {
    throw new Error("Mock research could not create enough initial context. Try a narrower customer segment.");
  }
  const project = createMockProject(draft);
  projects = [project, ...projects];
  subscription = {
    ...subscription,
    creditsRemaining: Math.max(0, subscription.creditsRemaining - 1),
  };
  return project;
}

export async function runMockResearch(projectId: string): Promise<BusinessProject> {
  await mockDelay(820);
  const project = projects.find((item) => item.id === projectId);
  if (!project) throw new Error("Project not found.");

  const updated: BusinessProject = {
    ...project,
    stage: project.stage === "idea" ? "research" : project.stage,
    confidence: Math.max(project.confidence, 46),
    evidenceStrength: [
      ...project.evidenceStrength,
      {
        dimension: "customer_problem",
        score: 44,
        evidenceIds: [],
        unresolvedQuestion: "Synthetic research suggests a problem, but direct evidence is still missing.",
      },
    ],
    timeline: [
      {
        id: `tl-research-${Date.now()}`,
        projectId,
        timestamp: new Date().toISOString(),
        label: "Mock research run",
        detail: "Synthetic market, customer, and risk assumptions were refreshed. No external search was performed.",
        type: "research",
      },
      ...project.timeline,
    ],
    updatedAt: new Date().toISOString(),
  };
  projects = projects.map((item) => (item.id === projectId ? updated : item));
  return updated;
}

export async function approveCampaign(projectId: string, campaignId: string): Promise<BusinessProject> {
  await mockDelay(360);
  const project = projects.find((item) => item.id === projectId);
  if (!project) throw new Error("Project not found.");
  const updated: BusinessProject = {
    ...project,
    campaigns: project.campaigns.map((campaign) =>
      campaign.id === campaignId ? { ...campaign, status: "approved" } : campaign,
    ),
    prospects: project.prospects.map((prospect) =>
      prospect.state === "approved" ? { ...prospect, state: "contacted" } : prospect,
    ),
    timeline: [
      {
        id: `tl-campaign-${Date.now()}`,
        projectId,
        timestamp: new Date().toISOString(),
        label: "Mock outreach batch approved",
        detail: "Batch approval recorded in-browser. Future backend will send email and ingest replies.",
        type: "outreach",
      },
      ...project.timeline,
    ],
  };
  projects = projects.map((item) => (item.id === projectId ? updated : item));
  return updated;
}

export async function createBranch(projectId: string): Promise<BusinessProject> {
  await mockDelay(280);
  const project = projects.find((item) => item.id === projectId);
  if (!project) throw new Error("Project not found.");
  const branch = {
    id: `branch-${Date.now()}`,
    projectId,
    parentBranchId: project.branches[0]?.id,
    name: "Narrower validation branch",
    reason: "Created to test a sharper customer, pain, or positioning assumption before build.",
    assumptionsChanged: ["Target customer", "Value proposition", "Validation metric"],
    verdict: "test_demand" as const,
    status: "testing" as const,
    confidence: Math.min(85, project.confidence + 8),
  };
  const updated = {
    ...project,
    branches: [...project.branches, branch],
    stage: "repositioning" as const,
    timeline: [
      {
        id: `tl-branch-${Date.now()}`,
        projectId,
        timestamp: new Date().toISOString(),
        label: "Branch created",
        detail: "A narrower validation branch was created from the current hypothesis.",
        type: "branch" as const,
      },
      ...project.timeline,
    ],
  };
  projects = projects.map((item) => (item.id === projectId ? updated : item));
  return updated;
}

export async function launchMarketingExperiment(projectId: string): Promise<BusinessProject> {
  await mockDelay(320);
  const project = projects.find((item) => item.id === projectId);
  if (!project) throw new Error("Project not found.");
  const updated: BusinessProject = {
    ...project,
    experiments: [
      {
        id: `exp-marketing-${Date.now()}`,
        projectId,
        type: "content",
        status: "running",
        hypothesis: "Sharper positioning will attract higher-intent validation conversations.",
        method: "Run the latest marketing iteration as a small content or outreach test.",
        audience: project.targetCustomer,
        expectedOutcome: "Two qualified conversations or one pilot-interest signal.",
        startDate: new Date().toISOString().slice(0, 10),
        metrics: [{ label: "Qualified conversations", target: "2", current: "0", state: "unknown" }],
        evidenceGenerated: [],
      },
      ...project.experiments,
    ],
    timeline: [
      {
        id: `tl-marketing-${Date.now()}`,
        projectId,
        timestamp: new Date().toISOString(),
        label: "Validation experiment launched",
        detail: "New mock marketing experiment created from diagnosis and positioning work.",
        type: "experiment",
      },
      ...project.timeline,
    ],
  };
  projects = projects.map((item) => (item.id === projectId ? updated : item));
  return updated;
}

export async function getSubscription(): Promise<Subscription> {
  await mockDelay(120);
  return subscription;
}

export async function updateSubscription(tier: SubscriptionTier): Promise<Subscription> {
  await mockDelay(260);
  subscription = {
    ...subscription,
    tier,
    creditsRemaining: tier === "free" ? subscription.creditsRemaining : 100,
    creditsTotal: tier === "free" ? subscription.creditsTotal : 100,
  };
  return subscription;
}

export function resetMockState() {
  projects = [...mockProjects];
  subscription = { ...mockSubscription };
}

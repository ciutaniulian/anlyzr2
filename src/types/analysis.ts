export type SwotCategory = "strengths" | "weaknesses" | "opportunities" | "threats";

export type AnalysisStatus = "complete" | "loading" | "error";

export type SourceType = "market report" | "competitor site" | "industry article" | "public filing" | "dataset";

export interface SwotItem {
  id: string;
  category: SwotCategory;
  title: string;
  detail: string;
  evidenceLevel: "high" | "medium" | "low";
  isCustom?: boolean;
}

export interface CompetitorFeature {
  feature: string;
  status: "supported" | "partial" | "missing";
}

export interface Competitor {
  id: string;
  name: string;
  website: string;
  summary: string;
  strengths: string[];
  weaknesses: string[];
  relevance: number;
  targetAudience?: string;
  pricingEstimate?: string;
  overlapScore?: number;
  features?: CompetitorFeature[];
}

export interface Source {
  id: string;
  title: string;
  publisher: string;
  url: string;
  year: number;
  type: SourceType;
  confidence: "high" | "medium" | "low";
  snippet?: string;
  author?: string;
  reliabilityRating?: string;
}

export interface PositioningWedge {
  wedgeTitle: string;
  targetPersona: string;
  primaryDifferentiator: string;
  valueProposition: string;
}

export interface RiskStressTestItem {
  riskTitle: string;
  severity: "critical" | "moderate" | "low";
  failureScenario: string;
  mitigationStrategy: string;
}

export interface ValidationChecklistItem {
  day: string;
  task: string;
  metric: string;
  completed: boolean;
}

export type WorkshopToolType = "positioning" | "risks" | "roadmap";

export interface Analysis {
  id: string;
  title: string;
  idea: string;
  market: string;
  status: AnalysisStatus;
  createdAt: string;
  updatedAt: string;
  confidence: number;
  summary: string;
  verdict?: string;
  swot: SwotItem[];
  competitors: Competitor[];
  sources: Source[];
}

export type ResearchFocusMode = "general" | "competitors" | "pricing" | "compliance";

export interface AttachedFile {
  id: string;
  name: string;
  size: string;
  type: string;
}

export interface UserSubscription {
  tier: "free" | "pro" | "enterprise";
  creditsRemaining: number;
  totalCredits: number;
}

export interface AnalysisDraft {
  idea: string;
  market: string;
  focusMode?: ResearchFocusMode;
  attachedFiles?: AttachedFile[];
}

export interface PipelineStep {
  id: string;
  label: string;
  detail: string;
}
export type PageView = "workspace" | "reports" | "sources" | "settings";


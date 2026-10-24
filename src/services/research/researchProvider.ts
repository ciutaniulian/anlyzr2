import type { BusinessProject } from "../../domain/project";
import type { Claim, Evidence, EvidenceDimension, Source } from "../../domain/evidence";

export type ResearchProviderId = "synthetic" | "verified" | "market_signals" | "tavily";

export type ResearchExecutionStatus = "synthetic" | "requires_user_sources" | "verified";

export interface ResearchCitation {
  id: string;
  title: string;
  publisher: string;
  url?: string;
  publishedDate?: string;
  snippet: string;
  dimension: EvidenceDimension;
  confidenceScore: number;
  isSynthetic: boolean;
}

export interface ResearchExecutionResult {
  providerId: ResearchProviderId;
  providerName: string;
  isSynthetic: boolean;
  status: ResearchExecutionStatus;
  requiresUserSources?: boolean;
  guidanceMessage?: string;
  disclaimer: string;
  signals: string[];
  unresolvedQuestions: string[];
  sources: Source[];
  claims: Claim[];
  evidence: Evidence[];
  timestamp: string;
}

export interface IResearchProvider {
  readonly id: ResearchProviderId;
  readonly name: string;
  readonly description: string;
  readonly isSynthetic: boolean;
  executeResearch(project: BusinessProject, options?: { focus?: string }): Promise<ResearchExecutionResult>;
}

/**
 * Synthetic AI Research Provider.
 * Generates market signals, competitor landscapes, and pain point hypotheses.
 * Invariant: Outputs are explicitly marked as synthetic and NEVER conflated with empirical proof.
 */
export class SyntheticResearchProvider implements IResearchProvider {
  readonly id: ResearchProviderId = "synthetic";
  readonly name = "Anlyzr Synthetic Research Engine";
  readonly description = "Generates structured market hypotheses, competitor maps, and signals for initial discovery.";
  readonly isSynthetic = true;

  async executeResearch(project: BusinessProject, options?: { focus?: string }): Promise<ResearchExecutionResult> {
    const timestamp = new Date().toISOString();
    const focus = options?.focus ? ` Focus: ${options.focus}.` : "";
    const context = project.analysisContext;
    const isBusiness = context?.subjectType === "EXISTING_BUSINESS";
    const subject = context?.businessName || project.name;
    const goal = context?.primaryGoal || "VALIDATE_DEMAND";
    const goalFocus = goal.replaceAll("_", " ").toLowerCase();

    const sourceId = `src-syn-${Date.now()}`;
    const claimId = `cl-syn-${Date.now()}`;
    const evidenceId = `ev-syn-${Date.now()}`;

    const source: Source = {
      id: sourceId,
      projectId: project.id,
      title: `Synthetic ${isBusiness ? "Business" : "Idea"} Synthesis: ${subject}`,
      type: "market_report",
      publisher: "Anlyzr Synthetic Research Engine",
      url: undefined,
      capturedAt: timestamp,
      status: "synthetic",
      note: `Synthetic analysis of ${subject} for ${goalFocus}.${focus} Not public research or empirical evidence until verified.`,
    };

    const claim: Claim = {
      id: claimId,
      projectId: project.id,
      text: isBusiness
        ? `Synthetic analysis suggests ${subject} may have a ${goalFocus} opportunity with ${project.targetCustomer}.`
        : `Synthetic analysis suggests ${project.targetCustomer} faces acute friction in current tooling workflows.`,
      assumptionType: "customer_problem",
      confidence: 60,
      status: "synthetic",
      evidenceIds: [evidenceId],
    };

    const evidence: Evidence = {
      id: evidenceId,
      projectId: project.id,
      claimId,
      summary: `Automated analysis estimated segment attractiveness at ${project.market.segmentAttractiveness}/100 based on initial problem framing.`,
      sourceId,
      status: "synthetic",
      strength: "medium",
      dimension: "customer_problem",
      capturedAt: timestamp,
    };

    const signals = [
      isBusiness ? `${subject}: investigate ${goalFocus} using public signals, not confirmed company facts.` : `High fragmentation among existing ${project.validationRoute?.category || "market"} solutions.`,
      `Underserved workflow friction reported in developer & founder communities.`,
      `Price elasticity favors transparent, ROI-driven recurring models.`,
    ];

    const unresolvedQuestions = [
      isBusiness ? `Which ${goalFocus} assumption for ${subject} should be tested first?` : `What is the non-negotiable must-have feature that triggers buying decisions for ${project.targetCustomer}?`,
      `Are target buyers willing to pay immediately or do they require an evaluation pilot?`,
      `Which competitor is the primary incumbent today?`,
    ];

    return {
      providerId: this.id,
      providerName: this.name,
      isSynthetic: true,
      status: "synthetic",
      requiresUserSources: false,
      disclaimer: "AI-generated market synthesis. These signals are speculative hypotheses to direct customer discovery, not verified market evidence.",
      signals,
      unresolvedQuestions,
      sources: [source],
      claims: [claim],
      evidence: [evidence],
      timestamp,
    };
  }
}

/**
 * Verified Real-World Evidence Provider.
 * Requires genuine external sources, customer interview transcripts, or documented empirical evidence.
 * Strict Invariant: Never fabricates citations, URLs, publishers, claims, or evidence records.
 * If no external ingestion connector is active, returns an explicit "requires_user_sources" status.
 */
export class VerifiedEvidenceProvider implements IResearchProvider {
  readonly id: ResearchProviderId = "verified";
  readonly name = "Verified Evidence Ingestion Provider";
  readonly description = "Requires empirical sources, customer interview transcripts, or user-provided evidence.";
  readonly isSynthetic = false;

  async executeResearch(project: BusinessProject, options?: { focus?: string }): Promise<ResearchExecutionResult> {
    const timestamp = new Date().toISOString();
    const focus = options?.focus ? ` (Focus: ${options.focus})` : "";

    return {
      providerId: this.id,
      providerName: this.name,
      isSynthetic: false,
      status: "requires_user_sources",
      requiresUserSources: true,
      guidanceMessage: `No external verification connector is currently linked for ${project.name}.${focus} Empirical validation requires user-provided customer interview notes, observational logs, or external primary datasets.`,
      disclaimer: "Strict Provenance Policy: Anlyzr refuses to synthesize, fabricate, or hallucinate empirical evidence records. To record verified evidence, add sources directly in the Evidence tab.",
      signals: [
        `Empirical validation requires user-provided interview notes or primary market observations.`,
        `Direct customer conversations are necessary to confirm willingness-to-pay for ${project.targetCustomer}.`,
      ],
      unresolvedQuestions: [
        `Have you conducted primary discovery interviews with ${project.targetCustomer}?`,
        `What external artifact or data source confirms customer budget allocation?`,
      ],
      sources: [],
      claims: [],
      evidence: [],
      timestamp,
    };
  }
}

export function getResearchProvider(providerId?: string): IResearchProvider {
  if (providerId === "tavily") {
    throw new Error("Tavily research is available only through the authenticated backend. Use synthetic research in demo mode.");
  }
  if (providerId === "verified") {
    return new VerifiedEvidenceProvider();
  }
  return new SyntheticResearchProvider();
}

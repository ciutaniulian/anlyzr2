import type { BusinessCategory, ValidationRoute } from "./demand";
import type { ValidationLandingPage } from "./experiment";

export type ValidationStrategyType =
  | "b2b"
  | "b2c"
  | "marketplace"
  | "ecommerce"
  | "local"
  | "developer"
  | "creator"
  | "platform";

export interface ValidationStrategyProfile {
  category: BusinessCategory;
  strategyType: ValidationStrategyType;
  label: string;
  strategy: string;
  recommendedTests: string[];
  primaryMethod: string;
  primarySignal: string;
  cycleTime: string;
  supportsProspectWorkflow: boolean;
  defaultCta: ValidationLandingPage["cta"];
  defaultPricing: string;
  diagnosisRecommendation: (targetCustomer: string) => string;
}

const STRATEGY_PROFILES: Record<BusinessCategory, ValidationStrategyProfile> = {
  b2b_saas: {
    category: "b2b_saas",
    strategyType: "b2b",
    label: "B2B SaaS",
    strategy: "Validate problem urgency with targeted B2B prospect discovery and structured validation outreach.",
    recommendedTests: ["ICP refinement", "Prospect discovery", "Batch validation outreach"],
    primaryMethod: "Outreach & Interview",
    primarySignal: "High (Direct Feedback & Pilot Intent)",
    cycleTime: "1-2 days",
    supportsProspectWorkflow: true,
    defaultCta: "Request pilot",
    defaultPricing: "$490/mo per team",
    diagnosisRecommendation: (targetCustomer) =>
      `Test positioning for key decision makers in ${targetCustomer}.`,
  },
  b2b_service: {
    category: "b2b_service",
    strategyType: "b2b",
    label: "B2B Service",
    strategy: "Validate service scope, high-touch buyer willingness-to-pay, and decision-maker bottlenecks.",
    recommendedTests: ["Discovery interviews", "Custom proposal validation", "Pilot engagement"],
    primaryMethod: "Outreach & Consultation",
    primarySignal: "High (Contract Value & Scoping Signals)",
    cycleTime: "2-3 days",
    supportsProspectWorkflow: true,
    defaultCta: "Book discovery call",
    defaultPricing: "$2,500/project retainer",
    diagnosisRecommendation: (targetCustomer) =>
      `Conduct consultative interviews with budget holders in ${targetCustomer}.`,
  },
  b2c_application: {
    category: "b2c_application",
    strategyType: "b2c",
    label: "B2C Application",
    strategy: "Validate audience urgency and viral appetite with a high-converting landing page, waitlist, and problem interviews.",
    recommendedTests: ["Landing page test", "Waitlist signup", "Problem interviews"],
    primaryMethod: "Landing Page & Waitlist",
    primarySignal: "Medium (Conversion Rate & Viral Sharing)",
    cycleTime: "Half day",
    supportsProspectWorkflow: false,
    defaultCta: "Join waitlist",
    defaultPricing: "$9.99/mo at launch",
    diagnosisRecommendation: (targetCustomer) =>
      `Test value proposition and headline hooks directly with ${targetCustomer}.`,
  },
  marketplace: {
    category: "marketplace",
    strategyType: "marketplace",
    label: "Marketplace",
    strategy: "Validate the constrained side of the two-sided market before building supply or demand aggregation.",
    recommendedTests: ["Constrained side interviews", "Manual concierge matching", "Supply waitlist"],
    primaryMethod: "Supply/Demand Concierge Test",
    primarySignal: "High (Liquidity & Transaction Intent)",
    cycleTime: "2-4 days",
    supportsProspectWorkflow: true,
    defaultCta: "Reserve spot",
    defaultPricing: "10% take rate per transaction",
    diagnosisRecommendation: (targetCustomer) =>
      `Validate the hard side of the marketplace for ${targetCustomer} through manual concierge matching.`,
  },
  local_business: {
    category: "local_business",
    strategyType: "local",
    label: "Local Business",
    strategy: "Validate geographic foot-traffic density, local demand triggers, and local operator willingness-to-pay.",
    recommendedTests: ["Local pilot offer", "Direct in-person survey", "Geotargeted flyer/landing page"],
    primaryMethod: "Local Community Outreach & Direct Survey",
    primarySignal: "High (Immediate Local Commitment)",
    cycleTime: "1-2 days",
    supportsProspectWorkflow: true,
    defaultCta: "Reserve spot",
    defaultPricing: "$50/visit or $199/mo",
    diagnosisRecommendation: (targetCustomer) =>
      `Test local density and in-person foot traffic triggers for ${targetCustomer}.`,
  },
  ecommerce: {
    category: "ecommerce",
    strategyType: "ecommerce",
    label: "E-Commerce",
    strategy: "Validate product desire, unboxing appeal, and price elasticity with pre-order pages and product mockups.",
    recommendedTests: ["Pre-order page", "Ad creative smoke test", "Micro-influencer sampling"],
    primaryMethod: "Pre-order Landing Page & Ad Smoke Test",
    primarySignal: "High (Checkout Intent / Deposit)",
    cycleTime: "1 day",
    supportsProspectWorkflow: false,
    defaultCta: "Get early access",
    defaultPricing: "$49 one-time pre-order",
    diagnosisRecommendation: (targetCustomer) =>
      `Test product hero imagery and pre-order pricing signals for ${targetCustomer}.`,
  },
  developer_tool: {
    category: "developer_tool",
    strategyType: "developer",
    label: "Developer Tool",
    strategy: "Validate ecosystem urgency and developer API utility with sandbox previews, docs feedback, and developer calls.",
    recommendedTests: ["API spec preview", "Developer interviews", "Early access signup"],
    primaryMethod: "Technical Documentation & CLI Demo",
    primarySignal: "High (GitHub Stars, CLI Runs, API Key Requests)",
    cycleTime: "1-2 days",
    supportsProspectWorkflow: true,
    defaultCta: "Get early access",
    defaultPricing: "Free tier + $20/dev/mo for team",
    diagnosisRecommendation: (targetCustomer) =>
      `Test developer ergonomics and API/SDK clarity directly with ${targetCustomer}.`,
  },
  creator_product: {
    category: "creator_product",
    strategyType: "creator",
    label: "Creator Product",
    strategy: "Validate audience trust, content monetization leverage, and community engagement before asset production.",
    recommendedTests: ["Community poll", "Micro-cohort pilot", "Early access drop"],
    primaryMethod: "Community Drop & Pre-launch Waitlist",
    primarySignal: "High (Community Engagement & Pre-orders)",
    cycleTime: "1 day",
    supportsProspectWorkflow: false,
    defaultCta: "Notify me",
    defaultPricing: "$29/access or $15/mo community",
    diagnosisRecommendation: (targetCustomer) =>
      `Test audience resonance and creator sponsorship hooks for ${targetCustomer}.`,
  },
  platform: {
    category: "platform",
    strategyType: "platform",
    label: "Platform",
    strategy: "Validate ecosystem urgency and developer API utility with sandbox previews, docs feedback, and developer calls.",
    recommendedTests: ["API spec preview", "Developer interviews", "Early access signup"],
    primaryMethod: "API & Ecosystem Partnership Preview",
    primarySignal: "High (Partner Commitments & API Sandbox Usage)",
    cycleTime: "2-3 days",
    supportsProspectWorkflow: true,
    defaultCta: "Get early access",
    defaultPricing: "Usage-based platform fees",
    diagnosisRecommendation: (targetCustomer) =>
      `Test multi-sided platform incentives and developer API utility with ${targetCustomer}.`,
  },
};

export function getValidationStrategy(category: BusinessCategory): ValidationStrategyProfile {
  return STRATEGY_PROFILES[category] ?? STRATEGY_PROFILES.b2b_saas;
}

export function buildValidationRoute(category: BusinessCategory): ValidationRoute {
  const profile = getValidationStrategy(category);
  return {
    category: profile.category,
    label: profile.label,
    strategy: profile.strategy,
    recommendedTests: profile.recommendedTests,
  };
}

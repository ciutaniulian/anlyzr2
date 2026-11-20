import type { ValidationLandingPage } from "../../domain/experiment";
import { resolveAudienceLabel } from "../../domain/audience";

export type CampaignVariant = "b2b" | "consumer" | "marketplace" | "service";
export type ContextTone = "executive" | "technical" | "lifestyle" | "urgent";
export type ContextDesignMood = "cinematic_dark" | "clean_editorial" | "high_contrast";

export interface ArchetypeDefinition {
  id: CampaignVariant;
  name: string;
  badge: string;
  color: string;
  nightColor: string;
  summary: string;
  defaultCta: ValidationLandingPage["cta"];
  defaultPricing: string;
  narrativeStages: [string, string, string];
  promptChips: string[];
}

export const ARCHETYPES: Record<CampaignVariant, ArchetypeDefinition> = {
  b2b: {
    id: "b2b",
    name: "B2B Enterprise Workflow",
    badge: "Cobalt & Midnight",
    color: "#1769e8",
    nightColor: "#051329",
    summary: "Operational bottleneck, deep workflow integration, quantifiable team ROI.",
    defaultCta: "Request pilot",
    defaultPricing: "$490/mo per enterprise team",
    narrativeStages: ["Operational Bottleneck", "Automated Workflow", "Measurable Proof of ROI"],
    promptChips: [
      "Cut 4 days of month-end manual reconciliation. SOC2 Type II, zero ERP modifications.",
      "Auditable proof ledger over LLM hallucination. Strict zero data training guarantee.",
      "Replace fragmented spreadsheet chaos with automated approval workflows.",
    ],
  },
  service: {
    id: "service",
    name: "High-Touch Executive Service",
    badge: "Amber & Espresso",
    color: "#c25e00",
    nightColor: "#1c130b",
    summary: "Done-for-you transformation, senior partner accountability, private discovery booking.",
    defaultCta: "Book discovery call",
    defaultPricing: "Fixed retainers starting at $3,500/mo",
    narrativeStages: ["Costly Bottleneck", "Hands-On Transformation", "Reserved Capacity"],
    promptChips: [
      "Executive fractional CFO steering. Protect margins and bank lines without $250k salary.",
      "Client retention audit for digital agencies. Capped to 4 private audit slots per month.",
      "Turn messy client delivery into a predictable, retainer-based growth engine.",
    ],
  },
  marketplace: {
    id: "marketplace",
    name: "Dual-Sided Marketplace",
    badge: "Pine & Deep Forest",
    color: "#0d5c3a",
    nightColor: "#091a13",
    summary: "Supply & demand matching, verified credentials, zero broker markup, escrow trust.",
    defaultCta: "Join waitlist",
    defaultPricing: "0% transaction fee during private beta",
    narrativeStages: ["Fragmented Market", "Liquidity & Trust", "Dual-Sided Intent"],
    promptChips: [
      "Connect verified commercial trades with general contractors in under 24 hours.",
      "Direct equipment rental network. Instant COI verification and zero broker markups.",
      "Two-sided local talent exchange with automated milestone escrow.",
    ],
  },
  consumer: {
    id: "consumer",
    name: "Consumer Lifestyle & Habit",
    badge: "Coral & Warm Dawn",
    color: "#d13c24",
    nightColor: "#1d0c0c",
    summary: "Daily friction removal, intuitive habit-forming routine, early adopter community.",
    defaultCta: "Join waitlist",
    defaultPricing: "Free preview for first 500 members",
    narrativeStages: ["Daily Friction", "Effortless Routine", "Genuine Delight"],
    promptChips: [
      "Solve student roommate matching before housing lottery deadline. Zero public listings.",
      "Micro-workout habit app for busy parents. 7 minutes a day, zero equipment.",
      "Clean visual aesthetic with warm morning tones, conversational copy, and social proof.",
    ],
  },
};

export interface SynthesisOptions {
  projectName: string;
  targetCustomer: string;
  currentHypothesis?: string;
  contextPrompt: string;
  variant: CampaignVariant;
  tone: ContextTone;
  designMood: ContextDesignMood;
  ctaOverride?: ValidationLandingPage["cta"];
  pricingOverride?: string;
}

export interface SynthesisResult {
  headline: string;
  subheadline: string;
  audience: string;
  valueProposition: string;
  valuePropBullets: string[];
  cta: ValidationLandingPage["cta"];
  pricingSignal: string;
  trustElements: string[];
  variant: CampaignVariant;
  narrativeStages: [string, string, string];
  contextPrompt: string;
}

/**
 * Deterministic, intelligent context synthesis engine that turns natural language
 * directives, tone, and archetype choice into structured landing page copy.
 */
export function synthesizeLandingPageFromContext(options: SynthesisOptions): SynthesisResult {
  const {
    projectName,
    targetCustomer,
    contextPrompt,
    variant,
    tone,
    ctaOverride,
    pricingOverride,
  } = options;

  const archetype = ARCHETYPES[variant] || ARCHETYPES.b2b;
  const promptLower = (contextPrompt || "").toLowerCase();

  // 1. Audience synthesis
  let audience = resolveAudienceLabel(targetCustomer);
  if (/cfo|finance|controller|accounting/i.test(promptLower)) {
    audience = "Finance Leaders & Controllers";
  } else if (/agency|agencies|studio|consultant/i.test(promptLower)) {
    audience = "Digital Agency Owners & Managing Partners";
  } else if (/general contractor|gc|subcontractor|trade/i.test(promptLower)) {
    audience = "Commercial General Contractors & Specialty Trades";
  } else if (/student|university|campus|roommate/i.test(promptLower)) {
    audience = "Incoming Students & Young Professionals";
  } else if (/parent|family|fitness/i.test(promptLower)) {
    audience = "Busy Working Parents";
  }

  // 2. Headline synthesis based on prompt & tone
  let headline = "";
  if (promptLower.includes("retention audit") || promptLower.includes("churn")) {
    headline = "Executive Client Retention Audit for Scaling Teams";
  } else if (promptLower.includes("cfo") || promptLower.includes("cashflow")) {
    headline = "Executive Cashflow Control Without the Full-Time CFO Salary";
  } else if (promptLower.includes("broker") || promptLower.includes("contractor") || promptLower.includes("bidding")) {
    headline = "Direct Trade Procurement Without Broker Markup";
  } else if (promptLower.includes("roommate") || promptLower.includes("housing")) {
    headline = "Find a Compatible Match Before Housing Selection";
  } else if (promptLower.includes("month-end") || promptLower.includes("reconciliation") || promptLower.includes("invoice")) {
    headline = `Automate ${projectName} Before Month-End Close`;
  } else {
    switch (variant) {
      case "service":
        headline = tone === "executive"
          ? `Executive ${projectName} for High-Growth Leaders`
          : `Guaranteed Transformation: Dedicated ${projectName}`;
        break;
      case "marketplace":
        headline = `Direct ${projectName} Without Intermediary Friction`;
        break;
      case "consumer":
        headline = `The Smarter Way to Handle ${projectName}`;
        break;
      case "b2b":
      default:
        headline = tone === "technical"
          ? `Auditable ${projectName} for Modern Teams`
          : `Automate ${projectName} with High-Confidence Precision`;
        break;
    }
  }

  // 3. Subheadline synthesis
  let subheadline = "";
  if (variant === "service") {
    subheadline = "Direct senior expertise in your corner. We audit critical friction points and deliver guaranteed accountability without the overhead.";
  } else if (variant === "marketplace") {
    subheadline = "Connect pre-verified participants in under 24 hours. Transparent ratings, verified credentials, and zero hidden markups.";
  } else if (variant === "consumer") {
    subheadline = "Say goodbye to manual friction and chaotic guesswork. Designed around your daily rhythm for complete peace of mind.";
  } else {
    subheadline = `Eliminate manual chaos and cut cycle times from days to minutes. Built specifically for ${audience.toLowerCase()}.`;
  }

  if (contextPrompt.trim().length > 15) {
    if (/soc2|compliance|security/i.test(promptLower)) {
      subheadline += " Enterprise-grade SOC2 security with strict zero data retention.";
    } else if (/guarantee|guaranteed/i.test(promptLower)) {
      subheadline += " Backed by our explicit milestone satisfaction guarantee.";
    } else if (/zero lock-in|cancel/i.test(promptLower)) {
      subheadline += " Zero long-term lock-in. Cancel or export your data anytime.";
    }
  }

  // 4. Value proposition & 3 pillars
  let valueProposition = "";
  let valuePropBullets: string[] = [];

  switch (variant) {
    case "service":
      valueProposition = "A dedicated high-touch engagement delivering measurable operational peace of mind.";
      valuePropBullets = [
        "Direct senior partner diagnosis — no junior account handoffs",
        "Confidential NDA guaranteed with dedicated weekly steering",
        "Explicit milestone deliverables and quantifiable margin protection",
      ];
      break;
    case "marketplace":
      valueProposition = "The frictionless network uniting verified supply and urgent demand with zero brokerage spread.";
      valuePropBullets = [
        "Pre-verified credentials, active insurance, and background vetting",
        "Instant matchmaking in under 24 hours with transparent bids",
        "Milestone escrow protection for both buyers and suppliers",
      ];
      break;
    case "consumer":
      valueProposition = "Experience effortless daily calm with an intuitive tool designed for real life.";
      valuePropBullets = [
        "5-minute frictionless setup without complex configuration",
        "Private by default with zero public profile exposure",
        "Guaranteed priority cohort access for founding members",
      ];
      break;
    case "b2b":
    default:
      valueProposition = "Replace error-prone manual spreadsheets with an auditable, automated execution pipeline.";
      valuePropBullets = [
        "Cut multi-day review bottlenecks down to automated 40-minute runs",
        "Native API integration with your existing stack — zero ERP migration",
        "Strict SOC2 Type II audit logging and deterministic validation",
      ];
      break;
  }

  // 5. CTA & Pricing
  const cta = ctaOverride || archetype.defaultCta;
  const pricingSignal = pricingOverride || archetype.defaultPricing;

  // 6. Trust elements
  let trustElements: string[] = [];
  if (variant === "service") {
    trustElements = ["Direct partner diagnosis", "Confidential NDA guaranteed", "Limited to 5 clients per cohort"];
  } else if (variant === "marketplace") {
    trustElements = ["Verified credentials & COI", "Bond status check", "0% fee during private beta"];
  } else if (variant === "consumer") {
    trustElements = ["Private by design", "No credit card required", "Free founding membership"];
  } else {
    trustElements = ["SOC2 Type II architecture", "No ERP modification required", "Strict zero data retention"];
  }

  return {
    headline,
    subheadline,
    audience,
    valueProposition,
    valuePropBullets,
    cta,
    pricingSignal,
    trustElements,
    variant,
    narrativeStages: archetype.narrativeStages,
    contextPrompt,
  };
}

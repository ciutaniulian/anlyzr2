import { mockAnalyses } from "../data/mockAnalyses";
import type { Analysis, AnalysisDraft, Competitor, Source, SwotItem } from "../types/analysis";

const delay = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

export async function listAnalyses(): Promise<Analysis[]> {
  await delay(160);
  return mockAnalyses;
}

export async function runMockAnalysis(draft: AnalysisDraft): Promise<Analysis> {
  await delay(1250);

  if (draft.idea.toLowerCase().includes("fail") || draft.market.toLowerCase().includes("fail")) {
    throw new Error("Mock research service could not resolve enough market evidence. Try a more specific target market.");
  }

  const query = `${draft.idea} ${draft.market}`.toLowerCase();
  const now = new Date().toISOString();
  const id = `av-${Math.floor(Math.random() * 900 + 100)}`;
  const title = titleFromIdea(draft.idea);

  let swot: SwotItem[] = [];
  let competitors: Competitor[] = [];
  let sources: Source[] = [];
  let verdict = "Promising wedge if go-to-market and buyer trust boundaries are established early.";
  let confidence = Math.floor(Math.random() * 16) + 72; // 72-87

  if (query.includes("fintech") || query.includes("payment") || query.includes("banking") || query.includes("money") || query.includes("invoice")) {
    confidence = 82;
    verdict = "High enterprise value wedge; strict KYC/AML compliance and banking partner SLAs are mandatory.";
    swot = [
      {
        id: `${id}-s1`,
        category: "strengths",
        title: "High transaction velocity pain",
        detail: "Financial operations teams spend hundreds of hours reconciling ledger discrepancies.",
        evidenceLevel: "high",
      },
      {
        id: `${id}-s2`,
        category: "strengths",
        title: "Clear dollar-denominated ROI",
        detail: "Reducing settlement friction directly frees up working capital for operators.",
        evidenceLevel: "high",
      },
      {
        id: `${id}-w1`,
        category: "weaknesses",
        title: "Heavy regulatory liabilities",
        detail: "Financial data handling requires PCI-DSS compliance, SOC2 Type II, and banking partner approval.",
        evidenceLevel: "high",
      },
      {
        id: `${id}-w2`,
        category: "weaknesses",
        title: "Long pilot sales cycles",
        detail: "Finance directors require extensive risk reviews before connecting core banking APIs.",
        evidenceLevel: "medium",
      },
      {
        id: `${id}-o1`,
        category: "opportunities",
        title: "Embedded banking integrations",
        detail: "Partnering with Plaid and Stripe Connect enables rapid zero-code onboarding.",
        evidenceLevel: "high",
      },
      {
        id: `${id}-t1`,
        category: "threats",
        title: "Stripe & Ramp native expansion",
        detail: "Major fintech infrastructure platforms continually launch internal reconciliation features.",
        evidenceLevel: "high",
      },
    ];
    competitors = [
      {
        id: `${id}-c1`,
        name: "Ramp Financial",
        website: "https://ramp.com",
        summary: "Finance automation platform for spend management and automated ledger posting.",
        strengths: ["Instant card issuance", "Native ERP sync", "Deep capital reserves"],
        weaknesses: ["Geared towards corporate cards over specialized workflows"],
        relevance: 89,
        targetAudience: "Mid-market and venture-backed finance teams",
        pricingEstimate: "Free tier with interchange monetization",
        overlapScore: 78,
        features: [
          { feature: "Real-time Ledger Reconciliation", status: "supported" },
          { feature: "Specialized Niche Workflow Rules", status: "partial" },
          { feature: "AI Fraud Anomaly Alerts", status: "supported" },
        ],
      },
      {
        id: `${id}-c2`,
        name: "Modern Treasury",
        website: "https://www.moderntreasury.com",
        summary: "Payment operations platform automating bank transfer flows and ledger balance tracking.",
        strengths: ["Bank-grade API connectivity", "Multi-bank support"],
        weaknesses: ["High developer overhead required for integration"],
        relevance: 84,
        targetAudience: "Fintech startups and high-volume platforms",
        pricingEstimate: "$1,500+ / month base platform fee",
        overlapScore: 70,
      },
    ];
    sources = [
      {
        id: `${id}-src1`,
        title: "Federal Reserve Financial Services Modernization Report 2026",
        publisher: "Federal Reserve System",
        url: "https://www.federalreserve.gov",
        year: 2026,
        type: "public filing",
        confidence: "high",
        snippet: "Automated ACH and instant settlement adoption grew by 42% YoY among commercial mid-market businesses.",
        author: "Fed Financial Strategy Group",
        reliabilityRating: "Government / Regulatory (99.5%)",
      },
      {
        id: `${id}-src2`,
        title: "State of Corporate Treasury Automation 2026",
        publisher: "Gartner Research",
        url: "https://www.gartner.com",
        year: 2026,
        type: "market report",
        confidence: "high",
        snippet: "74% of CFOs prioritize automated reconciliation and cash visibility tools over general ERP upgrades.",
      },
    ];
  } else if (query.includes("saas") || query.includes("software") || query.includes("analytics") || query.includes("dashboard") || query.includes("dev")) {
    confidence = 85;
    verdict = "Strong product-market fit potential; focus on developer friction and rapid self-serve onboarding.";
    swot = [
      {
        id: `${id}-s1`,
        category: "strengths",
        title: "Product-led growth compatibility",
        detail: "Self-serve onboarding allows immediate value delivery without sales demo hurdles.",
        evidenceLevel: "high",
      },
      {
        id: `${id}-w1`,
        category: "weaknesses",
        title: "Feature commoditization risk",
        detail: "Single-feature SaaS utilities face fast fast-follower duplication.",
        evidenceLevel: "high",
      },
      {
        id: `${id}-o1`,
        category: "opportunities",
        title: "API-first developer ecosystem",
        detail: "Exposing webhooks and SDKs encourages integrations into customer tech stacks.",
        evidenceLevel: "medium",
      },
      {
        id: `${id}-t1`,
        category: "threats",
        title: "SaaS budget consolidation",
        detail: "CTOs are cutting standalone point tools in favor of unified developer suites.",
        evidenceLevel: "high",
      },
    ];
    competitors = [
      {
        id: `${id}-c1`,
        name: "Datadog",
        website: "https://www.datadoghq.com",
        summary: "Observability and analytics platform for cloud applications.",
        strengths: ["Vast integration catalog", "Enterprise trust"],
        weaknesses: ["High consumption-based pricing complexity"],
        relevance: 88,
        targetAudience: "DevOps and engineering organizations",
        pricingEstimate: "Custom consumption usage rates",
        overlapScore: 72,
      },
    ];
    sources = [
      {
        id: `${id}-src1`,
        title: "Developer Infrastructure & SaaS Benchmark 2026",
        publisher: "Bessemer Venture Partners",
        url: "https://www.bvp.com",
        year: 2026,
        type: "market report",
        confidence: "high",
        snippet: "Developer tooling startups reaching $1M ARR faster than ever when offering zero-friction CLI and SDK onboarding.",
      },
    ];
  } else {
    // Default fallback (Healthcare / General Business)
    const base = mockAnalyses[0];
    swot = base.swot.map((item, idx) => ({ ...item, id: `${id}-swot-${idx}` }));
    competitors = base.competitors.map((comp, idx) => ({ ...comp, id: `${id}-comp-${idx}` }));
    sources = base.sources.map((src, idx) => ({ ...src, id: `${id}-src-${idx}` }));
    verdict = base.verdict ?? "Promising research wedge with actionable evidence metrics.";
  }

  // Focus Mode customization
  if (draft.focusMode === "competitors") {
    confidence = Math.min(95, confidence + 6);
    verdict = `Competitor Deep-Dive: High market density detected. Focus heavily on product feature differentiation against primary incumbents.`;
    swot.push({
      id: `${id}-focus-comp`,
      category: "opportunities",
      title: "Target competitor feature gap",
      detail: "Incumbents lack specialized API webhooks and lightweight self-serve onboarding.",
      evidenceLevel: "high",
    });
  } else if (draft.focusMode === "pricing") {
    confidence = Math.min(95, confidence + 4);
    verdict = `Pricing Strategy Focus: High potential for value-based pricing based on time saved and ROI metrics.`;
    swot.push({
      id: `${id}-focus-pricing`,
      category: "strengths",
      title: "High gross margin pricing potential",
      detail: "Willingness to pay benchmarks indicate strong $299-$999/mo price elasticity.",
      evidenceLevel: "high",
    });
  } else if (draft.focusMode === "compliance") {
    confidence = Math.min(95, confidence + 5);
    verdict = `Risk & Compliance Focus: Regulatory boundaries require SOC2 Type II, HIPAA audit logs, and encrypted key management before enterprise sales.`;
    swot.push({
      id: `${id}-focus-risk`,
      category: "threats",
      title: "Regulatory compliance barrier",
      detail: "Mandatory audit readiness reviews required by enterprise buyers before contract signature.",
      evidenceLevel: "high",
    });
  }

  // Attached files evidence enrichment
  if (draft.attachedFiles && draft.attachedFiles.length > 0) {
    confidence = Math.min(98, confidence + 4);
    sources.unshift({
      id: `${id}-src-user-deck`,
      title: `Parsed Attachment: ${draft.attachedFiles[0].name}`,
      publisher: "User Uploaded Pitch Deck",
      url: "#uploaded-document",
      year: 2026,
      type: "dataset",
      confidence: "high",
      snippet: `Extracted key insights and traction metrics from uploaded file (${draft.attachedFiles[0].size}).`,
      reliabilityRating: "Direct Pitch Deck (100%)",
    });
  }

  const summary = `Validation summary for ${draft.idea}. Target market: ${draft.market}.${draft.focusMode ? ` Focus Mode: ${draft.focusMode.toUpperCase()}.` : ""}${draft.attachedFiles?.length ? ` Analyzed ${draft.attachedFiles.length} uploaded deck document(s).` : ""} High evidence coverage across ${competitors.length} mapped competitors and ${sources.length} primary sources.`;

  return {
    id,
    title,
    idea: draft.idea,
    market: draft.market,
    status: "complete",
    createdAt: now,
    updatedAt: now,
    confidence,
    summary,
    verdict,
    swot,
    competitors,
    sources,
  };
}

function titleFromIdea(idea: string) {
  const compact = idea.trim().replace(/\s+/g, " ");
  if (!compact) return "Untitled validation";
  return compact.length > 54 ? `${compact.slice(0, 51)}...` : compact;
}


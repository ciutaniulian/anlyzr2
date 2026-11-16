import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { ValidationDossierView } from "./ValidationDossierView";
import type { BusinessProject } from "../../domain/project";
import { createReportShare } from "../../services/reportService";

vi.mock("../../services/reportService", () => ({
  createReportShare: vi.fn().mockResolvedValue({ token: "secure-token", expiresAt: "2026-10-09T00:00:00Z" }),
  revokeReportShares: vi.fn().mockResolvedValue(undefined),
}));

const mockProject: BusinessProject = {
  id: "proj-dossier-test",
  name: "DocuSeal AI",
  originalIdea: "Instant legal contract auditing for SMBs",
  targetCustomer: "SMB In-House Counsel",
  confidence: 82,
  decision: "build",
  recommendedDecision: "build",
  health: "strong",
  stage: "validation",
  synthetic: true,
  decisionProvenance: {
    verdictReason: "Exceeded 80% confidence threshold with 3 verified enterprise conversion proofs.",
    strongestSupport: "High conversion on landing page with upfront pricing.",
    strongestContradiction: "Minor security audit concern from European prospects.",
    biggestUnknown: "Long-term churn rate after 12 months.",
    nextRecommendedAction: "Initiate MVP architecture and core agent engine.",
  },
  currentHypothesis: {
    id: "hyp-1",
    projectId: "proj-dossier-test",
    category: "demand",
    statement: "SMB counsels will pay $299/mo for automated contract compliance checks",
    targetCustomer: "SMB In-House Counsel",
    status: "supported",
    confidence: 85,
    supportingEvidenceIds: ["ev-1", "ev-2"],
    contradictingEvidenceIds: [],
    relatedExperimentIds: ["exp-1"],
    unresolvedQuestion: "Does purchase require general counsel approval?",
  },
  hypotheses: [],
  evidenceStrength: [],
  validationRoute: {
    category: "b2b_saas",
    label: "B2B SaaS GTM",
    strategy: "outbound_and_landing",
    recommendedTests: ["Landing Page", "Cold Outbound"],
  },
  market: {
    description: "Legaltech market",
    maturity: "growing",
    trendDirection: "up",
    signals: [],
    risks: [],
    segmentAttractiveness: 80,
    unresolvedQuestions: [],
  },
  customer: {
    icp: "SMB Counsels",
    pains: ["Hours spent on manual contract redlines"],
    alternatives: ["Manual law firms", "Ironclad"],
    urgency: "high",
    buyer: "Head of Legal",
    user: "Legal Ops",
    willingnessToPay: "$299/month",
    buyingTriggers: ["Quarterly audit season"],
    objections: ["Data confidentiality"],
  },
  competitors: [],
  risks: [],
  economics: {
    pricingHypotheses: ["$299/month"],
    estimatedCac: "$450",
    estimatedLtv: "$3,600",
    grossMarginAssumption: "85%",
    paybackAssumption: "1.5 months",
    usageCost: "$12/month",
    willingnessToPaySignals: ["3 pre-orders collected"],
  },
  claims: [
    {
      id: "cl-1",
      projectId: "proj-dossier-test",
      text: "SMB counsels urgently need rapid contract clause validation",
      assumptionType: "customer_problem",
      confidence: 88,
      status: "verified",
      evidenceIds: ["ev-1"],
    },
  ],
  evidence: [
    {
      id: "ev-1",
      projectId: "proj-dossier-test",
      claimId: "cl-1",
      sourceId: "src-1",
      dimension: "demand",
      status: "verified",
      strength: "strong",
      summary: "Inbound waitlist signup with verified corporate domain: legal@acme.com",
      capturedAt: "2026-08-20T10:00:00Z",
    },
    {
      id: "ev-2",
      projectId: "proj-dossier-test",
      claimId: "cl-1",
      sourceId: "src-2",
      dimension: "willingness_to_pay",
      status: "synthetic",
      strength: "medium",
      summary: "Synthetic AI hypothesis: buyers will accept credit card billing without PO",
      capturedAt: "2026-08-15T10:00:00Z",
    },
    {
      id: "ev-3",
      projectId: "proj-dossier-test",
      claimId: "cl-1",
      sourceId: "src-3",
      dimension: "demand",
      status: "user_supplied",
      strength: "medium",
      summary: "Founder reported four pilot commitments",
      capturedAt: "2026-08-21T10:00:00Z",
    },
  ],
  sources: [],
  experiments: [
    {
      id: "exp-1",
      projectId: "proj-dossier-test",
      type: "landing_page",
      status: "complete",
      hypothesis: "Live pricing test on landing page",
      method: "Landing page waitlist",
      audience: "SMB In-House Counsel",
      expectedOutcome: ">5% conversion",
      metrics: [],
      evidenceGenerated: ["ev-1"],
    },
  ],
  landingPages: [
    {
      id: "lp-1",
      projectId: "proj-dossier-test",
      slug: "docuseal-audit",
      state: "published",
      hypothesis: "DocuSeal review automation",
      audience: "SMB In-House Counsel",
      headline: "Cut Contract Review Time by 80%",
      subheadline: "AI-powered compliance audits for fast-moving legal teams",
      valueProposition: "Automated contract audits",
      cta: "Join waitlist",
      trustElements: [],
      pricingSignal: "$299/mo",
      visitorCount: 340,
      signupCount: 28,
      ctaClickCount: 42,
    },
  ],
  prospects: [],
  outreachMessages: [],
  campaigns: [],
  replyInsights: [
    { id: "ri-1", label: "interview_accepted", count: 4, evidenceId: "ev-1" },
  ],
  metrics: [],
  branches: [],
  marketingIterations: [],
  timeline: [],
  updatedAt: "2026-08-20T10:00:00Z",
};

describe("ValidationDossierView", () => {
  it("creates a pivot draft from the verdict action instead of only navigating", () => {
    const createDraft = vi.fn().mockResolvedValue(undefined);
    const navigate = vi.fn();
    render(<ValidationDossierView project={{ ...mockProject, decision: "pivot", recommendedDecision: "pivot" }} onNavigate={navigate} onCreatePivotBranch={createDraft} />);
    fireEvent.click(screen.getByRole("button", { name: /Create draft pivot branch/i }));
    expect(createDraft).toHaveBeenCalledOnce();
    expect(navigate).not.toHaveBeenCalled();
  });

  it("renders decision record, certainty score, and BUILD verdict", () => {
    render(<ValidationDossierView project={mockProject} />);

    expect(screen.getByText("DocuSeal AI")).toBeInTheDocument();
    expect(screen.getByText("Instant legal contract auditing for SMBs")).toBeInTheDocument();
    expect(screen.getByText("82%")).toBeInTheDocument();
    expect(screen.getByText("DECISION: BUILD")).toBeInTheDocument();
    expect(screen.getByText(/Exceeded 80% confidence threshold/i)).toBeInTheDocument();
  });

  it("does not invent board conclusions when no completed result exists", () => {
    render(<ValidationDossierView project={mockProject} />);

    expect(screen.getByText("No completed board conclusion has been recorded.")).toBeInTheDocument();
    expect(screen.queryByText(/Cryptographic Audit Trail Validated/)).not.toBeInTheDocument();
  });

  it("segregates verified empirical proof from synthetic AI hypotheses", () => {
    render(<ValidationDossierView project={mockProject} />);

    // Empirical proof
    expect(screen.getByText("Inbound waitlist signup with verified corporate domain: legal@acme.com")).toBeInTheDocument();
    expect(screen.getByText("VERIFIED PROOF")).toBeInTheDocument();

    // Synthetic hypothesis
    expect(screen.getByText("Synthetic AI hypothesis: buyers will accept credit card billing without PO")).toBeInTheDocument();
    expect(screen.getByText("AI HYPOTHESIS")).toBeInTheDocument();
    expect(screen.getByText(/Founder reported four pilot commitments/)).toBeInTheDocument();
    expect(screen.getByText("User supplied")).toBeInTheDocument();
  });

  it("displays landing page conversion metrics", () => {
    render(<ValidationDossierView project={mockProject} />);

    expect(screen.getAllByText("340").length).toBeGreaterThanOrEqual(1); // visitors
    expect(screen.getAllByText("28").length).toBeGreaterThanOrEqual(1); // qualified signups
    expect(screen.getAllByText("8.2%").length).toBeGreaterThanOrEqual(1); // conversion rate
    expect(screen.getByText("/v/docuseal-audit")).toBeInTheDocument();
  });

  it("handles Share Report link copying", async () => {
    const notifySpy = vi.fn();
    // mock clipboard
    Object.assign(navigator, {
      clipboard: {
        writeText: vi.fn().mockResolvedValue(undefined),
      },
    });

    render(<ValidationDossierView project={mockProject} onNotice={notifySpy} />);

    const shareBtn = screen.getByRole("button", { name: /Share Report/i });
    fireEvent.click(shareBtn);
    expect(screen.getByRole("dialog", { name: "Share report snapshot" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Create and copy snapshot link" }));
    await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalledWith(expect.stringContaining("/shared-report#token=secure-token")));
    expect(createReportShare).toHaveBeenCalledWith("proj-dossier-test");
  });

  it("generates and copies share link immediately via 1-click Quick Copy Share Link", async () => {
    const notifySpy = vi.fn();
    Object.assign(navigator, {
      clipboard: {
        writeText: vi.fn().mockResolvedValue(undefined),
      },
    });

    render(<ValidationDossierView project={mockProject} onNotice={notifySpy} />);

    const quickBtn = screen.getByRole("button", { name: /Quick Copy Share Link/i });
    expect(quickBtn).toBeInTheDocument();
    fireEvent.click(quickBtn);

    await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalledWith(expect.stringContaining("/shared-report#token=secure-token")));
    expect(createReportShare).toHaveBeenCalledWith("proj-dossier-test");
    expect(notifySpy).toHaveBeenCalledWith(expect.stringContaining("Snapshot link copied to clipboard"));
  });

  it("does not describe exploratory research as a founder stop decision", () => {
    render(<ValidationDossierView project={{ ...mockProject, decision: "research_more", recommendedDecision: "research_more", decisionProvenance: undefined }} />);
    expect(screen.getByText(/Validation is still in progress/)).toBeInTheDocument();
    expect(screen.queryByText(/The founder recorded a stop decision/)).not.toBeInTheDocument();
  });
});

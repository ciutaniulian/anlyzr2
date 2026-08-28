import { CheckCircle2, Edit3, Eye, FileText, MailCheck, MessageSquare, Plus, RefreshCw, Send, Sparkles } from "lucide-react";
import { useState } from "react";
import type { BusinessProject } from "../../domain/project";
import type { BusinessCategory } from "../../domain/demand";
import type { ValidationLandingPage } from "../../domain/experiment";
import type {
  CreateExperimentPayload,
  LandingMetricsPayload,
  RecordExperimentPayload,
  ReplyPayload,
} from "../../services/contracts";
import { Modal } from "../../components/ui/Modal";
import { FilterBar } from "../../components/ui/FilterBar";
import { InfoTooltip } from "../../components/ui/InfoTooltip";
import { LandingPagePreviewFrame } from "./components/LandingPagePreviewFrame";
import { RecordLandingPageMetricsModal } from "./components/RecordLandingPageMetricsModal";
import { CreateExperimentModal } from "./components/CreateExperimentModal";
import { EditIcpModal } from "./components/EditIcpModal";
import type { IcpProfile } from "../../domain/demand";

interface ValidationViewProps {
  project: BusinessProject;
  isWorking: boolean;
  onApproveCampaign: (projectId: string, campaignId: string) => Promise<BusinessProject>;
  onRecordCampaignReplies?: (projectId: string, campaignId: string, replies: ReplyPayload[]) => Promise<BusinessProject>;
  onUpdateLandingPage?: (projectId: string, pageId: string, updates: Partial<ValidationLandingPage>) => Promise<BusinessProject>;
  onRecordLandingPageMetrics?: (projectId: string, pageId: string, metrics: LandingMetricsPayload) => Promise<BusinessProject>;
  onRecordExperimentResult?: (projectId: string, experimentId: string, payload: RecordExperimentPayload) => Promise<BusinessProject>;
  onCreateExperiment?: (projectId: string, payload: CreateExperimentPayload) => Promise<BusinessProject>;
  onUpdateIcp?: (projectId: string, updates: Partial<IcpProfile>) => Promise<BusinessProject>;
  onUpdateValidationCategory?: (projectId: string, category: BusinessCategory) => Promise<BusinessProject>;
  onNotice: (message: string) => void;
}

type ValidationTab = "all" | "prospects" | "outreach" | "replies" | "landing_pages" | "experiments";

export function ValidationView({
  project,
  isWorking,
  onApproveCampaign,
  onRecordCampaignReplies,
  onUpdateLandingPage,
  onRecordLandingPageMetrics,
  onRecordExperimentResult,
  onCreateExperiment,
  onUpdateIcp,
  onUpdateValidationCategory,
  onNotice,
}: ValidationViewProps) {

  const [activeTab, setActiveTab] = useState<ValidationTab>("all");
  const [selectedCategory, setSelectedCategory] = useState<BusinessCategory>(project.validationRoute.category);
  const [selectedProspectState, setSelectedProspectState] = useState<string>("all");
  const [prospectSearch, setProspectSearch] = useState("");
  const [previewMessageModal, setPreviewMessageModal] = useState<{ open: boolean; subject: string; body: string; company: string } | null>(null);

  // Modals state
  const [ingestReplyModal, setIngestReplyModal] = useState<{ campaignId: string } | null>(null);
  const [replyLabelSelect, setReplyLabelSelect] = useState<ReplyPayload["label"]>("interview_accepted");
  const [replyQuoteText, setReplyQuoteText] = useState("");

  const [recordLpMetricsModal, setRecordLpMetricsModal] = useState<{ pageId: string } | null>(null);

  const [isCreateExpOpen, setIsCreateExpOpen] = useState(false);
  const [isEditIcpOpen, setIsEditIcpOpen] = useState(false);

  const [recordExpResultModal, setRecordExpResultModal] = useState<{ experimentId: string; hypothesis: string } | null>(null);
  const [expOutcomeInput, setExpOutcomeInput] = useState("");
  const [expInterpretationInput, setExpInterpretationInput] = useState("");


  // Landing page editing state
  const firstPage = project.landingPages[0];
  const isB2B = project.validationRoute.category.startsWith("b2b");
  const defaultCta: ValidationLandingPage["cta"] = isB2B ? "Request pilot" : "Join waitlist";
  const defaultPricing = isB2B ? "$490/mo per team" : "$9.99/mo at launch";

  const [editingHeadline, setEditingHeadline] = useState(
    firstPage?.headline || `Validate ${project.name}: Painless workflow for ${project.targetCustomer}`
  );
  const [editingSubheadline, setEditingSubheadline] = useState(
    firstPage?.subheadline || `Designed for ${project.targetCustomer}. ${project.currentHypothesis.statement}`
  );
  const [editingAudience, setEditingAudience] = useState(firstPage?.audience || project.targetCustomer);
  const [editingValueProp, setEditingValueProp] = useState(
    firstPage?.valueProposition || "Eliminate manual overhead. Fast setup. Proven ROI for early adopters."
  );
  const [editingCta, setEditingCta] = useState<ValidationLandingPage["cta"]>(firstPage?.cta || defaultCta);
  const [editingPricingSignal, setEditingPricingSignal] = useState(firstPage?.pricingSignal || defaultPricing);
  const [editingTrustText, setEditingTrustText] = useState(
    firstPage?.trustDisclaimerText || "Analyzr Concept Validation: Evaluating early market interest prior to release."
  );
  const [editingSuccessCriteria, setEditingSuccessCriteria] = useState(
    firstPage?.successCriteria || "≥ 5.0% signup conversion rate from 100+ visitors"
  );

  // Builder Agent & Context Window Chat state
  const [chatInput, setChatInput] = useState("");
  const [isAgentReplying, setIsAgentReplying] = useState(false);
  const [chatMessages, setChatMessages] = useState<Array<{ sender: "user" | "agent"; text: string }>>([
    {
      sender: "agent",
      text: `Hi! I'm your Landing Page Builder Agent. I've loaded your context from hypothesis: "${project.currentHypothesis.statement}". Tell me what to build or refine!`,
    },
  ]);

  async function handleSendChatMessage(customText?: string) {
    const textToSend = (customText !== undefined ? customText : chatInput).trim();
    if (!textToSend || isAgentReplying) return;

    setChatMessages((prev) => [...prev, { sender: "user", text: textToSend }]);
    setChatInput("");
    setIsAgentReplying(true);

    await new Promise((r) => setTimeout(r, 600));

    const pLower = textToSend.toLowerCase();
    const isB2B = project.validationRoute.category.startsWith("b2b");
    let agentReply = "";

    if (pLower.includes("enterprise") || pLower.includes("security") || pLower.includes("pilot")) {
      setEditingHeadline(`Enterprise-Grade ${project.name} for ${editingAudience}`);
      setEditingSubheadline(`SOC2 compliant, high-reliability platform for ${editingAudience}. ${project.currentHypothesis.statement}`);
      setEditingCta("Request pilot");
      setEditingPricingSignal("$990/mo billed annually");
      setEditingValueProp("Guaranteed SLAs. Zero manual overhead. Dedicated onboarding & SAML SSO.");
      agentReply = `Updated headline to Enterprise-Grade, CTA to 'Request pilot', and pricing signal to '$990/mo billed annually'. Live preview updated!`;
    } else if (pLower.includes("developer") || pLower.includes("api") || pLower.includes("saas")) {
      setEditingHeadline(`${project.name}: Developer-First Platform for ${editingAudience}`);
      setEditingSubheadline(`Build, test, and validate with typed SDKs. ${project.currentHypothesis.statement}`);
      setEditingCta("Get early access");
      setEditingPricingSignal("Free during public beta / $29/mo after");
      setEditingValueProp("1-line integration. Lightning fast setup. Built for modern developer stacks.");
      agentReply = `Updated positioning to Developer-First SaaS with 1-line integration bullet points and 'Get early access' CTA.`;
    } else if (pLower.includes("waitlist") || pLower.includes("consumer") || pLower.includes("b2c")) {
      setEditingHeadline(`${project.name}: The Smart Way for ${editingAudience}`);
      setEditingSubheadline(`Join early adopters transforming how ${editingAudience} work. ${project.currentHypothesis.statement}`);
      setEditingCta("Join waitlist");
      setEditingPricingSignal("$9.99/mo at launch");
      setEditingValueProp("Save 5+ hours weekly. Instant access. Exclusive founder perks for waitlist members.");
      agentReply = `Re-positioned landing page for consumer waitlist with '$9.99/mo at launch' pricing signal.`;
    } else {
      setEditingHeadline(`Validate ${project.name}: Painless Workflow for ${editingAudience}`);
      setEditingSubheadline(`Designed specifically for ${editingAudience}. ${project.currentHypothesis.statement}`);
      setEditingCta(isB2B ? "Request pilot" : "Join waitlist");
      setEditingPricingSignal(isB2B ? "$490/mo per team" : "$9.99/mo at launch");
      setEditingValueProp(`Refined headline & value proposition based on: "${textToSend}"`);
      agentReply = `Applied your directive: "${textToSend}". Landing page preview updated!`;
    }

    setChatMessages((prev) => [...prev, { sender: "agent", text: agentReply }]);
    setIsAgentReplying(false);
    onNotice("Builder Agent updated landing page preview.");
  }


  // Filter prospects
  const filteredProspects = project.prospects.filter((p) => {
    const matchesState = selectedProspectState === "all" || p.state === selectedProspectState;
    const matchesSearch =
      prospectSearch.trim() === "" ||
      p.company.toLowerCase().includes(prospectSearch.toLowerCase()) ||
      p.reasonForFit.toLowerCase().includes(prospectSearch.toLowerCase());
    return matchesState && matchesSearch;
  });

  const categories: Array<{ id: BusinessCategory; label: string }> = [
    { id: "b2b_saas", label: "B2B SaaS" },
    { id: "b2b_service", label: "B2B Service" },
    { id: "b2c_application", label: "B2C Application" },
    { id: "marketplace", label: "Marketplace" },
    { id: "local_business", label: "Local Business" },
    { id: "ecommerce", label: "E-Commerce" },
    { id: "developer_tool", label: "Developer Tool" },
    { id: "creator_product", label: "Creator Product" },
  ];

  return (
    <div className="workspace-stack">
      {/* Sub-navigation Filter Bar */}
      <nav className="tab-bar" style={{ background: "var(--surface)", padding: "4px", borderRadius: "8px" }}>
        <button
          type="button"
          className={activeTab === "all" ? "is-active" : ""}
          onClick={() => setActiveTab("all")}
        >
          Overview
        </button>
        <button
          type="button"
          className={activeTab === "prospects" ? "is-active" : ""}
          onClick={() => setActiveTab("prospects")}
        >
          Prospects ({project.prospects.length})
        </button>
        <button
          type="button"
          className={activeTab === "outreach" ? "is-active" : ""}
          onClick={() => setActiveTab("outreach")}
        >
          Outreach ({project.campaigns.length})
        </button>
        <button
          type="button"
          className={activeTab === "replies" ? "is-active" : ""}
          onClick={() => setActiveTab("replies")}
        >
          Replies ({project.replyInsights.length})
        </button>
        <button
          type="button"
          className={activeTab === "landing_pages" ? "is-active" : ""}
          onClick={() => setActiveTab("landing_pages")}
        >
          Pages ({project.landingPages.length})
        </button>
        <button
          type="button"
          className={activeTab === "experiments" ? "is-active" : ""}
          onClick={() => setActiveTab("experiments")}
        >
          Experiments ({project.experiments.length})
        </button>
      </nav>

      {/* 1. VALIDATION STRATEGY BAND */}
      {(activeTab === "all" || activeTab === "prospects") && (
        <section className="split-band">
          <div>
            <h2 style={{ display: "inline-flex", alignItems: "center" }}>
              Strategy
              <InfoTooltip title="Validation Strategy" content="Recommended validation strategy derived from business category, risk factors, and target audience fit." />
            </h2>
            <p>{project.validationRoute.strategy}</p>
            <div className="chip-row" style={{ marginTop: "12px" }}>
              {project.validationRoute.recommendedTests.map((test) => (
                <span key={test} className="chip">{test}</span>
              ))}
            </div>
          </div>
          <span className="status status-promising">{project.validationRoute.label}</span>
        </section>
      )}

      {/* CATEGORY SELECTOR */}
      {activeTab === "all" && (
        <section className="panel">
          <header className="panel-header">
            <h2>Business Category</h2>
          <span>Based on category</span>
          </header>
          <div style={{ padding: "16px 20px" }}>
            <div className="chip-row" style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginBottom: "16px" }}>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  className={selectedCategory === cat.id ? "chip is-active" : "chip"}
                  onClick={() => {
                    setSelectedCategory(cat.id);
                    if (onUpdateValidationCategory) {
                      void onUpdateValidationCategory(project.id, cat.id).then(() =>
                        onNotice("Business category updated.")
                      );
                    }
                  }}
                  style={{
                    padding: "6px 14px",
                    borderRadius: "16px",
                    fontSize: "13px",
                    border: "1px solid var(--line)",
                    background: selectedCategory === cat.id ? "var(--accent, #3b82f6)" : "transparent",
                    color: selectedCategory === cat.id ? "#fff" : "var(--ink)",
                    cursor: "pointer",
                  }}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="summary-grid compact">
              <div className="metric">
                <span>Best test</span>
                <strong>{selectedCategory.startsWith("b2b") ? "Outreach & Interview" : "Landing Page & Waitlist"}</strong>
              </div>
              <div className="metric">
                <span>Signal</span>
                <strong>{selectedCategory.startsWith("b2b") ? "High (Direct Feedback)" : "Medium (Conversion Rate)"}</strong>
              </div>
              <div className="metric">
                <span>Cost</span>
                <strong>$0 (Estimated)</strong>
              </div>
              <div className="metric">
                <span>Effort</span>
                <strong>{selectedCategory.startsWith("b2b") ? "1-2 days" : "Half day"}</strong>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 2. PROSPECTS & ICP */}
      {(activeTab === "all" || activeTab === "prospects") && (
        <>
          {project.icp && (
            <section className="panel">
              <header className="panel-header">
                <div>
                  <h2>Target customer</h2>
                  <span>ICP criteria</span>
                </div>
                {onUpdateIcp && (
                  <button
                    type="button"
                    style={{ fontSize: "12px", padding: "4px 10px" }}
                    onClick={() => setIsEditIcpOpen(true)}
                  >
                    <Edit3 size={12} style={{ marginRight: "4px" }} /> Edit ICP
                  </button>
                )}
              </header>
              <div className="icp-grid">
                <div className="metric">
                  <span>Company Size</span>
                  <strong>{project.icp.companySize}</strong>
                </div>
                <div className="metric">
                  <span>Geography</span>
                  <strong>{project.icp.geography}</strong>
                </div>
                <div className="metric">
                  <span>Buyer Role</span>
                  <strong>{project.icp.buyerRole}</strong>
                </div>
                <div className="metric">
                  <span>Revenue</span>
                  <strong>{project.icp.revenueRange}</strong>
                </div>
              </div>
              <p className="panel-copy" style={{ padding: "0 20px 16px 20px" }}>
                  <strong>Pain:</strong> {project.icp.likelyPain}
              </p>
            </section>
          )}

          {project.prospects.length > 0 && (
            <section className="panel">
              <header className="panel-header">
                <h2>Prospects</h2>
                <span>{project.prospects.length} total</span>
              </header>


              <div style={{ padding: "16px 20px 0 20px" }}>
                <FilterBar
                  searchQuery={prospectSearch}
                  onSearchChange={setProspectSearch}
                  activeFilter={selectedProspectState}
                  filterOptions={[
                    { id: "all", label: "All", count: project.prospects.length },
                    { id: "needs_review", label: "Needs Review", count: project.prospects.filter((p) => p.state === "needs_review").length },
                    { id: "approved", label: "Approved", count: project.prospects.filter((p) => p.state === "approved").length },
                    { id: "rejected", label: "Rejected", count: project.prospects.filter((p) => p.state === "rejected").length },
                  ]}
                  onFilterChange={setSelectedProspectState}
                  searchPlaceholder="Search prospects..."
                />
              </div>

              <div className="project-table" style={{ padding: "0 20px 20px 20px" }}>
                {filteredProspects.map((prospect) => (
                  <div className="project-row static" key={prospect.id} style={{ display: "grid", gridTemplateColumns: "1fr auto auto auto", gap: "16px", alignItems: "center" }}>
                    <div>
                      <strong>{prospect.company}</strong>
                      <span>{prospect.reasonForFit} · Buyer: {prospect.suggestedBuyer}</span>
                    </div>
                    <span className={`status status-${prospect.state === "rejected" ? "weak" : prospect.state === "needs_review" ? "unknown" : "promising"}`}>
                      {prospect.state.replaceAll("_", " ")}
                    </span>
                    <span className="num">{prospect.fitScore} fit</span>
                    <button
                      type="button"
                      style={{ padding: "4px 8px", fontSize: "12px" }}
                      onClick={() =>
                        setPreviewMessageModal({
                          open: true,
                          company: prospect.company,
                          subject: `Exploring ${project.name} validation for ${prospect.company}`,
                          body: `Hi ${prospect.suggestedBuyer},\n\nWe are currently validating a new platform focused on "${project.currentHypothesis.statement}".\n\nWould you be open to a 10-minute feedback conversation on how ${prospect.company} handles this today?`,
                        })
                      }
                    >
                      <Eye size={12} /> Message
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {/* 3. OUTREACH WORKFLOW */}
      {(activeTab === "all" || activeTab === "outreach") && (
        <div className="workspace-stack">
          {project.campaigns.map((campaign) => (
            <section className="panel" key={campaign.id}>
              <header className="panel-header">
                <h2>Outreach batch</h2>
                <span className="status status-promising">{campaign.status}</span>
              </header>
              <div className="campaign-grid">
                <div>
                  <strong>{campaign.name}</strong>
                  <p style={{ margin: "6px 0", fontSize: "13px" }}>{campaign.valueProposition}</p>
                  <small style={{ color: "var(--muted)" }}>Ask: {campaign.ask}</small>
                </div>
                <div className="review-columns">
                  <div className="metric">
                    <span>Ready</span>
                    <strong>{campaign.readyProspectIds.length}</strong>
                  </div>
                  <div className="metric">
                    <span>Needs Review</span>
                    <strong>{campaign.needsReviewProspectIds.length}</strong>
                  </div>
                  <div className="metric">
                    <span>Rejected</span>
                    <strong>{campaign.rejectedProspectIds.length}</strong>
                  </div>
                </div>
              </div>
              <div style={{ display: "flex", gap: "12px", marginTop: "16px", flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="primary-action"
                  disabled={isWorking || campaign.status === "approved"}
                  onClick={() =>
                    void onApproveCampaign(project.id, campaign.id).then(() =>
                      onNotice("Mock batch approved. Prospects transitioned to contacted.")
                    )
                  }
                >
                  <MailCheck size={16} /> {campaign.status === "approved" ? "Batch approved" : "Approve ready batch"}
                </button>
                {onRecordCampaignReplies && (
                  <button
                    type="button"
                    disabled={isWorking}
                    onClick={() => setIngestReplyModal({ campaignId: campaign.id })}
                  >
                    <MessageSquare size={16} /> Record replies
                  </button>
                )}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* 4. REPLY INSIGHTS */}
      {(activeTab === "all" || activeTab === "replies") && (
        <div className="workspace-stack">
          <section className="panel">
            <header className="panel-header">
              <h2>Reply signals</h2>
              <span>Responses</span>
            </header>
            <div className="summary-grid compact" style={{ padding: "16px 20px" }}>
              {project.replyInsights.length === 0 && (
                <p className="empty-inline">No replies yet. Approve outreach or record responses.</p>
              )}
              {project.replyInsights.map((reply) => (
                <div key={reply.id} className="metric">
                  <span style={{ textTransform: "capitalize" }}>{reply.label.replaceAll("_", " ")}</span>
                  <strong>{reply.count}</strong>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* 5. LANDING PAGE VALIDATION EXPERIMENT */}
      {(activeTab === "all" || activeTab === "landing_pages") && (() => {
        const page: ValidationLandingPage = firstPage || {
          id: `lp-${project.id}`,
          projectId: project.id,
          hypothesisId: project.currentHypothesis.id,
          hypothesis: project.currentHypothesis.statement,
          audience: editingAudience,
          headline: editingHeadline,
          subheadline: editingSubheadline,
          valueProposition: editingValueProp,
          cta: editingCta,
          trustElements: ["Mock validation notice"],
          trustDisclaimerText: editingTrustText,
          pricingSignal: editingPricingSignal,
          successCriteria: editingSuccessCriteria,
          state: "preview",
        };

        const pageStateLabel =
          page.state === "published_mock" ? "Ready / Published Mock" :
          page.state === "complete" ? "Completed (Evidence Logged)" :
          page.state === "draft" ? "Draft Spec" : "Editable Preview";

        return (
          <div className="workspace-stack">
            <section className="panel">
              <header className="panel-header">
                <div>
                  <h2 style={{ display: "inline-flex", alignItems: "center" }}>
                    Landing page test
                    <InfoTooltip
                      title="Landing page test"
                      content="A validation channel experiment designed to present your hypothesis, collect market signals, and feed evidence into the ledger."
                    />
                  </h2>
                  <span style={{ fontSize: "12px", color: "var(--muted)", display: "block", marginTop: "2px" }}>
                    Hypothesis: "{project.currentHypothesis.statement}"
                  </span>
                </div>
                <span className={`status status-${page.state === "complete" ? "strong" : page.state === "published_mock" ? "promising" : "unknown"}`}>
                  {pageStateLabel}
                </span>
              </header>

              <div style={{ padding: "16px 20px" }}>
                {/* Linear Flow Lifecycle Progress Indicator */}
                <div style={{ display: "flex", gap: "8px", marginBottom: "20px", background: "var(--surface-muted, rgba(255,255,255,0.02))", padding: "10px 14px", borderRadius: "8px", border: "1px solid var(--line)" }}>
                  <span style={{ fontSize: "12px", fontWeight: page.state === "draft" ? 700 : 400, color: page.state === "draft" ? "var(--accent)" : "var(--muted)" }}>
                    Spec
                  </span>
                  <span style={{ fontSize: "12px", color: "var(--muted)" }}>/</span>
                  <span style={{ fontSize: "12px", fontWeight: page.state === "preview" ? 700 : 400, color: page.state === "preview" ? "var(--accent)" : "var(--muted)" }}>
                    Preview
                  </span>
                  <span style={{ fontSize: "12px", color: "var(--muted)" }}>/</span>
                  <span style={{ fontSize: "12px", fontWeight: page.state === "published_mock" ? 700 : 400, color: page.state === "published_mock" ? "var(--accent)" : "var(--muted)" }}>
                    Ready
                  </span>
                  <span style={{ fontSize: "12px", color: "var(--muted)" }}>/</span>
                  <span style={{ fontSize: "12px", fontWeight: page.state === "complete" ? 700 : 400, color: page.state === "complete" ? "var(--accent)" : "var(--muted)" }}>
                    Results
                  </span>
                </div>

                {/* Main Split View: Left Context Window + Chat, Right Live Interactive Preview */}
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(340px, 100%), 1fr))", gap: "20px" }}>
                  {/* Left Column: Context Window Card & Chat Thread */}
                  <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                    {/* Active Context Window Card */}
                    <div
                      style={{
                        padding: "12px 16px",
                        borderRadius: "12px",
                        background: "var(--surface)",
                        border: "1px solid var(--line)",
                        fontSize: "12.5px",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "6px" }}>
                        <strong style={{ fontSize: "13px", color: "var(--ink)", display: "inline-flex", alignItems: "center", gap: "6px" }}>
                          <Sparkles size={14} style={{ color: "var(--accent)" }} /> Context Window
                        </strong>
                        <span className="chip" style={{ fontSize: "11px" }}>Active Project</span>
                      </div>
                      <p style={{ margin: "0 0 4px 0", color: "var(--muted)", fontStyle: "italic", fontSize: "12px" }}>
                        "{project.currentHypothesis.statement}"
                      </p>
                      <div style={{ display: "flex", gap: "12px", fontSize: "11.5px", color: "var(--faint)", paddingTop: "4px" }}>
                        <span>Target: <strong style={{ color: "var(--ink)" }}>{editingAudience}</strong></span>
                        <span>CTA: <strong style={{ color: "var(--accent)" }}>{editingCta}</strong></span>
                      </div>
                    </div>

                    {/* Agent Chat Container */}
                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        height: "360px",
                        background: "var(--surface)",
                        borderRadius: "14px",
                        border: "1px solid var(--line)",
                        overflow: "hidden",
                        boxShadow: "0 4px 16px rgba(0,0,0,0.03)",
                      }}
                    >
                      {/* Chat Messages Area */}
                      <div style={{ flex: 1, padding: "14px", overflowY: "auto", display: "flex", flexDirection: "column", gap: "10px" }}>
                        {chatMessages.map((msg, index) => (
                          <div
                            key={index}
                            style={{
                              display: "flex",
                              justifyContent: msg.sender === "user" ? "flex-end" : "flex-start",
                            }}
                          >
                            <div
                              style={{
                                maxWidth: "85%",
                                padding: "8px 12px",
                                borderRadius: "12px",
                                fontSize: "12.5px",
                                lineHeight: "1.45",
                                background: msg.sender === "user" ? "#0071e3" : "var(--surface-subtle)",
                                color: msg.sender === "user" ? "#ffffff" : "var(--ink)",
                                border: msg.sender === "user" ? "none" : "1px solid var(--line)",
                              }}
                            >
                              {msg.text}
                            </div>
                          </div>
                        ))}

                        {isAgentReplying && (
                          <div style={{ display: "flex", justifyContent: "flex-start" }}>
                            <div
                              style={{
                                padding: "6px 12px",
                                borderRadius: "12px",
                                background: "var(--surface-subtle)",
                                fontSize: "12px",
                                color: "var(--muted)",
                                display: "inline-flex",
                                alignItems: "center",
                                gap: "6px",
                              }}
                            >
                              <RefreshCw size={12} className="spin" /> Agent building landing page...
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Chat Input Bar */}
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void handleSendChatMessage();
                        }}
                        style={{
                          padding: "10px 12px",
                          borderTop: "1px solid var(--line)",
                          background: "var(--surface-solid)",
                          display: "flex",
                          gap: "8px",
                        }}
                      >
                        <input
                          type="text"
                          placeholder="Chat with builder agent (e.g. 'Make it enterprise B2B', 'Focus on free tier')..."
                          value={chatInput}
                          onChange={(e) => setChatInput(e.target.value)}
                          disabled={isAgentReplying}
                          style={{
                            flex: 1,
                            minHeight: "36px",
                            padding: "0 12px",
                            fontSize: "13px",
                            borderRadius: "980px",
                            border: "1px solid var(--line)",
                          }}
                        />
                        <button
                          type="submit"
                          className="primary-action"
                          disabled={isAgentReplying || !chatInput.trim()}
                          style={{ minHeight: "36px", padding: "0 14px", borderRadius: "980px" }}
                        >
                          <Send size={13} />
                        </button>
                      </form>
                    </div>

                    {/* Action Bar */}
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}>
                      <button
                        type="button"
                        onClick={async () => {
                          if (onUpdateLandingPage && page.id) {
                            await onUpdateLandingPage(project.id, page.id, {
                              headline: editingHeadline,
                              subheadline: editingSubheadline,
                              audience: editingAudience,
                              valueProposition: editingValueProp,
                              cta: editingCta,
                              pricingSignal: editingPricingSignal,
                              trustDisclaimerText: editingTrustText,
                              successCriteria: editingSuccessCriteria,
                            });
                          }
                          onNotice("Saved landing page spec changes.");
                        }}
                      >
                        <FileText size={14} style={{ marginRight: "4px" }} /> Save spec
                      </button>

                      <button
                        type="button"
                        onClick={async () => {
                          if (onUpdateLandingPage && page.id) {
                            await onUpdateLandingPage(project.id, page.id, {
                              headline: editingHeadline,
                              subheadline: editingSubheadline,
                              audience: editingAudience,
                              valueProposition: editingValueProp,
                              cta: editingCta,
                              pricingSignal: editingPricingSignal,
                              trustDisclaimerText: editingTrustText,
                              successCriteria: editingSuccessCriteria,
                              state: "published_mock",
                            });
                          }
                          void navigator.clipboard?.writeText(`https://validation.analyzr.app/mock/${project.id}/${page.id}`);
                          onNotice("Marked ready! Mock campaign link copied to clipboard.");
                        }}
                      >
                        <Send size={14} style={{ marginRight: "4px" }} /> Mark ready
                      </button>

                      <button
                        type="button"
                        className="primary-action"
                        onClick={() => setRecordLpMetricsModal({ pageId: page.id })}
                      >
                        <Sparkles size={14} style={{ marginRight: "4px" }} /> Record results
                      </button>
                    </div>
                  </div>

                  {/* Right Column: Interactive Live Preview Frame */}
                  <div>
                    <LandingPagePreviewFrame
                      page={{
                        ...page,
                        headline: editingHeadline,
                        subheadline: editingSubheadline,
                        audience: editingAudience,
                        valueProposition: editingValueProp,
                        cta: editingCta,
                        pricingSignal: editingPricingSignal,
                        trustDisclaimerText: editingTrustText,
                        successCriteria: editingSuccessCriteria,
                      }}
                      targetCustomer={project.targetCustomer}
                    />
                  </div>
                </div>
              </div>
            </section>
          </div>
        );
      })()}


      {/* 6. EXPERIMENTS WORKSPACE */}
      {(activeTab === "all" || activeTab === "experiments") && (
        <div className="workspace-stack">
          <section className="panel">
            <header className="panel-header">
              <div>
                <h2>Experiments</h2>
                <span>{project.experiments.length} experiments</span>
              </div>
              {onCreateExperiment && (
                <button
                  type="button"
                  className="primary-action"
                  style={{ fontSize: "12px", padding: "6px 12px" }}
                  onClick={() => setIsCreateExpOpen(true)}
                >
                  <Plus size={14} style={{ marginRight: "4px" }} /> New experiment
                </button>
              )}
            </header>
            <div className="card-list" style={{ padding: "16px 20px" }}>
              {project.experiments.map((exp) => (
                <article className="data-card" key={exp.id}>
                  <div className="row-between">
                    <strong>{exp.type.replaceAll("_", " ").toUpperCase()}</strong>
                    <span className={`status status-${exp.status === "complete" ? "strong" : "promising"}`}>{exp.status}</span>
                  </div>
                  <p style={{ fontSize: "13px", margin: "6px 0" }}><strong>Hypothesis:</strong> {exp.hypothesis}</p>
                  <p style={{ fontSize: "13px", margin: "4px 0", color: "var(--muted)" }}><strong>Method:</strong> {exp.method}</p>
                  <div className="summary-grid compact" style={{ marginTop: "10px" }}>
                    <div className="metric">
                      <span>Target</span>
                      <strong>{exp.expectedOutcome}</strong>
                    </div>
                    <div className="metric">
                      <span>Status</span>
                      <strong style={{ textTransform: "capitalize" }}>{exp.status}</strong>
                    </div>
                  </div>
                  {exp.actualOutcome && (
                    <p style={{ fontSize: "12px", color: "var(--ink)", margin: "8px 0 0 0" }}>
                      <strong>Actual Result:</strong> {exp.actualOutcome}
                    </p>
                  )}
                  {onRecordExperimentResult && exp.status !== "complete" && (
                    <button
                      type="button"
                      className="primary-action"
                      style={{ marginTop: "12px", fontSize: "12px" }}
                      onClick={() =>
                        setRecordExpResultModal({
                          experimentId: exp.id,
                          hypothesis: exp.hypothesis,
                        })
                      }
                    >
                      <CheckCircle2 size={14} /> Record outcome
                    </button>
                  )}
                </article>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* Message Preview Modal */}
      {previewMessageModal && (
        <Modal
          isOpen={previewMessageModal.open}
          title={`Message preview - ${previewMessageModal.company}`}
          onClose={() => setPreviewMessageModal(null)}
        >
          <div className="form-grid">
            <label>
              <span>Subject</span>
              <input value={previewMessageModal.subject} onChange={(e) => setPreviewMessageModal({ ...previewMessageModal, subject: e.target.value })} />
            </label>
            <label>
              <span>Message</span>
              <textarea rows={6} value={previewMessageModal.body} onChange={(e) => setPreviewMessageModal({ ...previewMessageModal, body: e.target.value })} />
            </label>
            <p style={{ fontSize: "12px", color: "var(--muted)" }}>
              States concept validation without implying product availability.
            </p>
            <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end" }}>
              <button type="button" onClick={() => setPreviewMessageModal(null)}>Close</button>
              <button type="button" className="primary-action" onClick={() => { setPreviewMessageModal(null); onNotice("Mock message saved."); }}>
                Save draft
              </button>
            </div>
          </div>
        </Modal>
      )}
      {/* Ingest Campaign Replies Modal */}
      {ingestReplyModal && (
        <Modal
          isOpen={Boolean(ingestReplyModal)}
          title="Record reply"
          subtitle="Turn a response into evidence."
          onClose={() => setIngestReplyModal(null)}
        >
          <div className="form-grid">
            <label>
              <span>Reply type</span>
              <select
                value={replyLabelSelect}
                onChange={(e) => setReplyLabelSelect(e.target.value as ReplyPayload["label"])}
              >
                <option value="interview_accepted">Interview accepted</option>
                <option value="pilot_interest">Pilot interest</option>
                <option value="price_concern">Price concern</option>
                <option value="objection">Objection / timing</option>
                <option value="negative">Not interested</option>
                <option value="wrong_person">Wrong person / referral</option>
              </select>
            </label>
            <label>
              <span>Quote or context</span>
              <textarea
                rows={3}
                value={replyQuoteText}
                onChange={(e) => setReplyQuoteText(e.target.value)}
                placeholder="e.g. 'We lose 3 days every month-end close chasing sub invoices. Would love to pilot!'"
              />
            </label>
            <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end" }}>
              <button type="button" onClick={() => setIngestReplyModal(null)}>Cancel</button>
              <button
                type="button"
                className="primary-action"
                disabled={isWorking}
                onClick={async () => {
                  if (onRecordCampaignReplies) {
                    await onRecordCampaignReplies(project.id, ingestReplyModal.campaignId, [
                      { label: replyLabelSelect, quote: replyQuoteText.trim() || undefined },
                    ]);
                  }
                  setIngestReplyModal(null);
                  setReplyQuoteText("");
                  onNotice("Ingested outreach reply signal into evidence ledger and updated verdict.");
                }}
              >
                Save to evidence
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Record Validation Landing Page Test Results Modal */}
      {recordLpMetricsModal && (
        <RecordLandingPageMetricsModal
          isOpen={Boolean(recordLpMetricsModal)}
          pageTitle={editingHeadline}
          hypothesisStatement={project.currentHypothesis.statement}
          pricingSignal={editingPricingSignal}
          isWorking={isWorking}
          onClose={() => setRecordLpMetricsModal(null)}
          onSubmit={async (payload) => {
            if (onRecordLandingPageMetrics) {
              await onRecordLandingPageMetrics(project.id, recordLpMetricsModal.pageId, payload);
            }
            setRecordLpMetricsModal(null);
            onNotice("Recorded landing page test result, created evidence item, and updated verdict.");
          }}
        />
      )}


      {/* Record Experiment Outcome Modal */}
      {recordExpResultModal && (
        <Modal
          isOpen={Boolean(recordExpResultModal)}
          title="Record outcome"
          subtitle={`Hypothesis: ${recordExpResultModal.hypothesis}`}
          onClose={() => setRecordExpResultModal(null)}
        >
          <div className="form-grid">
            <label>
              <span>Measured outcome</span>
              <input
                required
                value={expOutcomeInput}
                onChange={(e) => setExpOutcomeInput(e.target.value)}
                placeholder="e.g. 5 qualified interviews completed; 2 expressed pilot commitment."
              />
            </label>
            <label>
              <span>Interpretation</span>
              <textarea
                required
                rows={3}
                value={expInterpretationInput}
                onChange={(e) => setExpInterpretationInput(e.target.value)}
                placeholder="Key takeaways, evidence strength, and recommended next step."
              />
            </label>
            <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end" }}>
              <button type="button" onClick={() => setRecordExpResultModal(null)}>Cancel</button>
              <button
                type="button"
                className="primary-action"
                disabled={isWorking || !expOutcomeInput.trim() || !expInterpretationInput.trim()}
                onClick={async () => {
                  if (onRecordExperimentResult) {
                    await onRecordExperimentResult(project.id, recordExpResultModal.experimentId, {
                      actualOutcome: expOutcomeInput.trim(),
                      status: "complete",
                      interpretation: expInterpretationInput.trim(),
                      evidenceStrength: "strong",
                    });
                  }
                  setRecordExpResultModal(null);
                  setExpOutcomeInput("");
                  setExpInterpretationInput("");
                  onNotice("Experiment outcome recorded. Claim & evidence added to ledger.");
                }}
              >
                Save outcome
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Create Experiment Modal */}
      {isCreateExpOpen && onCreateExperiment && (
        <CreateExperimentModal
          isOpen={isCreateExpOpen}
          hypotheses={project.hypotheses ?? []}
          currentHypothesis={project.currentHypothesis}
          targetCustomer={project.targetCustomer}
          isB2B={project.validationRoute.category.startsWith("b2b")}
          isWorking={isWorking}
          onClose={() => setIsCreateExpOpen(false)}
          onSubmit={async (payload) => {
            await onCreateExperiment(project.id, payload);
            setIsCreateExpOpen(false);
            onNotice(`Validation experiment launched: ${payload.type.replaceAll("_", " ")}.`);
          }}
        />
      )}

      {/* Edit ICP Modal */}
      {isEditIcpOpen && onUpdateIcp && (
        <EditIcpModal
          isOpen={isEditIcpOpen}
          icp={project.icp}
          isWorking={isWorking}
          onClose={() => setIsEditIcpOpen(false)}
          onSubmit={async (updates) => {
            await onUpdateIcp(project.id, updates);
            setIsEditIcpOpen(false);
            onNotice("Target customer profile (ICP) updated.");
          }}
        />
      )}
    </div>
  );
}

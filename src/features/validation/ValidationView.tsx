import { CheckCircle2, Copy, Edit3, Eye, FileText, Laptop, MailCheck, MessageSquare, Plus, RefreshCw, Send, Sparkles } from "lucide-react";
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
import type { EvidenceDimension } from "../../domain/evidence";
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
  const [isEditingLandingPage, setIsEditingLandingPage] = useState(false);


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
          Validation Overview
        </button>
        <button
          type="button"
          className={activeTab === "prospects" ? "is-active" : ""}
          onClick={() => setActiveTab("prospects")}
        >
          ICP & Prospects ({project.prospects.length})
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
          Reply Insights ({project.replyInsights.length})
        </button>
        <button
          type="button"
          className={activeTab === "landing_pages" ? "is-active" : ""}
          onClick={() => setActiveTab("landing_pages")}
        >
          Landing Pages ({project.landingPages.length})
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
              Validation Strategy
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
            <span>Validation strategy adjusts dynamically</span>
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
                    color: selectedCategory === cat.id ? "#fff" : "var(--foreground)",
                    cursor: "pointer",
                  }}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="summary-grid compact">
              <div className="metric">
                <span>Recommended Test</span>
                <strong>{selectedCategory.startsWith("b2b") ? "Outreach & Interview" : "Landing Page & Waitlist"}</strong>
              </div>
              <div className="metric">
                <span>Expected Signal Strength</span>
                <strong>{selectedCategory.startsWith("b2b") ? "High (Direct Feedback)" : "Medium (Conversion Rate)"}</strong>
              </div>
              <div className="metric">
                <span>Estimated Cost</span>
                <strong>$0 (Estimated)</strong>
              </div>
              <div className="metric">
                <span>Estimated Effort</span>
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
                  <h2>Target Customer Profile</h2>
                  <span>Targeting criteria</span>
                </div>
                {onUpdateIcp && (
                  <button
                    type="button"
                    style={{ fontSize: "12px", padding: "4px 10px" }}
                    onClick={() => setIsEditIcpOpen(true)}
                  >
                    <Edit3 size={12} style={{ marginRight: "4px" }} /> Edit ICP Profile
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
                <strong>Likely Pain:</strong> {project.icp.likelyPain}
              </p>
            </section>
          )}

          {project.prospects.length > 0 && (
            <section className="panel">
              <header className="panel-header">
                <h2>Prospect Validation</h2>
                <span>{project.prospects.length} total prospects · Validation list</span>
              </header>


              <div style={{ padding: "16px 20px 0 20px" }}>
                <FilterBar
                  searchQuery={prospectSearch}
                  onSearchChange={setProspectSearch}
                  activeFilter={selectedProspectState}
                  filterOptions={[
                    { id: "all", label: "All Prospects", count: project.prospects.length },
                    { id: "needs_review", label: "Needs Review", count: project.prospects.filter((p) => p.state === "needs_review").length },
                    { id: "approved", label: "Approved", count: project.prospects.filter((p) => p.state === "approved").length },
                    { id: "rejected", label: "Rejected", count: project.prospects.filter((p) => p.state === "rejected").length },
                  ]}
                  onFilterChange={setSelectedProspectState}
                  searchPlaceholder="Search company or fit reason..."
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
                <h2>Outreach batch approval</h2>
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
                    <MessageSquare size={16} /> Ingest Batch Replies to Evidence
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
              <h2>Outreach Reply Signals</h2>
              <span>Response breakdown</span>
            </header>
            <div className="summary-grid compact" style={{ padding: "16px 20px" }}>
              {project.replyInsights.length === 0 && (
                <p className="empty-inline">No replies received yet. Approve outreach batches or record campaign replies to build evidence.</p>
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
                    Validation Landing Page Experiment
                    <InfoTooltip
                      title="Landing Page Experiment"
                      content="A validation channel experiment designed to present your hypothesis, collect market signals, and feed evidence into the ledger."
                    />
                  </h2>
                  <span style={{ fontSize: "12px", color: "var(--muted)", display: "block", marginTop: "2px" }}>
                    Tied to hypothesis: "{project.currentHypothesis.statement}"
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
                    1. Hypothesize & Spec
                  </span>
                  <span style={{ fontSize: "12px", color: "var(--muted)" }}>→</span>
                  <span style={{ fontSize: "12px", fontWeight: page.state === "preview" ? 700 : 400, color: page.state === "preview" ? "var(--accent)" : "var(--muted)" }}>
                    2. Editable Preview
                  </span>
                  <span style={{ fontSize: "12px", color: "var(--muted)" }}>→</span>
                  <span style={{ fontSize: "12px", fontWeight: page.state === "published_mock" ? 700 : 400, color: page.state === "published_mock" ? "var(--accent)" : "var(--muted)" }}>
                    3. Mark Ready / Publish Mock
                  </span>
                  <span style={{ fontSize: "12px", color: "var(--muted)" }}>→</span>
                  <span style={{ fontSize: "12px", fontWeight: page.state === "complete" ? 700 : 400, color: page.state === "complete" ? "var(--accent)" : "var(--muted)" }}>
                    4. Record Results & Evidence
                  </span>
                </div>

                {/* Main Split View: Left Spec Inspector & Form, Right Preview Frame */}
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "20px" }}>
                  {/* Left Column: Spec Inspector & Form Controls */}
                  <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <h3 style={{ fontSize: "15px", fontWeight: 700, margin: 0 }}>Experiment Spec & Copy</h3>
                      <button
                        type="button"
                        style={{ fontSize: "12px", padding: "4px 10px" }}
                        onClick={() => {
                          const isB2B = project.validationRoute.category.startsWith("b2b");
                          setEditingHeadline(`Validate ${project.name}: Painless workflow for ${project.targetCustomer}`);
                          setEditingSubheadline(`Designed specifically for ${project.targetCustomer}. ${project.currentHypothesis.statement}`);
                          setEditingAudience(project.targetCustomer);
                          setEditingValueProp("Eliminate manual overhead. Fast setup. Proven ROI for early adopters.");
                          setEditingCta(isB2B ? "Request pilot" : "Join waitlist");
                          setEditingPricingSignal(isB2B ? "$490/mo per team" : "$9.99/mo at launch");
                          setEditingTrustText("Analyzr Concept Validation: Evaluating early market interest prior to release.");
                          setEditingSuccessCriteria("≥ 5.0% signup conversion rate from 100+ visitors");
                          onNotice("Generated deterministic landing page spec from current hypothesis.");
                        }}
                      >
                        <RefreshCw size={12} style={{ marginRight: "4px" }} /> Deterministic Generator
                      </button>
                    </div>

                    <div className="form-grid">
                      <label>
                        <span>Headline</span>
                        <input value={editingHeadline} onChange={(e) => setEditingHeadline(e.target.value)} />
                      </label>

                      <label>
                        <span>Subheadline</span>
                        <textarea rows={2} value={editingSubheadline} onChange={(e) => setEditingSubheadline(e.target.value)} />
                      </label>

                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                        <label>
                          <span>Target Audience</span>
                          <input value={editingAudience} onChange={(e) => setEditingAudience(e.target.value)} />
                        </label>
                        <label>
                          <span>Call to Action (CTA)</span>
                          <select value={editingCta} onChange={(e) => setEditingCta(e.target.value as ValidationLandingPage["cta"])}>
                            <option value="Request pilot">Request pilot (B2B)</option>
                            <option value="Book discovery call">Book discovery call (B2B)</option>
                            <option value="Join waitlist">Join waitlist (B2C)</option>
                            <option value="Get early access">Get early access (B2C)</option>
                            <option value="Reserve spot">Reserve spot</option>
                            <option value="Notify me">Notify me</option>
                          </select>
                        </label>
                      </div>

                      <label>
                        <span>Value Proposition</span>
                        <textarea rows={2} value={editingValueProp} onChange={(e) => setEditingValueProp(e.target.value)} />
                      </label>

                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                        <label>
                          <span>Pricing Signal Anchor</span>
                          <input value={editingPricingSignal} onChange={(e) => setEditingPricingSignal(e.target.value)} />
                        </label>
                        <label>
                          <span>Success Criteria</span>
                          <input value={editingSuccessCriteria} onChange={(e) => setEditingSuccessCriteria(e.target.value)} />
                        </label>
                      </div>

                      <label>
                        <span>Trust / Validation Disclaimer Text</span>
                        <input value={editingTrustText} onChange={(e) => setEditingTrustText(e.target.value)} />
                      </label>
                    </div>

                    {/* Action Bar */}
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", marginTop: "8px" }}>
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
                        <FileText size={14} style={{ marginRight: "4px" }} /> Save Spec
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
                        <Send size={14} style={{ marginRight: "4px" }} /> Mark Ready / Copy Mock Link
                      </button>

                      <button
                        type="button"
                        className="primary-action"
                        onClick={() => setRecordLpMetricsModal({ pageId: page.id })}
                      >
                        <Sparkles size={14} style={{ marginRight: "4px" }} /> Record Results & Create Evidence
                      </button>
                    </div>
                  </div>

                  {/* Right Column: Desktop/Mobile Interactive Frame Preview */}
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
                <h2>Experiment Suite</h2>
                <span>{project.experiments.length} experiments</span>
              </div>
              {onCreateExperiment && (
                <button
                  type="button"
                  className="primary-action"
                  style={{ fontSize: "12px", padding: "6px 12px" }}
                  onClick={() => setIsCreateExpOpen(true)}
                >
                  <Plus size={14} style={{ marginRight: "4px" }} /> Launch Validation Experiment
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
                    <p style={{ fontSize: "12px", color: "var(--fg)", margin: "8px 0 0 0" }}>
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
                      <CheckCircle2 size={14} /> Record Experiment Outcome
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
          title={`Outreach Message Preview — ${previewMessageModal.company}`}
          onClose={() => setPreviewMessageModal(null)}
        >
          <div className="form-grid">
            <label>
              <span>Subject Line</span>
              <input value={previewMessageModal.subject} onChange={(e) => setPreviewMessageModal({ ...previewMessageModal, subject: e.target.value })} />
            </label>
            <label>
              <span>Message Body</span>
              <textarea rows={6} value={previewMessageModal.body} onChange={(e) => setPreviewMessageModal({ ...previewMessageModal, body: e.target.value })} />
            </label>
            <p style={{ fontSize: "12px", color: "var(--muted)" }}>
              Note: This message explicitly states concept validation and avoids fake product availability claims.
            </p>
            <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end" }}>
              <button type="button" onClick={() => setPreviewMessageModal(null)}>Close</button>
              <button type="button" className="primary-action" onClick={() => { setPreviewMessageModal(null); onNotice("Mock message saved."); }}>
                Save Message Draft
              </button>
            </div>
          </div>
        </Modal>
      )}
      {/* Ingest Campaign Replies Modal */}
      {ingestReplyModal && (
        <Modal
          isOpen={Boolean(ingestReplyModal)}
          title="Record Outreach Reply Signals"
          subtitle="Convert campaign response into verified/contradictory evidence"
          onClose={() => setIngestReplyModal(null)}
        >
          <div className="form-grid">
            <label>
              <span>Reply Classification Signal</span>
              <select
                value={replyLabelSelect}
                onChange={(e) => setReplyLabelSelect(e.target.value as ReplyPayload["label"])}
              >
                <option value="interview_accepted">Interview Accepted (Positive Signal)</option>
                <option value="pilot_interest">Pilot Interest (Strong Signal)</option>
                <option value="price_concern">Price Concern (Contradictory Signal)</option>
                <option value="objection">Objection / Timing Concern</option>
                <option value="negative">Not Interested / Rejection</option>
                <option value="wrong_person">Wrong Person / Referral</option>
              </select>
            </label>
            <label>
              <span>Representative Quote / Context</span>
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
                Ingest to Evidence Ledger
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
          title="Record Experiment Outcome"
          subtitle={`Hypothesis: ${recordExpResultModal.hypothesis}`}
          onClose={() => setRecordExpResultModal(null)}
        >
          <div className="form-grid">
            <label>
              <span>Actual Measured Outcome</span>
              <input
                required
                value={expOutcomeInput}
                onChange={(e) => setExpOutcomeInput(e.target.value)}
                placeholder="e.g. 5 qualified interviews completed; 2 expressed pilot commitment."
              />
            </label>
            <label>
              <span>Interpretation & Evidence Synthesis</span>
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
                Save Outcome & Generate Evidence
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


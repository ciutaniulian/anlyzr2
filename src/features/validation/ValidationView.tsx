import {
  Check,
  Copy,
  Edit2,
  Edit3,
  ExternalLink,
  Globe,
  Mail,
  MailCheck,
  Plus,
} from "lucide-react";
import { useState } from "react";
import type { BusinessProject } from "../../domain/project";
import type { BusinessCategory, IcpProfile, OutreachMessageReviewState, Prospect, ProspectState } from "../../domain/demand";
import { type Experiment, type ExperimentStatus, type ValidationLandingPage, VALID_EXPERIMENT_TRANSITIONS } from "../../domain/experiment";
import { getValidationStrategy } from "../../domain/validationStrategy";
import type { SubscriptionTier } from "../../domain/subscription";
import type {
  BulkUpdateProspectsPayload,
  CreateExperimentPayload,
  LandingMetricsPayload,
  RecordExperimentPayload,
  ReplyPayload,
  SaveOutreachMessagePayload,
  UpdateExperimentPayload,
} from "../../services/contracts";
import { Modal } from "../../components/ui/Modal";
import { FilterBar } from "../../components/ui/FilterBar";
import { LandingPagePreviewFrame } from "./components/LandingPagePreviewFrame";
import { RecordLandingPageMetricsModal } from "./components/RecordLandingPageMetricsModal";
import { CreateExperimentModal } from "./components/CreateExperimentModal";
import { EditExperimentModal } from "./components/EditExperimentModal";
import { EditIcpModal } from "./components/EditIcpModal";
import { OutreachMessageDrawer } from "./components/OutreachMessageDrawer";

interface ValidationViewProps {
  project: BusinessProject;
  isWorking: boolean;
  onNavigate?: (path: string) => void;
  onApproveCampaign: (projectId: string, campaignId: string) => Promise<BusinessProject>;
  onRecordCampaignReplies?: (projectId: string, campaignId: string, replies: ReplyPayload[]) => Promise<BusinessProject>;
  onUpdateLandingPage?: (projectId: string, pageId: string, updates: Partial<ValidationLandingPage>) => Promise<BusinessProject>;
  onPublishLandingPage?: (projectId: string, pageId: string) => Promise<BusinessProject>;
  onRecordLandingPageMetrics?: (projectId: string, pageId: string, metrics: LandingMetricsPayload) => Promise<BusinessProject>;
  onRecordExperimentResult?: (projectId: string, experimentId: string, payload: RecordExperimentPayload) => Promise<BusinessProject>;
  onCreateExperiment?: (projectId: string, payload: CreateExperimentPayload) => Promise<BusinessProject>;
  onUpdateExperiment?: (projectId: string, experimentId: string, updates: UpdateExperimentPayload) => Promise<BusinessProject>;
  onUpdateExperimentStatus?: (projectId: string, experimentId: string, status: ExperimentStatus) => Promise<BusinessProject>;
  onDuplicateExperiment?: (projectId: string, experimentId: string) => Promise<BusinessProject>;
  onUpdateProspectState?: (
    projectId: string,
    prospectId: string,
    state: ProspectState,
    verificationState?: "synthetic" | "needs_review" | "verified" | "failed"
  ) => Promise<BusinessProject>;
  onBulkUpdateProspects?: (projectId: string, payload: BulkUpdateProspectsPayload) => Promise<BusinessProject>;
  onSaveOutreachMessage?: (projectId: string, payload: SaveOutreachMessagePayload) => Promise<BusinessProject>;
  onUpdateOutreachMessageState?: (
    projectId: string,
    messageId: string,
    reviewState: OutreachMessageReviewState
  ) => Promise<BusinessProject>;
  onUpdateIcp?: (projectId: string, updates: Partial<IcpProfile>) => Promise<BusinessProject>;
  onUpdateValidationCategory?: (projectId: string, category: BusinessCategory) => Promise<BusinessProject>;
  onOpenUpgrade?: (tier: SubscriptionTier) => void;
  onNotice: (message: string) => void;
}

type ValidationTab = "plan" | "prospects" | "outreach" | "replies" | "landing_pages" | "experiments";

export function ValidationView({
  project,
  isWorking,
  onNavigate,
  onApproveCampaign,
  onRecordCampaignReplies,
  onPublishLandingPage,
  onRecordLandingPageMetrics,
  onRecordExperimentResult,
  onCreateExperiment,
  onUpdateExperiment,
  onUpdateExperimentStatus,
  onDuplicateExperiment,
  onUpdateProspectState,
  onBulkUpdateProspects,
  onSaveOutreachMessage,
  onUpdateOutreachMessageState,
  onUpdateIcp,
  onUpdateValidationCategory,
  onNotice,
}: ValidationViewProps) {
  const [activeTab, setActiveTab] = useState<ValidationTab>("plan");
  const [selectedCategory, setSelectedCategory] = useState<BusinessCategory>(project.validationRoute.category);
  const [selectedProspectState, setSelectedProspectState] = useState<string>("all");
  const [prospectSearch, setProspectSearch] = useState("");

  // Multi-select state for prospects
  const [selectedProspectIds, setSelectedProspectIds] = useState<string[]>([]);
  const [activeDrawerProspect, setActiveDrawerProspect] = useState<Prospect | null>(null);
  const [editingExperiment, setEditingExperiment] = useState<Experiment | null>(null);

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
  const [copiedSlug, setCopiedSlug] = useState(false);

  // Centralized Validation Strategy
  const strategyProfile = getValidationStrategy(project.validationRoute.category);
  const isProspectWorkflow = strategyProfile.supportsProspectWorkflow;
  const selectedStrategy = getValidationStrategy(selectedCategory);

  // Landing page editing state
  const firstPage = project.landingPages[0];
  const defaultCta: ValidationLandingPage["cta"] = strategyProfile.defaultCta;
  const defaultPricing = strategyProfile.defaultPricing;

  const editingHeadline = firstPage?.headline || `Validate ${project.name}: Painless workflow for ${project.targetCustomer}`;
  const editingSubheadline = firstPage?.subheadline || `Designed for ${project.targetCustomer}. ${project.currentHypothesis.statement}`;
  const editingAudience = firstPage?.audience || project.targetCustomer;
  const editingValueProp = firstPage?.valueProposition || "Eliminate manual overhead. Fast setup. Proven ROI for early adopters.";
  const editingCta = firstPage?.cta || defaultCta;
  const editingPricingSignal = firstPage?.pricingSignal || defaultPricing;

  // Filter prospects
  const filteredProspects = project.prospects.filter((p) => {
    const matchesState = selectedProspectState === "all" || p.state === selectedProspectState;
    const matchesSearch =
      prospectSearch.trim() === "" ||
      p.company.toLowerCase().includes(prospectSearch.toLowerCase()) ||
      p.reasonForFit.toLowerCase().includes(prospectSearch.toLowerCase());
    return matchesState && matchesSearch;
  });

  const allFilteredSelected =
    filteredProspects.length > 0 && filteredProspects.every((p) => selectedProspectIds.includes(p.id));

  function toggleSelectAll() {
    if (allFilteredSelected) {
      setSelectedProspectIds([]);
    } else {
      setSelectedProspectIds(filteredProspects.map((p) => p.id));
    }
  }

  function toggleSelectProspect(id: string) {
    setSelectedProspectIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  }

  async function handleBulkAction(action: "approve" | "reject" | "needs_review" | "add_to_campaign") {
    if (selectedProspectIds.length === 0 || !onBulkUpdateProspects) return;
    const campaignId = project.campaigns[0]?.id;
    await onBulkUpdateProspects(project.id, {
      prospectIds: selectedProspectIds,
      action,
      campaignId: action === "add_to_campaign" ? campaignId : undefined,
    });
    setSelectedProspectIds([]);
    onNotice(`Updated ${selectedProspectIds.length} prospects (${action.replaceAll("_", " ")}).`);
  }

  function handleCopyPublicUrl(slug: string) {
    const fullUrl = `${window.location.origin}/v/${slug}`;
    void navigator.clipboard.writeText(fullUrl);
    setCopiedSlug(true);
    setTimeout(() => setCopiedSlug(false), 2000);
    onNotice("Copied public validation link to clipboard.");
  }

  const categories: Array<{ id: BusinessCategory; label: string }> = [
    { id: "b2b_saas", label: "B2B SaaS" },
    { id: "b2b_service", label: "B2B Service" },
    { id: "b2c_application", label: "B2C Application" },
    { id: "marketplace", label: "Marketplace" },
    { id: "local_business", label: "Local Business" },
    { id: "ecommerce", label: "E-Commerce" },
    { id: "developer_tool", label: "Developer Tool" },
    { id: "creator_product", label: "Creator Product" },
    { id: "platform", label: "Platform" },
  ];

  const matchedDrawerMessage = activeDrawerProspect
    ? project.outreachMessages.find((m) => m.prospectId === activeDrawerProspect.id)
    : undefined;

  return (
    <div className="workspace-stack">
      {/* Sub-navigation Filter Bar */}
      <nav className="tab-nav" aria-label="Validation sub-tabs" style={{ marginBottom: "16px" }}>
        <button
          type="button"
          className={activeTab === "plan" ? "tab-nav-item is-active" : "tab-nav-item"}
          onClick={() => setActiveTab("plan")}
        >
          Validation Strategy
        </button>
        {isProspectWorkflow && (
          <button
            type="button"
            className={activeTab === "prospects" ? "tab-nav-item is-active" : "tab-nav-item"}
            onClick={() => setActiveTab("prospects")}
          >
            Prospects ({project.prospects.length})
          </button>
        )}
        {isProspectWorkflow && (
          <button
            type="button"
            className={activeTab === "outreach" ? "tab-nav-item is-active" : "tab-nav-item"}
            onClick={() => setActiveTab("outreach")}
          >
            Outreach Batches ({project.campaigns.length})
          </button>
        )}
        {isProspectWorkflow && (
          <button
            type="button"
            className={activeTab === "replies" ? "tab-nav-item is-active" : "tab-nav-item"}
            onClick={() => setActiveTab("replies")}
          >
            Replies & Sentiment ({project.replyInsights.length})
          </button>
        )}
        <button
          type="button"
          className={activeTab === "landing_pages" ? "tab-nav-item is-active" : "tab-nav-item"}
          onClick={() => setActiveTab("landing_pages")}
        >
          Validation Landing Page {firstPage ? "(1)" : "(0)"}
        </button>
        <button
          type="button"
          className={activeTab === "experiments" ? "tab-nav-item is-active" : "tab-nav-item"}
          onClick={() => setActiveTab("experiments")}
        >
          Experiments ({project.experiments.length})
        </button>
      </nav>

      {/* 1. VALIDATION STRATEGY */}
      {activeTab === "plan" && (
        <section className="panel">
          <header className="panel-header">
            <div>
              <h2>Validation Strategy</h2>
              <span>Category recommendations</span>
            </div>
            <span className="status status-promising">{project.validationRoute.label}</span>
          </header>
          <div style={{ padding: "16px 20px" }}>
            <label className="category-select">
              <span>Validation category</span>
              <select
                value={selectedCategory}
                onChange={(event) => {
                  const nextCategory = event.target.value as BusinessCategory;
                  setSelectedCategory(nextCategory);
                  if (onUpdateValidationCategory) {
                    void onUpdateValidationCategory(project.id, nextCategory).then(() =>
                      onNotice("Business category updated.")
                    );
                  }
                }}
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label}
                  </option>
                ))}
              </select>
              <small>Changing this updates the recommended tests below.</small>
            </label>

            <div className="summary-grid compact" style={{ marginTop: "16px" }}>
              <div className="metric">
                <span>Best test</span>
                <strong>{selectedStrategy.primaryMethod}</strong>
              </div>
              <div className="metric">
                <span>Signal</span>
                <strong>{selectedStrategy.primarySignal}</strong>
              </div>
              <div className="metric">
                <span>Cost</span>
                <strong>$0 (Estimated)</strong>
              </div>
              <div className="metric">
                <span>Effort</span>
                <strong>{selectedStrategy.cycleTime}</strong>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 2. PROSPECTS & ICP (B2B) */}
      {activeTab === "prospects" && (
        <>
          {project.icp && (
            <section className="panel">
              <header className="panel-header">
                <div>
                  <h2>Target Customer (ICP)</h2>
                  <span>Profile criteria</span>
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
              <p className="panel-copy" style={{ padding: "0 20px 16px 20px", margin: 0 }}>
                <strong>Likely Pain:</strong> {project.icp.likelyPain}
              </p>
            </section>
          )}

          {project.prospects.length > 0 && (
            <section className="panel">
              <header className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div>
                  <h2>Prospect Directory</h2>
                  <span>{project.prospects.length} total prospects</span>
                </div>
              </header>

              <div style={{ padding: "16px 20px 0 20px" }}>
                <FilterBar
                  searchQuery={prospectSearch}
                  onSearchChange={setProspectSearch}
                  activeFilter={selectedProspectState}
                  filterOptions={[
                    { id: "all", label: "All", count: project.prospects.length },
                    { id: "approved", label: "Approved", count: project.prospects.filter((p) => p.state === "approved").length },
                    { id: "needs_review", label: "Needs Review", count: project.prospects.filter((p) => p.state === "needs_review").length },
                    { id: "rejected", label: "Rejected", count: project.prospects.filter((p) => p.state === "rejected").length },
                  ]}
                  onFilterChange={setSelectedProspectState}
                  searchPlaceholder="Search prospects..."
                />
              </div>

              {/* Bulk Actions Bar */}
              {selectedProspectIds.length > 0 && onBulkUpdateProspects && (
                <div
                  style={{
                    margin: "12px 20px 0 20px",
                    padding: "10px 16px",
                    background: "var(--accent-soft, rgba(0, 113, 227, 0.08))",
                    border: "1px solid var(--accent)",
                    borderRadius: "10px",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: "10px",
                  }}
                >
                  <span style={{ fontSize: "13px", fontWeight: 700, color: "var(--accent)" }}>
                    {selectedProspectIds.length} selected
                  </span>
                  <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                    <button
                      type="button"
                      onClick={() => void handleBulkAction("approve")}
                      disabled={isWorking}
                      style={{ fontSize: "12px", padding: "4px 10px", background: "var(--surface)" }}
                    >
                      Approve Selected
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleBulkAction("reject")}
                      disabled={isWorking}
                      style={{ fontSize: "12px", padding: "4px 10px", background: "var(--surface)", color: "var(--bad)" }}
                    >
                      Reject Selected
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleBulkAction("needs_review")}
                      disabled={isWorking}
                      style={{ fontSize: "12px", padding: "4px 10px", background: "var(--surface)" }}
                    >
                      Mark Needs Review
                    </button>
                    {project.campaigns[0] && (
                      <button
                        type="button"
                        className="primary-action"
                        onClick={() => void handleBulkAction("add_to_campaign")}
                        disabled={isWorking}
                        style={{ fontSize: "12px", padding: "4px 10px" }}
                      >
                        Add to Batch ({project.campaigns[0].name})
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Prospect Rows */}
              <div className="project-table" style={{ padding: "16px 20px 20px 20px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "10px", paddingBottom: "10px", borderBottom: "1px solid var(--line)", fontSize: "12px", color: "var(--muted)" }}>
                  <input
                    type="checkbox"
                    checked={allFilteredSelected}
                    onChange={toggleSelectAll}
                    style={{ cursor: "pointer" }}
                  />
                  <span>Select all {filteredProspects.length} visible</span>
                </div>

                {filteredProspects.map((prospect) => {
                  const isChecked = selectedProspectIds.includes(prospect.id);
                  const prospectMsg = project.outreachMessages.find((m) => m.prospectId === prospect.id);

                  return (
                    <div
                      className="project-row static"
                      key={prospect.id}
                      style={{
                        display: "grid",
                        gridTemplateColumns: "24px 1fr auto auto auto",
                        gap: "14px",
                        alignItems: "center",
                        padding: "12px 0",
                        borderBottom: "1px solid var(--line)",
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleSelectProspect(prospect.id)}
                        style={{ cursor: "pointer" }}
                      />

                      <div>
                        <strong style={{ fontSize: "14px" }}>{prospect.company}</strong>
                        <span style={{ fontSize: "12px", color: "var(--muted)", display: "block" }}>
                          {prospect.reasonForFit} · Buyer: <strong>{prospect.suggestedBuyer}</strong>
                        </span>
                      </div>

                      {onUpdateProspectState ? (
                        <select
                          value={prospect.state}
                          onChange={(e) =>
                            void onUpdateProspectState(
                              project.id,
                              prospect.id,
                              e.target.value as ProspectState
                            ).then(() => onNotice(`Prospect state updated to ${e.target.value}.`))
                          }
                          style={{ fontSize: "11.5px", padding: "2px 6px", borderRadius: "4px" }}
                        >
                          <option value="approved">Approved</option>
                          <option value="needs_review">Needs Review</option>
                          <option value="rejected">Rejected</option>
                          <option value="contacted">Contacted</option>
                          <option value="interested">Interested</option>
                        </select>
                      ) : (
                        <span
                          className={`status status-${
                            prospect.state === "rejected" ? "weak" : prospect.state === "needs_review" ? "unknown" : "promising"
                          }`}
                        >
                          {prospect.state.replaceAll("_", " ")}
                        </span>
                      )}

                      {prospectMsg ? (
                        <span
                          className={`status status-${
                            prospectMsg.reviewState === "approved" || prospectMsg.reviewState === "ready"
                              ? "promising"
                              : prospectMsg.reviewState === "rejected"
                              ? "weak"
                              : "unknown"
                          }`}
                          style={{ fontSize: "10.5px" }}
                        >
                          MSG: {prospectMsg.reviewState.replaceAll("_", " ").toUpperCase()}
                        </span>
                      ) : (
                        <span className="status status-unknown" style={{ fontSize: "10.5px" }}>
                          NO DRAFT
                        </span>
                      )}

                      <span className="num">{prospect.fitScore} fit</span>

                      <button
                        type="button"
                        style={{ padding: "4px 10px", fontSize: "12px", display: "inline-flex", alignItems: "center", gap: "4px" }}
                        onClick={() => setActiveDrawerProspect(prospect)}
                      >
                        <Mail size={12} /> {prospectMsg ? "Edit message" : "Draft message"}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}

      {/* 3. OUTREACH WORKFLOW */}
      {activeTab === "outreach" && (
        <div className="workspace-stack">
          {project.campaigns.map((campaign) => (
            <section className="panel" key={campaign.id}>
              <header className="panel-header">
                <div>
                  <h2>Outreach Campaign Batch</h2>
                  <span style={{ fontSize: "12px", color: "var(--muted)" }}>Batch dispatch state</span>
                </div>
                <span className={`status status-${campaign.status === "approved" ? "promising" : "unknown"}`}>
                  {campaign.status.toUpperCase()}
                </span>
              </header>
              <div className="campaign-grid">
                <div>
                  <strong>{campaign.name}</strong>
                  <p style={{ margin: "6px 0", fontSize: "13px" }}>{campaign.valueProposition}</p>
                  <small style={{ color: "var(--muted)" }}>Ask: {campaign.ask}</small>
                </div>
                <div className="review-columns">
                  <div className="metric">
                    <span>Ready / Approved</span>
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
              <div style={{ display: "flex", gap: "12px", marginTop: "16px", flexWrap: "wrap", alignItems: "center" }}>
                <button
                  type="button"
                  className="primary-action"
                  disabled={isWorking || campaign.status === "approved" || campaign.readyProspectIds.length === 0}
                  onClick={() =>
                    void onApproveCampaign(project.id, campaign.id).then(() =>
                      onNotice("Outreach batch approved. Ready prospects transitioned to contacted.")
                    )
                  }
                >
                  <MailCheck size={16} /> {campaign.status === "approved" ? "Batch approved & dispatched" : `Approve ready batch (${campaign.readyProspectIds.length})`}
                </button>
                {campaign.readyProspectIds.length === 0 && campaign.status !== "approved" && (
                  <span style={{ fontSize: "12px", color: "var(--warn)" }}>
                    Approve prospect messages before batch dispatch.
                  </span>
                )}
              </div>
            </section>
          ))}

          {/* Outreach Messages Workflow Table */}
          <section className="panel">
            <header className="panel-header">
              <div>
                <h2>Outreach Messages & Approvals</h2>
                <span style={{ fontSize: "12px", color: "var(--muted)" }}>
                  {project.outreachMessages.length} personalized messages tracked
                </span>
              </div>
            </header>
            <div className="panel-body" style={{ padding: 0 }}>
              {project.outreachMessages.length === 0 ? (
                <div className="empty-inline" style={{ padding: "20px" }}>
                  No outreach message drafts created yet. Draft messages from the Prospects list.
                </div>
              ) : (
                <div className="project-table">
                  {project.outreachMessages.map((msg) => {
                    const prospect = project.prospects.find((p) => p.id === msg.prospectId);
                    const isApproved = msg.reviewState === "approved" || msg.reviewState === "ready";
                    const isRejected = msg.reviewState === "rejected";
                    const isReview = msg.reviewState === "needs_review";

                    return (
                      <div
                        key={msg.id}
                        className="project-row"
                        style={{
                          display: "grid",
                          gridTemplateColumns: "1.2fr 2fr 130px auto",
                          gap: "12px",
                          alignItems: "center",
                          padding: "12px 16px",
                        }}
                      >
                        <div>
                          <strong style={{ fontSize: "13.5px" }}>{prospect?.company ?? msg.prospectId}</strong>
                          <span style={{ fontSize: "11.5px", color: "var(--muted)", display: "block" }}>
                            Buyer: {prospect?.suggestedBuyer ?? "Contact"}
                          </span>
                        </div>

                        <div>
                          <span style={{ fontSize: "12.5px", fontWeight: 600, color: "var(--ink)", display: "block" }}>
                            {msg.subject}
                          </span>
                          <span
                            style={{
                              fontSize: "11.5px",
                              color: "var(--muted)",
                              display: "-webkit-box",
                              WebkitLineClamp: 1,
                              WebkitBoxOrient: "vertical",
                              overflow: "hidden",
                            }}
                          >
                            {msg.body}
                          </span>
                        </div>

                        <div>
                          <span
                            className={`status status-${isApproved ? "promising" : isRejected ? "weak" : "unknown"}`}
                            style={{ fontSize: "11px", display: "inline-block" }}
                          >
                            {msg.reviewState.replaceAll("_", " ").toUpperCase()}
                          </span>
                        </div>

                        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", justifyContent: "flex-end" }}>
                          {prospect && (
                            <button
                              type="button"
                              style={{ fontSize: "11.5px", padding: "3px 8px" }}
                              onClick={() => setActiveDrawerProspect(prospect)}
                            >
                              <Edit2 size={11} style={{ marginRight: "3px" }} /> Edit
                            </button>
                          )}

                          {onUpdateOutreachMessageState && !isApproved && (
                            <button
                              type="button"
                              className="primary-action"
                              style={{ fontSize: "11.5px", padding: "3px 8px" }}
                              onClick={() =>
                                void onUpdateOutreachMessageState(project.id, msg.id, "approved").then(() =>
                                  onNotice(`Message for ${prospect?.company ?? "prospect"} approved.`)
                                )
                              }
                            >
                              Approve
                            </button>
                          )}

                          {onUpdateOutreachMessageState && !isReview && !isApproved && (
                            <button
                              type="button"
                              style={{ fontSize: "11.5px", padding: "3px 8px" }}
                              onClick={() =>
                                void onUpdateOutreachMessageState(project.id, msg.id, "needs_review").then(() =>
                                  onNotice(`Message for ${prospect?.company ?? "prospect"} moved to review.`)
                                )
                              }
                            >
                              To Review
                            </button>
                          )}

                          {onUpdateOutreachMessageState && !isRejected && (
                            <button
                              type="button"
                              style={{
                                fontSize: "11.5px",
                                padding: "3px 8px",
                                background: "var(--bad-soft)",
                                color: "var(--bad)",
                                border: "1px solid rgba(255,59,48,0.2)",
                              }}
                              onClick={() =>
                                void onUpdateOutreachMessageState(project.id, msg.id, "rejected").then(() =>
                                  onNotice(`Message for ${prospect?.company ?? "prospect"} rejected.`)
                                )
                              }
                            >
                              Reject
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {/* 4. REPLIES & SENTIMENT */}
      {activeTab === "replies" && (
        <section className="panel">
          <header className="panel-header">
            <div>
              <h2>Outreach Replies & Insights</h2>
              <span>Inbound validation signals</span>
            </div>
            {onRecordCampaignReplies && project.campaigns[0] && (
              <button
                type="button"
                className="primary-action"
                style={{ fontSize: "12px", padding: "4px 10px" }}
                onClick={() => setIngestReplyModal({ campaignId: project.campaigns[0].id })}
              >
                <Plus size={14} /> Log reply signal
              </button>
            )}
          </header>
          <div className="panel-body">
            {project.replyInsights.length === 0 ? (
              <p className="empty-inline">No replies logged yet. Log inbound customer responses to test demand and willingness to pay.</p>
            ) : (
              <div className="summary-grid compact">
                {project.replyInsights.map((insight) => (
                  <div className="metric" key={insight.id}>
                    <span>{insight.label.replaceAll("_", " ")}</span>
                    <strong>{insight.count} mentions</strong>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* 5. LANDING PAGES */}
      {activeTab === "landing_pages" && (
        <div className="workspace-stack" style={{ gap: "20px" }}>
          {firstPage ? (
            <section className="panel">
              <header className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div>
                  <h2>Validation Landing Page</h2>
                  <span style={{ fontSize: "12px", color: "var(--muted)" }}>
                    State: <strong>{firstPage.state}</strong>
                  </span>
                </div>

                <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                  {onPublishLandingPage && firstPage.state !== "published_mock" && (
                    <button
                      type="button"
                      className="primary-action"
                      style={{ fontSize: "12px", padding: "4px 10px" }}
                      onClick={() =>
                        void onPublishLandingPage(project.id, firstPage.id).then(() =>
                          onNotice("Landing page published to public validation route.")
                        )
                      }
                    >
                      <Globe size={14} /> Publish Page
                    </button>
                  )}

                  {onRecordLandingPageMetrics && (
                    <button
                      type="button"
                      style={{ fontSize: "12px", padding: "4px 10px" }}
                      onClick={() => setRecordLpMetricsModal({ pageId: firstPage.id })}
                    >
                      Record results
                    </button>
                  )}
                </div>
              </header>

              {/* Public URL and Tracking Banner */}
              <div
                style={{
                  background: "var(--surface-subtle)",
                  padding: "14px 20px",
                  borderBottom: "1px solid var(--line)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: "12px",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  <Globe size={18} color="var(--accent)" />
                  <div>
                    <span style={{ fontSize: "11px", color: "var(--muted)", display: "block" }}>Hosted Public Route</span>
                    <code style={{ fontSize: "13px", fontWeight: 700 }}>
                      /v/{firstPage.slug || `validation-${project.id}`}
                    </code>
                  </div>
                </div>

                <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                  <button
                    type="button"
                    style={{ fontSize: "12px", padding: "4px 10px", display: "inline-flex", alignItems: "center", gap: "4px" }}
                    onClick={() => handleCopyPublicUrl(firstPage.slug || `validation-${project.id}`)}
                  >
                    {copiedSlug ? <Check size={13} color="var(--good)" /> : <Copy size={13} />}
                    {copiedSlug ? "Copied!" : "Copy Link"}
                  </button>

                  <button
                    type="button"
                    style={{ fontSize: "12px", padding: "4px 10px", display: "inline-flex", alignItems: "center", gap: "4px" }}
                    onClick={() => onNavigate?.(`/v/${firstPage.slug || `validation-${project.id}`}`)}
                  >
                    <ExternalLink size={13} /> Open Page
                  </button>
                </div>
              </div>

              {/* Live Metric Counters */}
              <div className="summary-grid compact" style={{ padding: "16px 20px", borderBottom: "1px solid var(--line)" }}>
                <div className="metric">
                  <span>Unique Visitors</span>
                  <strong>{firstPage.visitorCount || 0}</strong>
                </div>
                <div className="metric">
                  <span>CTA Clicks</span>
                  <strong>{firstPage.ctaClickCount || 0}</strong>
                </div>
                <div className="metric">
                  <span>Signups / Submissions</span>
                  <strong>{firstPage.signupCount || 0}</strong>
                </div>
                <div className="metric">
                  <span>Conversion Rate</span>
                  <strong>
                    {firstPage.visitorCount && firstPage.visitorCount > 0
                      ? `${(((firstPage.signupCount || 0) / firstPage.visitorCount) * 100).toFixed(1)}%`
                      : "0.0%"}
                  </strong>
                </div>
              </div>

              {/* Preview Frame */}
              <div style={{ padding: "20px" }}>
                <LandingPagePreviewFrame
                  headline={editingHeadline}
                  subheadline={editingSubheadline}
                  audience={editingAudience}
                  valueProposition={editingValueProp}
                  cta={editingCta}
                  pricingSignal={editingPricingSignal}
                  trustElements={firstPage.trustElements}
                />
              </div>
            </section>
          ) : (
            <p className="empty-inline">No landing page defined for this project.</p>
          )}
        </div>
      )}

      {/* 6. EXPERIMENTS LIFECYCLE */}
      {activeTab === "experiments" && (
        <div className="workspace-stack" style={{ gap: "16px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <h2 style={{ fontSize: "16px", margin: 0 }}>Active & Completed Experiments</h2>
              <span style={{ fontSize: "12px", color: "var(--muted)" }}>{project.experiments.length} experiments tracked</span>
            </div>
            {onCreateExperiment && (
              <button
                type="button"
                className="primary-action"
                style={{ fontSize: "12px", padding: "4px 12px", gap: "4px" }}
                onClick={() => setIsCreateExpOpen(true)}
              >
                <Plus size={14} /> New experiment
              </button>
            )}
          </div>

          <div className="card-list">
            {project.experiments.map((exp) => {
              const isRunning = exp.status === "running";
              const isComplete = exp.status === "complete";

              return (
                <article className="data-card" key={exp.id} style={{ padding: "16px 20px" }}>
                  <div className="row-between">
                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      <span className="chip" style={{ fontSize: "11px" }}>{exp.type.replaceAll("_", " ")}</span>
                      <strong style={{ fontSize: "14px" }}>{exp.hypothesis}</strong>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      {onUpdateExperimentStatus && (VALID_EXPERIMENT_TRANSITIONS[exp.status]?.length ?? 0) > 0 ? (
                        <select
                          value={exp.status}
                          onChange={(e) => {
                            const nextStatus = e.target.value as ExperimentStatus;
                            if (nextStatus !== exp.status) {
                              void onUpdateExperimentStatus(project.id, exp.id, nextStatus).then(() =>
                                onNotice(`Experiment moved to ${nextStatus}.`)
                              );
                            }
                          }}
                          style={{ fontSize: "11px", padding: "2px 6px", borderRadius: "4px" }}
                        >
                          <option value={exp.status}>{exp.status.toUpperCase()} (Current)</option>
                          {VALID_EXPERIMENT_TRANSITIONS[exp.status].map((target) => (
                            <option key={target} value={target}>
                              → {target.replaceAll("_", " ").toUpperCase()}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className={`status status-${isComplete ? "strong" : isRunning ? "promising" : "unknown"}`}>
                          {exp.status.replaceAll("_", " ").toUpperCase()}
                        </span>
                      )}
                    </div>
                  </div>

                  <p style={{ fontSize: "13px", color: "var(--muted)", margin: "8px 0 6px 0", lineHeight: 1.45 }}>
                    <strong>Method:</strong> {exp.method} · <strong>Audience:</strong> {exp.audience}
                  </p>

                  <div style={{ background: "var(--surface-subtle)", padding: "10px 14px", borderRadius: "8px", border: "1px solid var(--line)", fontSize: "12.5px" }}>
                    <span>Expected: <strong>{exp.expectedOutcome}</strong></span>
                    {exp.actualOutcome && (
                      <span style={{ display: "block", marginTop: "4px", color: "var(--ink)" }}>
                        Outcome: <strong>{exp.actualOutcome}</strong> {exp.interpretation && `— ${exp.interpretation}`}
                      </span>
                    )}
                  </div>

                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "12px" }}>
                    <span style={{ fontSize: "11.5px", color: "var(--muted)" }}>
                      Generated Evidence: <strong>{exp.evidenceGenerated.length} items</strong>
                    </span>

                    <div style={{ display: "flex", gap: "8px" }}>
                      {onUpdateExperiment && !isComplete && (
                        <button
                          type="button"
                          style={{ fontSize: "11.5px", padding: "3px 8px" }}
                          onClick={() => setEditingExperiment(exp)}
                        >
                          <Edit2 size={11} style={{ marginRight: "3px" }} /> Edit
                        </button>
                      )}

                      {onDuplicateExperiment && (
                        <button
                          type="button"
                          style={{ fontSize: "11.5px", padding: "3px 8px" }}
                          onClick={() => void onDuplicateExperiment(project.id, exp.id).then(() => onNotice("Cloned experiment draft."))}
                        >
                          Duplicate
                        </button>
                      )}

                      {onRecordExperimentResult && !isComplete && (
                        <button
                          type="button"
                          className="primary-action"
                          style={{ fontSize: "11.5px", padding: "3px 10px" }}
                          onClick={() =>
                            setRecordExpResultModal({
                              experimentId: exp.id,
                              hypothesis: exp.hypothesis,
                            })
                          }
                        >
                          Record Outcome
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* MODALS */}
      {editingExperiment && onUpdateExperiment && (
        <EditExperimentModal
          isOpen={Boolean(editingExperiment)}
          experiment={editingExperiment}
          isWorking={isWorking}
          onClose={() => setEditingExperiment(null)}
          onSave={async (updates) => {
            await onUpdateExperiment(project.id, editingExperiment.id, updates);
            setEditingExperiment(null);
            onNotice("Validation experiment updated.");
          }}
          onNotice={onNotice}
        />
      )}
      {activeDrawerProspect && (
        <OutreachMessageDrawer
          isOpen={Boolean(activeDrawerProspect)}
          prospect={activeDrawerProspect}
          message={matchedDrawerMessage}
          projectName={project.name}
          hypothesisStatement={project.currentHypothesis.statement}
          isWorking={isWorking}
          onClose={() => setActiveDrawerProspect(null)}
          onSave={async (payload) => {
            if (onSaveOutreachMessage) {
              await onSaveOutreachMessage(project.id, payload);
            }
          }}
          onNotice={onNotice}
        />
      )}

      {isCreateExpOpen && onCreateExperiment && (
        <CreateExperimentModal
          isOpen={isCreateExpOpen}
          hypotheses={project.hypotheses ?? []}
          currentHypothesis={project.currentHypothesis}
          targetCustomer={project.targetCustomer}
          isB2B={isProspectWorkflow}
          isWorking={isWorking}
          onClose={() => setIsCreateExpOpen(false)}
          onSubmit={async (payload) => {
            await onCreateExperiment(project.id, payload);
            setIsCreateExpOpen(false);
            onNotice("New validation experiment created.");
          }}
        />
      )}

      {isEditIcpOpen && onUpdateIcp && project.icp && (
        <EditIcpModal
          isOpen={isEditIcpOpen}
          icp={project.icp}
          isWorking={isWorking}
          onClose={() => setIsEditIcpOpen(false)}
          onSubmit={async (updates) => {
            await onUpdateIcp(project.id, updates);
            setIsEditIcpOpen(false);
            onNotice("ICP profile updated.");
          }}
        />
      )}

      {recordLpMetricsModal && onRecordLandingPageMetrics && (
        <RecordLandingPageMetricsModal
          isOpen={Boolean(recordLpMetricsModal)}
          pageTitle={firstPage?.headline || project.name}
          hypothesisStatement={project.currentHypothesis.statement}
          pricingSignal={firstPage?.pricingSignal || ""}
          isWorking={isWorking}
          onClose={() => setRecordLpMetricsModal(null)}
          onSubmit={async (payload) => {
            await onRecordLandingPageMetrics(project.id, recordLpMetricsModal.pageId, payload);
            setRecordLpMetricsModal(null);
            onNotice("Landing page metrics recorded to evidence ledger.");
          }}
        />
      )}

      {ingestReplyModal && onRecordCampaignReplies && (
        <Modal
          isOpen={Boolean(ingestReplyModal)}
          title="Log outreach response signal"
          subtitle="Record customer reply sentiment into evidence ledger."
          onClose={() => setIngestReplyModal(null)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await onRecordCampaignReplies(project.id, ingestReplyModal.campaignId, [
                {
                  label: replyLabelSelect,
                  quote: replyQuoteText.trim() || undefined,
                },
              ]);
              setIngestReplyModal(null);
              setReplyQuoteText("");
              onNotice("Inbound reply signal logged and ingested.");
            }}
            className="form-grid"
          >
            <label>
              <span>Response Classification</span>
              <select
                value={replyLabelSelect}
                onChange={(e) => setReplyLabelSelect(e.target.value as ReplyPayload["label"])}
              >
                <option value="interview_accepted">Interview Accepted (High demand proof)</option>
                <option value="pilot_interest">Pilot Interest (High WTP proof)</option>
                <option value="price_concern">Price Concern (WTP friction / contradiction)</option>
                <option value="positive">General Positive (Warm signal)</option>
                <option value="negative">Negative / Not interested</option>
                <option value="wrong_person">Wrong Person / Referral</option>
              </select>
            </label>

            <label>
              <span>Prospect Quote (Optional)</span>
              <textarea
                rows={3}
                value={replyQuoteText}
                onChange={(e) => setReplyQuoteText(e.target.value)}
                placeholder="e.g. 'We struggle with this during month-end close. Let's talk Tuesday.'"
              />
            </label>

            <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", marginTop: "10px" }}>
              <button type="button" onClick={() => setIngestReplyModal(null)}>
                Cancel
              </button>
              <button type="submit" className="primary-action" disabled={isWorking}>
                Save Reply Signal
              </button>
            </div>
          </form>
        </Modal>
      )}

      {recordExpResultModal && onRecordExperimentResult && (
        <Modal
          isOpen={Boolean(recordExpResultModal)}
          title="Record experiment outcome"
          subtitle={`Hypothesis: "${recordExpResultModal.hypothesis}"`}
          onClose={() => setRecordExpResultModal(null)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await onRecordExperimentResult(project.id, recordExpResultModal.experimentId, {
                status: "complete",
                actualOutcome: expOutcomeInput.trim(),
                interpretation: expInterpretationInput.trim(),
              });
              setRecordExpResultModal(null);
              setExpOutcomeInput("");
              setExpInterpretationInput("");
              onNotice("Experiment outcome recorded and verified evidence created.");
            }}
            className="form-grid"
          >
            <label>
              <span>Actual Outcome</span>
              <textarea
                required
                rows={2}
                value={expOutcomeInput}
                onChange={(e) => setExpOutcomeInput(e.target.value)}
                placeholder="e.g. 5 out of 10 respondents agreed to a pilot trial."
              />
            </label>

            <label>
              <span>Interpretation</span>
              <textarea
                required
                rows={2}
                value={expInterpretationInput}
                onChange={(e) => setExpInterpretationInput(e.target.value)}
                placeholder="e.g. Strong demand verified; next step is pricing discovery."
              />
            </label>

            <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", marginTop: "10px" }}>
              <button type="button" onClick={() => setRecordExpResultModal(null)}>
                Cancel
              </button>
              <button type="submit" className="primary-action" disabled={isWorking}>
                Save Outcome & Evidence
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

import {
  Beaker,
  Check,
  Clock,
  Coins,
  Compass,
  Copy,
  Edit2,
  Edit3,
  ExternalLink,
  Globe,
  Lock,
  Mail,
  MailCheck,
  MessageSquare,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Target,
  Users,
  Wand2,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { BusinessProject } from "../../domain/project";
import type { BusinessCategory, IcpProfile, OutreachMessageReviewState, Prospect, ProspectState } from "../../domain/demand";
import { classifyExperimentResult, type Experiment, type ExperimentStatus, type ValidationLandingPage, VALID_EXPERIMENT_TRANSITIONS } from "../../domain/experiment";
import { EVIDENCE_DIMENSION_LABELS, type EvidenceKind } from "../../domain/evidence";
import { DESK_RESEARCH_CERTAINTY_CAP, isRealObservedEvidence } from "../../domain/certainty";
import { getValidationStrategy } from "../../domain/validationStrategy";
import { resolveAudienceLabel } from "../../domain/audience";
import type { FeatureKey } from "../../domain/entitlements";
import { useSubscription } from "../../hooks/useSubscription";
import { FeatureGateModal } from "../../components/ui/FeatureGate";
import { DataProvenanceBadge } from "../../components/ui/ProvenanceBadge";
import type {
  BulkUpdateProspectsPayload,
  CreateCampaignPayload,
  CreateExperimentPayload,
  CreateProspectPayload,
  DraftOutreachMessagePayload,
  DraftOutreachMessageResponse,
  LandingMetricsPayload,
  RecordExperimentPayload,
  ReplyPayload,
  SaveOutreachMessagePayload,
  UpdateExperimentPayload,
} from "../../services/contracts";
import { Modal } from "../../components/ui/Modal";
import { Button } from "../../components/ui/Button";
import { OutreachTrackingPanel } from "./components/OutreachTrackingPanel";
import { activeProjectService, usesMockServices } from "../../services/serviceFactory";
import { FilterBar } from "../../components/ui/FilterBar";
import { DropdownSelect } from "../../components/ui/DropdownSelect";
import { LandingPagePreviewFrame } from "./components/LandingPagePreviewFrame";
import { ValidationStudioDrawer } from "./components/ValidationStudioDrawer";
import { RecordLandingPageMetricsModal } from "./components/RecordLandingPageMetricsModal";
import { CreateExperimentModal } from "./components/CreateExperimentModal";
import { EditExperimentModal } from "./components/EditExperimentModal";
import { EditIcpModal } from "./components/EditIcpModal";
import { OutreachMessageDrawer } from "./components/OutreachMessageDrawer";
import {
  OutboundPitchReviewModal,
  type OutboundPitchDispatchPayload,
  resolveProspectContactName,
} from "./components/OutboundPitchReviewModal";
import { parseInboundReply, REPLY_SYNTHESIS_PRESETS } from "./replySynthesizer";
import { useAutonomousReplySynthesizer } from "./useAutonomousReplySynthesizer";
import { CustomDomainCard } from "./components/CustomDomainCard";
import { CampaignDeliveryPanel } from "./components/CampaignDeliveryPanel";
import type { DeliveryLog, DispatchStartedResult } from "../../services/contracts";

interface ValidationViewProps {
  project: BusinessProject;
  isWorking: boolean;
  canEdit?: boolean;
  canSend?: boolean;
  onNavigate?: (path: string) => void;
  onApproveCampaign?: (projectId: string, campaignId: string) => Promise<BusinessProject>;
  onRecordCampaignReplies?: (projectId: string, campaignId: string, replies: ReplyPayload[]) => Promise<BusinessProject>;
  onSynthesizeReplies?: (projectId: string) => Promise<BusinessProject>;
  onUpdateLandingPage?: (projectId: string, pageId: string, updates: Partial<ValidationLandingPage>) => Promise<BusinessProject>;
  onPublishLandingPage?: (projectId: string, pageId: string) => Promise<BusinessProject>;
  onReconcileCampaignDelivery?: (projectId: string, campaignId: string, deliveryId: string, payload: import("../../services/contracts").ReconcileDeliveryPayload) => Promise<void>;
  onRetryCampaignDelivery?: (projectId: string, campaignId: string, deliveryId: string, attemptCount: number) => Promise<void>;
  onUnpublishLandingPage?: (projectId: string, pageId: string) => Promise<BusinessProject>;
  onRecordLandingPageMetrics?: (projectId: string, pageId: string, metrics: LandingMetricsPayload) => Promise<BusinessProject>;
  onRecordExperimentResult?: (projectId: string, experimentId: string, payload: RecordExperimentPayload) => Promise<BusinessProject>;
  onCreateExperiment?: (projectId: string, payload: CreateExperimentPayload) => Promise<BusinessProject>;
  onUpdateExperiment?: (projectId: string, experimentId: string, updates: UpdateExperimentPayload) => Promise<BusinessProject>;
  onUpdateExperimentStatus?: (projectId: string, experimentId: string, status: ExperimentStatus) => Promise<BusinessProject>;
  onDuplicateExperiment?: (projectId: string, experimentId: string) => Promise<BusinessProject>;
  onCreateProspect?: (projectId: string, payload: CreateProspectPayload) => Promise<BusinessProject>;
  onCreateCampaign?: (projectId: string, payload?: CreateCampaignPayload) => Promise<BusinessProject>;
  onDraftOutreachMessage?: (
    projectId: string,
    prospectId: string,
    payload?: DraftOutreachMessagePayload
  ) => Promise<DraftOutreachMessageResponse>;
  onDiscoverProspects?: (projectId: string) => Promise<BusinessProject>;
  onUpdateProspectState?: (
    projectId: string,
    prospectId: string,
    state: ProspectState,
    verificationState?: "synthetic" | "needs_review" | "verified" | "failed",
    recipientEmail?: string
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
  onDispatchCampaign?: (projectId: string, campaignId: string) => Promise<DispatchStartedResult>;
  onGetCampaignDeliveryStatus?: (projectId: string, campaignId: string) => Promise<DeliveryLog[]>;
  onRefreshProject?: () => Promise<void>;
  onNotice: (message: string) => void;
}

type ValidationTab = "plan" | "prospects" | "outreach" | "replies" | "landing_pages" | "experiments";

const LANDING_PAGE_EXPERIMENT_TYPES: Experiment["type"][] = [
  "landing_page",
  "waitlist",
  "pricing",
  "ad",
  "preorder",
];

export function ValidationView({
  project,
  isWorking,
  canEdit = true,
  canSend = true,
  onNavigate,
  onApproveCampaign,
  onRecordCampaignReplies,
  onSynthesizeReplies,
  onUpdateLandingPage,
  onPublishLandingPage,
  onReconcileCampaignDelivery,
  onRetryCampaignDelivery,
  onUnpublishLandingPage,
  onRecordLandingPageMetrics,
  onRecordExperimentResult,
  onCreateExperiment,
  onUpdateExperiment,
  onUpdateExperimentStatus,
  onDuplicateExperiment,
  onCreateProspect,
  onCreateCampaign,
  onDraftOutreachMessage,
  onDiscoverProspects,
  onUpdateProspectState,
  onBulkUpdateProspects,
  onSaveOutreachMessage,
  onUpdateOutreachMessageState,
  onUpdateIcp,
  onUpdateValidationCategory,
  onDispatchCampaign,
  onGetCampaignDeliveryStatus,
  onRefreshProject,
  onNotice,
}: ValidationViewProps) {
  const { subscription, refresh: refreshSubscription } = useSubscription();
  const [gateFeature, setGateFeature] = useState<FeatureKey | null>(null);
  const currentTier = project.effectiveTier ?? subscription?.tier ?? "free";
  const isFreeTier = currentTier === "free";

  const [activeTab, setActiveTab] = useState<ValidationTab>("experiments");
  const [selectedCategory, setSelectedCategory] = useState<BusinessCategory>(project.validationRoute.category);
  useEffect(() => {
    setSelectedCategory(project.validationRoute.category);
  }, [project.id, project.validationRoute.category]);
  const [selectedProspectState, setSelectedProspectState] = useState<string>("all");
  const [prospectSearch, setProspectSearch] = useState("");
  const [recipientEmailDrafts, setRecipientEmailDrafts] = useState<Record<string, string>>({});
  const [showBulkEmailPaste, setShowBulkEmailPaste] = useState(false);
  const [bulkEmailInput, setBulkEmailInput] = useState("");
  const [newProspectName, setNewProspectName] = useState("");
  const [newProspectCompany, setNewProspectCompany] = useState("");
  const [newProspectRole, setNewProspectRole] = useState("");
  const [newProspectEmail, setNewProspectEmail] = useState("");
  const [newProspectMarkVerified, setNewProspectMarkVerified] = useState(true);
  const [isCreatingCampaign, setIsCreatingCampaign] = useState(false);
  const [confirmApproveAndDispatch, setConfirmApproveAndDispatch] = useState(false);
  const [isDiscoveringProspects, setIsDiscoveringProspects] = useState(false);
  const [prospectDiscoveryError, setProspectDiscoveryError] = useState<string | null>(null);

  // Multi-select state for prospects
  const [selectedProspectIds, setSelectedProspectIds] = useState<string[]>([]);
  const [isPitchReviewOpen, setIsPitchReviewOpen] = useState(false);
  const [activeDrawerProspect, setActiveDrawerProspect] = useState<Prospect | null>(null);
  const [editingExperiment, setEditingExperiment] = useState<Experiment | null>(null);

  // Autonomous Reply Synthesizer state
  const [synthesizerInput, setSynthesizerInput] = useState("");
  const [synthesizerProspectId, setSynthesizerProspectId] = useState("");
  const [synthesizerSimulated, setSynthesizerSimulated] = useState(false);
  const replySynthesizer = useAutonomousReplySynthesizer({
    projectId: project.id,
    campaignId: project.campaigns[0]?.id ?? "",
    onRecordCampaignReplies,
    onNotice,
  });

  // Delivery log state per campaign
  const [deliveryLogs, setDeliveryLogs] = useState<Record<string, DeliveryLog[]>>({});
  const [isLoadingDelivery, setIsLoadingDelivery] = useState<Record<string, boolean>>({});
  const [deliveryErrors, setDeliveryErrors] = useState<Record<string, boolean>>({});
  const [isDispatching, setIsDispatching] = useState<Record<string, boolean>>({});
  const loadedDelivery = useRef(new Set<string>());

  const handleFetchDelivery = useCallback(async (campaignId: string, refreshProject = false) => {
    if (!onGetCampaignDeliveryStatus) return;
    setIsLoadingDelivery((prev) => ({ ...prev, [campaignId]: true }));
    setDeliveryErrors((prev) => ({ ...prev, [campaignId]: false }));
    try {
      const logs = await onGetCampaignDeliveryStatus(project.id, campaignId);
      setDeliveryLogs((prev) => ({ ...prev, [campaignId]: logs }));
      if (refreshProject) await onRefreshProject?.();
    } catch (e) {
      console.error("Failed to load delivery logs for campaign " + campaignId, e);
      setDeliveryErrors((prev) => ({ ...prev, [campaignId]: true }));
    } finally {
      setIsLoadingDelivery((prev) => ({ ...prev, [campaignId]: false }));
    }
  }, [onGetCampaignDeliveryStatus, onRefreshProject, project.id]);

  useEffect(() => {
    if (activeTab !== "outreach" || !onGetCampaignDeliveryStatus) return;
    for (const campaign of project.campaigns) {
      const key = `${project.id}:${campaign.id}`;
      if (loadedDelivery.current.has(key)) continue;
      loadedDelivery.current.add(key);
      void handleFetchDelivery(campaign.id);
    }
  }, [activeTab, handleFetchDelivery, onGetCampaignDeliveryStatus, project.campaigns, project.id]);

  async function handleDispatch(campaignId: string) {
    if (!onDispatchCampaign) return;
    const campaign = project.campaigns.find((item) => item.id === campaignId);
    if (campaign && hasUnverifiedRecipients(campaign)) {
      onNotice("Enter and verify a recipient email for every ready prospect before dispatch.");
      return;
    }
    setIsDispatching((prev) => ({ ...prev, [campaignId]: true }));
    try {
      const result = await onDispatchCampaign(project.id, campaignId);
      onNotice(`Outreach dispatch started: ${result.queuedCount} emails enqueued.`);
      await handleFetchDelivery(campaignId);
    } catch (err: unknown) {
      onNotice(`Dispatch failed: ${err instanceof Error ? err.message : "Unknown error"}`);
    } finally {
      setIsDispatching((prev) => ({ ...prev, [campaignId]: false }));
    }
  }

  function hasUnverifiedRecipients(campaign: BusinessProject["campaigns"][number]) {
    return campaign.readyProspectIds.some((id) => {
      const prospect = project.prospects.find((item) => item.id === id);
      const unsavedEmail = recipientEmailDrafts[id];
      return !prospect?.recipientEmail || prospect.verificationState !== "verified" ||
        (unsavedEmail !== undefined && unsavedEmail.trim().toLowerCase() !== prospect.recipientEmail.toLowerCase());
    });
  }

  // Modals state
  const [ingestReplyModal, setIngestReplyModal] = useState<{ campaignId: string } | null>(null);
  const [replyLabelSelect, setReplyLabelSelect] = useState<ReplyPayload["label"]>("interview_accepted");
  const [replyQuoteText, setReplyQuoteText] = useState("");

  const [recordLpMetricsModal, setRecordLpMetricsModal] = useState<{ pageId: string } | null>(null);
  const [isCreateExpOpen, setIsCreateExpOpen] = useState(false);
  const [isEditIcpOpen, setIsEditIcpOpen] = useState(false);

  const [recordExpResultModal, setRecordExpResultModal] = useState<{ experimentId: string; hypothesis: string } | null>(null);
  const [confirmApproveBatchId, setConfirmApproveBatchId] = useState<string | null>(null);
  const [expOutcomeInput, setExpOutcomeInput] = useState("");
  const [expInterpretationInput, setExpInterpretationInput] = useState("");
  const [observedValue, setObservedValue] = useState(0);
  const [observedSampleSize, setObservedSampleSize] = useState(0);
  const [resultEvidenceKind, setResultEvidenceKind] = useState<EvidenceKind>("customer_statement");
  const [resultSourceUrl, setResultSourceUrl] = useState("");
  const selectedResultExperiment = project.experiments.find((experiment) => experiment.id === recordExpResultModal?.experimentId);
  const measuredOutcome = classifyExperimentResult(selectedResultExperiment?.decisionRule, observedValue, observedSampleSize);
  const [copiedSlug, setCopiedSlug] = useState(false);

  function buildExperimentOutcomeDefaults(exp: Experiment, val: number, sample: number) {
    const rate = sample > 0 ? ((val / sample) * 100).toFixed(1) : "0.0";
    const ruleResult = classifyExperimentResult(exp.decisionRule, val, sample);
    const metricLabel = exp.metrics?.[0]?.label || exp.type.replaceAll("_", " ");
    const outcomeText = `${val} out of ${sample} target buyers (${rate}%) completed ${metricLabel.toLowerCase()}.`;
    const interpretationText =
      ruleResult === "success"
        ? `Meets the predeclared success threshold (≥${exp.decisionRule?.successThreshold ?? val}). Validates demand for "${exp.hypothesis}".`
        : ruleResult === "failure"
        ? `Falls at or below the failure threshold (≤${exp.decisionRule?.failureThreshold ?? 0}). Suggests "${exp.hypothesis}" needs a positioning or ICP pivot.`
        : `Captured ${val}/${sample} positive actions; additional buyer sample volume is needed for a conclusive decision.`;
    return { outcomeText, interpretationText };
  }

  function openRecordExperimentModal(exp: Experiment) {
    const lp = project.landingPages[0];
    let defaultVal = exp.decisionRule?.successThreshold ?? 3;
    let defaultSample = exp.decisionRule?.minimumSampleSize ?? 10;

    if (LANDING_PAGE_EXPERIMENT_TYPES.includes(exp.type) && lp && ((lp.visitorCount ?? 0) > 0 || (lp.signupCount ?? 0) > 0)) {
      defaultSample = lp.visitorCount || defaultSample;
      defaultVal = lp.signupCount ?? 0;
    } else if (project.replyInsights.length > 0 || project.prospects.some((p) => p.state === "contacted" || p.state === "interested")) {
      const positiveReplies = project.replyInsights
        .filter((r) => ["interview_accepted", "pilot_interest", "positive"].includes(r.label))
        .reduce((sum, r) => sum + r.count, 0);
      const totalContacted =
        project.prospects.filter((p) => p.state === "contacted" || p.state === "interested").length ||
        project.replyInsights.reduce((sum, r) => sum + r.count, 0);
      if (totalContacted > 0) {
        defaultVal = positiveReplies;
        defaultSample = totalContacted;
      }
    }

    const { outcomeText, interpretationText } = buildExperimentOutcomeDefaults(exp, defaultVal, defaultSample);
    setObservedValue(defaultVal);
    setObservedSampleSize(defaultSample);
    setExpOutcomeInput(exp.actualOutcome || outcomeText);
    setExpInterpretationInput(exp.interpretation || interpretationText);
    setRecordExpResultModal({
      experimentId: exp.id,
      hypothesis: exp.hypothesis,
    });
  }

  // Centralized Validation Strategy
  const strategyProfile = getValidationStrategy(project.validationRoute.category);
  const isProspectWorkflow = strategyProfile.supportsProspectWorkflow;
  const selectedStrategy = getValidationStrategy(selectedCategory);
  const signalMatch = selectedStrategy.primarySignal.match(/^([^(]+)(?:\((.*)\))?$/);
  const signalRating = signalMatch ? signalMatch[1].trim() : selectedStrategy.primarySignal;
  const signalDetail = signalMatch && signalMatch[2] ? signalMatch[2].trim() : "";

  // Landing page editing state
  const firstPage = project.landingPages[0];
  const hasCustomerSignals = project.replyInsights.some((insight) => insight.count > 0);
  const shouldPromptOutreach = Boolean(
    isProspectWorkflow && project.icp && project.prospects.length > 0 && !hasCustomerSignals
  );
  const hasDemandExperiment = project.experiments.some(
    (experiment) =>
      LANDING_PAGE_EXPERIMENT_TYPES.includes(experiment.type) && experiment.status !== "complete"
  );
  const isReadyForLandingPage = project.decision === "test_demand" || hasDemandExperiment;
  const hasLiveLandingPage = firstPage?.state === "published" || firstPage?.state === "published_mock";
  const shouldPromptLandingPage = isReadyForLandingPage && !hasLiveLandingPage;
  const defaultCta: ValidationLandingPage["cta"] = strategyProfile.defaultCta;
  const defaultPricing = strategyProfile.defaultPricing;

  const editingHeadline = firstPage?.headline || `Validate ${project.name}: Painless workflow for ${project.targetCustomer}`;
  const editingSubheadline = firstPage?.subheadline || `Designed for ${project.targetCustomer}. ${project.currentHypothesis?.statement ?? ""}`;
  const editingAudience = firstPage?.audience || project.targetCustomer;
  const editingValueProp = firstPage?.valueProposition || "Eliminate manual overhead. Fast setup. Proven ROI for early adopters.";
  const editingCta = firstPage?.cta || defaultCta;
  const editingPricingSignal = firstPage?.pricingSignal || defaultPricing;

  // Validation Studio Drawer state
  const [isStudioDrawerOpen, setIsStudioDrawerOpen] = useState(false);
  const [studioInitialTab, setStudioInitialTab] = useState<"copy" | "brand">("copy");
  const [liveStudioDraft, setLiveStudioDraft] = useState<Partial<{
    headline: string;
    subheadline: string;
    audience: string;
    valueProposition: string;
    cta: ValidationLandingPage["cta"];
    pricingSignal: string;
  }>>({});

  function openEditPageModal() {
    if (!firstPage) return;
    setStudioInitialTab("copy");
    setIsStudioDrawerOpen(true);
  }

  function openBrandContextStudio() {
    setStudioInitialTab("brand");
    setIsStudioDrawerOpen(true);
  }

  // Filter prospects
  const filteredProspects = project.prospects.filter((p) => {
    const matchesState = selectedProspectState === "all" || p.state === selectedProspectState;
    const query = prospectSearch.trim().toLowerCase();
    const matchesSearch =
      query === "" ||
      (p.company ?? "").toLowerCase().includes(query) ||
      (p.reasonForFit ?? "").toLowerCase().includes(query);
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
    try {
      await onBulkUpdateProspects(project.id, {
        prospectIds: selectedProspectIds,
        action,
        campaignId: action === "add_to_campaign" ? campaignId : undefined,
      });
      setSelectedProspectIds([]);
      onNotice(`Updated ${selectedProspectIds.length} prospects (${action.replaceAll("_", " ")}).`);
    } catch (error: unknown) {
      onNotice(error instanceof Error ? error.message : "Could not update selected prospects.");
    }
  }

  function resolveProspectChannel(prospect: Prospect): string {
    if (prospect.channel) return prospect.channel;
    if (/construction|contractor|mep/i.test(prospect.industry)) return "Construction Finance Substack";
    if (/saas|software|tech/i.test(prospect.industry)) return "Operator Substack";
    return "LinkedIn Direct";
  }

  function formatVerificationStatus(state: Prospect["verificationState"]): string {
    if (state === "verified") return "Verified";
    if (state === "needs_review") return "Needs Review";
    if (state === "failed") return "Failed";
    return "Synthetic";
  }

  const selectedProspects = project.prospects.filter((p) => selectedProspectIds.includes(p.id));

  async function handleConfirmPitchDispatch(payload: OutboundPitchDispatchPayload) {
    const campaignId = project.campaigns[0]?.id;
    try {
      if (onSaveOutreachMessage) {
        for (const item of payload.interpolatedMessages) {
          await onSaveOutreachMessage(project.id, {
            prospectId: item.prospectId,
            campaignId,
            subject: item.subject,
            body: item.body,
            reviewState: "approved",
          });
        }
      }
      if (onBulkUpdateProspects && selectedProspectIds.length > 0) {
        await onBulkUpdateProspects(project.id, {
          prospectIds: selectedProspectIds,
          action: "approve",
        });
        if (campaignId) {
          await onBulkUpdateProspects(project.id, {
            prospectIds: selectedProspectIds,
            action: "add_to_campaign",
            campaignId,
          });
        }
      }
      setSelectedProspectIds([]);
      setIsPitchReviewOpen(false);
      onNotice(
        `Dispatched batch outreach (${payload.interpolatedMessages.length} personalized pitch${payload.interpolatedMessages.length === 1 ? "" : "es"} queued).`
      );
    } catch (error: unknown) {
      onNotice(error instanceof Error ? error.message : "Could not dispatch outreach batch.");
    }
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
      {/* Guided validation steps. Less-used tools live in the final selector. */}
      <nav
        className="tab-bar validation-sub-tabs"
        aria-label="Validation workflow"
        style={{
          marginBottom: "18px",
          alignItems: "center",
        }}
      >
        <button
          type="button"
          className={`press-spring ${activeTab === "plan" ? "is-active" : ""}`}
          onClick={() => setActiveTab("plan")}
          style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
        >
          <Compass size={14} style={{ opacity: activeTab === "plan" ? 1 : 0.7 }} />
          <span>1. Configure test</span>
        </button>

        {isProspectWorkflow && (
          <button
            type="button"
            className={`press-spring ${activeTab === "prospects" ? "is-active" : ""}`}
            onClick={() => setActiveTab("prospects")}
            style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
          >
            <Users size={14} style={{ opacity: activeTab === "prospects" ? 1 : 0.7 }} />
            <span>2. Choose audience</span>
            <span
              className="tabular"
              style={{
                fontSize: "11px",
                padding: "1px 6px",
                borderRadius: "999px",
                background: activeTab === "prospects" ? "var(--accent-soft, rgba(0,113,227,0.12))" : "var(--surface-subtle)",
                color: activeTab === "prospects" ? "var(--accent, #0071e3)" : "var(--muted)",
                fontWeight: 700,
                marginLeft: "2px",
                fontVariantNumeric: "tabular-nums",
              }}
            >
              {project.prospects.length}
            </span>
          </button>
        )}

        {isProspectWorkflow && project.icp && (
          <button
            type="button"
            className={`press-spring ${activeTab === "outreach" ? "is-active" : ""}`}
            onClick={() => setActiveTab("outreach")}
            style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
          >
            <Mail size={14} style={{ opacity: activeTab === "outreach" ? 1 : 0.7 }} />
            <span>3. Launch outreach</span>
            <span
              className="tabular"
              style={{
                fontSize: "11px",
                padding: "1px 6px",
                borderRadius: "999px",
                background: activeTab === "outreach" ? "var(--accent-soft, rgba(0,113,227,0.12))" : "var(--surface-subtle)",
                color: activeTab === "outreach" ? "var(--accent, #0071e3)" : "var(--muted)",
                fontWeight: 700,
                marginLeft: "2px",
                fontVariantNumeric: "tabular-nums",
              }}
            >
              {project.campaigns.length}
            </span>
          </button>
        )}

        {isProspectWorkflow && (
          <button
            type="button"
            className={`press-spring ${activeTab === "replies" ? "is-active" : ""}`}
            onClick={() => setActiveTab("replies")}
            style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
          >
            <MessageSquare size={14} style={{ opacity: activeTab === "replies" ? 1 : 0.7 }} />
            <span>4. Read signals</span>
            <span
              className="tabular"
              style={{
                fontSize: "11px",
                padding: "1px 6px",
                borderRadius: "999px",
                background: activeTab === "replies" ? "var(--accent-soft, rgba(0,113,227,0.12))" : "var(--surface-subtle)",
                color: activeTab === "replies" ? "var(--accent, #0071e3)" : "var(--muted)",
                fontWeight: 700,
                marginLeft: "2px",
                fontVariantNumeric: "tabular-nums",
              }}
            >
              {project.replyInsights.length}
            </span>
          </button>
        )}

        <button
          type="button"
          className={`press-spring ${activeTab === "landing_pages" ? "is-active" : ""}`}
          onClick={() => setActiveTab("landing_pages")}
          style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
        >
          <Globe size={14} style={{ opacity: activeTab === "landing_pages" ? 1 : 0.7 }} />
          <span>Landing page</span>
          <span
            className="tabular"
            style={{
              fontSize: "11px",
              padding: "1px 6px",
              borderRadius: "999px",
              background: activeTab === "landing_pages" ? "var(--accent-soft, rgba(0,113,227,0.12))" : "var(--surface-subtle)",
              color: activeTab === "landing_pages" ? "var(--accent, #0071e3)" : "var(--muted)",
              fontWeight: 700,
              marginLeft: "2px",
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {project.landingPages.length}
          </span>
        </button>

        <button
          type="button"
          className={`press-spring ${activeTab === "experiments" ? "is-active" : ""}`}
          onClick={() => setActiveTab("experiments")}
          style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
        >
          <Beaker size={14} style={{ opacity: activeTab === "experiments" ? 1 : 0.7 }} />
          <span>Experiments</span>
          <span
            className="tabular"
            style={{
              fontSize: "11px",
              padding: "1px 6px",
              borderRadius: "999px",
              background: activeTab === "experiments" ? "var(--accent-soft, rgba(0,113,227,0.12))" : "var(--surface-subtle)",
              color: activeTab === "experiments" ? "var(--accent, #0071e3)" : "var(--muted)",
              fontWeight: 700,
              marginLeft: "2px",
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {project.experiments.length}
          </span>
        </button>

        {/* Visually hidden native select preserving legacy test selector contract */}
        <select
          aria-label="More validation tools"
          value={activeTab === "landing_pages" ? "landing_pages" : ""}
          onChange={(e) => {
            if (e.target.value) setActiveTab(e.target.value as ValidationTab);
          }}
          tabIndex={-1}
          style={{
            position: "absolute",
            width: "1px",
            height: "1px",
            padding: 0,
            margin: "-1px",
            overflow: "hidden",
            clip: "rect(0, 0, 0, 0)",
            whiteSpace: "nowrap",
            border: 0,
            opacity: 0,
            pointerEvents: "none",
          }}
        >
          <option value="">More tools</option>
          <option value="landing_pages">Landing page</option>
        </select>
      </nav>

      {/* 1. VALIDATION STRATEGY */}
      {activeTab === "plan" && (
        <section className="panel">
          <header className="panel-header">
            <div>
              <h2>Validation Strategy</h2>
              <span>Category recommendations & test blueprint</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <span className="status status-promising">{project.validationRoute.label}</span>
              {selectedStrategy.supportsProspectWorkflow && project.icp && (
                <span className="status status-promising" style={{ fontSize: "11px" }}>
                  Outreach Ready
                </span>
              )}
            </div>
          </header>

          <div className="panel-body" style={{ padding: "18px 20px", display: "flex", flexDirection: "column", gap: "16px" }}>
            {/* Category Selector Control Bar */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "16px",
                flexWrap: "wrap",
                padding: "12px 16px",
                background: "var(--surface-subtle)",
                borderRadius: "12px",
                border: "1px solid var(--line)",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
                <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                  <span style={{ fontSize: "11px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em", color: "var(--muted)" }}>
                    Validation Category
                  </span>
                  <span style={{ fontSize: "12px", color: "var(--faint)" }}>
                    Tune archetype & recommended tests
                  </span>
                </div>
                <div style={{ width: "260px" }}>
                  <DropdownSelect
                    value={selectedCategory}
                    onChange={(val) => {
                      const nextCategory = val as BusinessCategory;
                      setSelectedCategory(nextCategory);
                      if (onUpdateValidationCategory) {
                        void onUpdateValidationCategory(project.id, nextCategory)
                          .then(() => onNotice("Business category updated."))
                          .catch((error: unknown) =>
                            onNotice(error instanceof Error ? error.message : "Could not update business category.")
                          );
                      }
                    }}
                    options={categories.map((cat) => {
                      const strat = getValidationStrategy(cat.id);
                      return {
                        value: cat.id,
                        label: cat.label,
                        badge: strat.strategyType.toUpperCase(),
                        badgeColor:
                          strat.strategyType === "b2b"
                            ? "#0071e3"
                            : strat.strategyType === "b2c"
                            ? "#34c759"
                            : strat.strategyType === "marketplace"
                            ? "#ff9500"
                            : "#af52de",
                        description: strat.primaryMethod,
                      };
                    })}
                    variant="default"
                    size="sm"
                    ariaLabel="Validation category selector"
                  />
                </div>
              </div>

              {/* Actionable Strategy Context */}
              <div style={{ flex: "1 1 300px", minWidth: "240px" }}>
                <p style={{ margin: 0, fontSize: "12.5px", lineHeight: 1.45, color: "var(--ink)" }}>
                  <strong style={{ fontWeight: 600, color: "var(--accent)" }}>Focus: </strong>
                  {selectedStrategy.strategy}
                </p>
              </div>
            </div>

            {/* 4 Focused Strategy Metric Cards with perfect fitment */}
            <div className="summary-grid compact">
              <div className="metric">
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <span>Best Test</span>
                  <Target size={14} style={{ color: "var(--accent)", opacity: 0.8 }} />
                </div>
                <strong style={{ fontSize: "15px" }}>{selectedStrategy.primaryMethod}</strong>
                <small className="metric-hint">Primary validation vehicle</small>
              </div>

              <div className="metric">
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <span>Signal Quality</span>
                  <Sparkles size={14} style={{ color: "var(--good)", opacity: 0.8 }} />
                </div>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                    <span
                      className={`status status-${
                        signalRating.toLowerCase().includes("high")
                          ? "promising"
                          : signalRating.toLowerCase().includes("medium")
                          ? "unknown"
                          : "weak"
                      }`}
                      style={{ fontSize: "11px", fontWeight: 700, padding: "2px 8px" }}
                    >
                      {signalRating}
                    </span>
                    {signalDetail && (
                      <span style={{ fontSize: "12px", color: "var(--ink)", fontWeight: 600 }}>
                        {signalDetail}
                      </span>
                    )}
                  </div>
                </div>
                <small className="metric-hint">Confidence level & source</small>
              </div>

              <div className="metric">
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <span>Estimated Cost</span>
                  <Coins size={14} style={{ color: "var(--muted)", opacity: 0.8 }} />
                </div>
                <strong>$0</strong>
                <small className="metric-hint">Zero-budget organic validation</small>
              </div>

              <div className="metric">
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <span>Effort & Turnaround</span>
                  <Clock size={14} style={{ color: "var(--warn)", opacity: 0.8 }} />
                </div>
                <strong>{selectedStrategy.cycleTime}</strong>
                <small className="metric-hint">Target cycle to decision</small>
              </div>
            </div>

            {/* Recommended Test Sequence */}
            {selectedStrategy.recommendedTests.length > 0 && (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                  flexWrap: "wrap",
                  padding: "10px 14px",
                  background: "rgba(255, 255, 255, 0.5)",
                  borderRadius: "10px",
                  border: "1px solid var(--line)",
                }}
              >
                <span style={{ fontSize: "11px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em", color: "var(--muted)" }}>
                  Recommended Steps:
                </span>
                <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                  {selectedStrategy.recommendedTests.map((test, idx) => (
                    <span
                      key={test}
                      style={{
                        fontSize: "12px",
                        fontWeight: 500,
                        padding: "3px 10px",
                        background: "var(--surface-solid)",
                        border: "1px solid var(--line)",
                        borderRadius: "999px",
                        color: "var(--ink)",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "6px",
                      }}
                    >
                      <span style={{ fontSize: "10px", fontWeight: 700, color: "var(--accent)" }}>{idx + 1}</span>
                      {test}
                    </span>
                  ))}
                </div>
              </div>
            )}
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
                  <Button
                    type="button"
                    variant="secondary"
                    icon={<Edit3 size={12} />}
                    style={{ fontSize: "12px", padding: "4px 10px" }}
                    onClick={() => setIsEditIcpOpen(true)}
                  >
                    Edit ICP
                  </Button>
                )}
              </header>
              <div className="icp-grid">
                <div className="metric">
                  <span>Company Size</span>
                  <strong style={{ fontSize: "14.5px" }}>{project.icp.companySize}</strong>
                </div>
                <div className="metric">
                  <span>Geography</span>
                  <strong style={{ fontSize: "14.5px" }}>{project.icp.geography}</strong>
                </div>
                <div className="metric">
                  <span>Buyer Role</span>
                  <strong style={{ fontSize: "14.5px" }}>{project.icp.buyerRole}</strong>
                </div>
                <div className="metric">
                  <span>Revenue</span>
                  <strong style={{ fontSize: "14.5px" }}>{project.icp.revenueRange}</strong>
                </div>
              </div>
              <p className="panel-copy" style={{ padding: "0 20px 16px 20px", margin: 0 }}>
                <strong>Likely Pain:</strong> {project.icp.likelyPain}
              </p>
            </section>
          )}

          {shouldPromptOutreach && (
            <section
              className="panel"
              aria-labelledby="outreach-next-step-title"
              style={{
                padding: "16px 20px",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "16px",
                flexWrap: "wrap",
                borderColor: "rgba(0, 113, 227, 0.28)",
                background: "var(--accent-soft, rgba(0, 113, 227, 0.06))",
              }}
            >
              <div style={{ display: "flex", alignItems: "flex-start", gap: "12px", flex: "1 1 360px" }}>
                <Mail size={18} color="var(--accent)" aria-hidden="true" style={{ marginTop: "2px", flex: "0 0 auto" }} />
                <div>
                  <strong id="outreach-next-step-title" style={{ display: "block", fontSize: "14px", marginBottom: "3px" }}>
                    Turn your ICP into customer conversations
                  </strong>
                  <span style={{ display: "block", fontSize: "12.5px", color: "var(--muted)", lineHeight: 1.45 }}>
                    Contact matched prospects to collect direct problem, urgency, and buying-intent signals.
                  </span>
                </div>
              </div>
              <Button
                type="button"
                variant="primary"
                icon={<Mail size={14} />}
                onClick={() => setActiveTab("outreach")}
              >
                Start outreach
              </Button>
            </section>
          )}

          <section className="panel">
            <header className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
              <div>
                <h2>Add &amp; Discover Prospects</h2>
                <span>Add a target buyer manually or discover ICP-matched prospects</span>
              </div>
              {onDiscoverProspects && (
                <Button
                  type="button"
                  variant="primary"
                  icon={<Sparkles size={13} />}
                  disabled={!canEdit || isWorking || isDiscoveringProspects}
                  onClick={async () => {
                    setProspectDiscoveryError(null);
                    setIsDiscoveringProspects(true);
                    try {
                      await onDiscoverProspects(project.id);
                      onNotice("Discovered ICP prospects.");
                    } catch (error: unknown) {
                      const msg = error instanceof Error ? error.message : "Could not discover ICP prospects.";
                      setProspectDiscoveryError(msg);
                      onNotice(msg);
                    } finally {
                      setIsDiscoveringProspects(false);
                    }
                  }}
                >
                  {isDiscoveringProspects ? "Discovering..." : "Discover ICP prospects"}
                </Button>
              )}
            </header>

            {prospectDiscoveryError && (
              <div
                role="alert"
                style={{
                  margin: "12px 20px 0 20px",
                  padding: "10px 14px",
                  borderRadius: "8px",
                  border: "1px solid rgba(217, 48, 37, 0.35)",
                  background: "rgba(217, 48, 37, 0.08)",
                  fontSize: "12.5px",
                  color: "var(--bad, #b42318)",
                }}
              >
                {prospectDiscoveryError}
              </div>
            )}

            {onCreateProspect && (
              <form
                aria-label="Add prospect form"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const name = newProspectName.trim();
                  const company = newProspectCompany.trim();
                  const role = newProspectRole.trim();
                  const email = newProspectEmail.trim();
                  if (!name || !company || !role) {
                    onNotice("Name, company, and role are required.");
                    return;
                  }
                  try {
                    const previousIds = new Set(project.prospects.map((p) => p.id));
                    const updatedProject = await onCreateProspect(project.id, {
                      name,
                      company,
                      role,
                      ...(email ? { email } : {}),
                    });
                    if (email && newProspectMarkVerified && onUpdateProspectState && updatedProject?.prospects) {
                      const createdProspect = updatedProject.prospects.find(
                        (p) => !previousIds.has(p.id) && p.recipientEmail?.toLowerCase() === email.toLowerCase()
                      );
                      if (createdProspect && createdProspect.verificationState !== "verified") {
                        await onUpdateProspectState(updatedProject.id, createdProspect.id, "approved", "verified", email);
                      }
                    }
                    setNewProspectName("");
                    setNewProspectCompany("");
                    setNewProspectRole("");
                    setNewProspectEmail("");
                    setNewProspectMarkVerified(true);
                    onNotice(`Added ${name} (${company}) to prospects.`);
                  } catch (error: unknown) {
                    onNotice(error instanceof Error ? error.message : "Could not add prospect.");
                  }
                }}
                style={{
                  padding: "16px 20px",
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
                  gap: "10px",
                  alignItems: "end",
                }}
              >
                <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px" }}>
                  <span>Name</span>
                  <input
                    type="text"
                    aria-label="Prospect name"
                    placeholder="e.g. Jordan Lee"
                    value={newProspectName}
                    onChange={(e) => setNewProspectName(e.target.value)}
                    required
                    disabled={!canEdit || isWorking}
                  />
                </label>
                <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px" }}>
                  <span>Company</span>
                  <input
                    type="text"
                    aria-label="Prospect company"
                    placeholder="e.g. Acme Corp"
                    value={newProspectCompany}
                    onChange={(e) => setNewProspectCompany(e.target.value)}
                    required
                    disabled={!canEdit || isWorking}
                  />
                </label>
                <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px" }}>
                  <span>Role</span>
                  <input
                    type="text"
                    aria-label="Prospect role"
                    placeholder="e.g. VP Operations"
                    value={newProspectRole}
                    onChange={(e) => setNewProspectRole(e.target.value)}
                    required
                    disabled={!canEdit || isWorking}
                  />
                </label>
                <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px" }}>
                  <span>Email (optional)</span>
                  <input
                    type="email"
                    aria-label="Prospect email (optional)"
                    placeholder="jordan@acme.com"
                    value={newProspectEmail}
                    onChange={(e) => setNewProspectEmail(e.target.value)}
                    disabled={!canEdit || isWorking}
                  />
                </label>
                {newProspectEmail.trim().length > 0 && (
                  <label style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12px", gridColumn: "1 / -1" }}>
                    <input
                      type="checkbox"
                      aria-label="Mark email as manually verified"
                      checked={newProspectMarkVerified}
                      onChange={(e) => setNewProspectMarkVerified(e.target.checked)}
                      disabled={!canEdit || isWorking}
                    />
                    <span>Mark email as manually verified</span>
                  </label>
                )}
                <Button
                  type="submit"
                  variant="secondary"
                  icon={<Plus size={13} />}
                  disabled={!canEdit || isWorking || !newProspectName.trim() || !newProspectCompany.trim() || !newProspectRole.trim()}
                >
                  Add prospect
                </Button>
              </form>
            )}

            {project.prospects.length === 0 && (
              <div
                style={{
                  margin: "0 20px 20px 20px",
                  padding: "20px",
                  borderRadius: "10px",
                  border: "1px dashed var(--line)",
                  background: "var(--surface-subtle)",
                  textAlign: "center",
                }}
              >
                <strong style={{ display: "block", fontSize: "14px", marginBottom: "4px" }}>
                  No prospects in your audience list yet
                </strong>
                <span style={{ fontSize: "12.5px", color: "var(--muted)" }}>
                  Add a target buyer using the form above or click Discover ICP prospects to find matching companies for your ICP.
                </span>
              </div>
            )}
          </section>

          {project.prospects.length > 0 && (
            <section className="panel">
              <header className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
                <div>
                  <h2>Prospect Directory</h2>
                  <span>{project.prospects.length} total prospects</span>
                </div>
                {onUpdateProspectState && (
                  <Button
                    type="button"
                    variant="secondary"
                    icon={<Mail size={12} />}
                    style={{ fontSize: "12px", padding: "4px 10px" }}
                    onClick={() => setShowBulkEmailPaste((prev) => !prev)}
                  >
                    Bulk paste emails
                  </Button>
                )}
              </header>

              {showBulkEmailPaste && onUpdateProspectState && (
                <div
                  style={{
                    margin: "12px 20px 0 20px",
                    padding: "12px 16px",
                    background: "var(--surface-subtle)",
                    border: "1px solid var(--line)",
                    borderRadius: "10px",
                    display: "flex",
                    flexDirection: "column",
                    gap: "8px",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <strong style={{ fontSize: "12.5px" }}>Bulk paste recipient emails</strong>
                    <span style={{ fontSize: "11.5px", color: "var(--muted)" }}>
                      Paste comma- or newline-separated emails to assign &amp; verify in row order
                    </span>
                  </div>
                  <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
                    <input
                      type="text"
                      aria-label="Bulk paste emails input"
                      placeholder="e.g. cfo@acme.com, finance@globex.io, ops@initech.com"
                      value={bulkEmailInput}
                      onChange={(e) => setBulkEmailInput(e.target.value)}
                      style={{ flex: "1 1 320px", fontSize: "12.5px", padding: "6px 10px" }}
                    />
                    <Button
                      type="button"
                      variant="primary"
                      disabled={!canEdit || isWorking || !bulkEmailInput.trim()}
                      style={{ fontSize: "12px", padding: "5px 12px" }}
                      onClick={async () => {
                        const emails = bulkEmailInput
                          .split(/[\s,;]+/)
                          .map((item) => item.trim())
                          .filter((item) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(item));
                        if (emails.length === 0) {
                          onNotice("No valid email addresses found in pasted text.");
                          return;
                        }
                        try {
                          const targets = filteredProspects.slice(0, emails.length);
                          const nextDrafts = { ...recipientEmailDrafts };
                          for (let i = 0; i < targets.length; i++) {
                            const p = targets[i];
                            const email = emails[i];
                            nextDrafts[p.id] = email;
                            const nextState: ProspectState =
                              p.state === "discovered" || p.state === "qualified" ? "approved" : p.state;
                            await onUpdateProspectState(project.id, p.id, nextState, "verified", email);
                          }
                          setRecipientEmailDrafts(nextDrafts);
                          setBulkEmailInput("");
                          setShowBulkEmailPaste(false);
                          onNotice(`Verified and approved ${targets.length} prospect email(s).`);
                        } catch (error: unknown) {
                          onNotice(error instanceof Error ? error.message : "Could not update prospect emails.");
                        }
                      }}
                    >
                      Apply &amp; Verify ({bulkEmailInput.split(/[\s,;]+/).filter((item) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(item.trim())).length})
                    </Button>
                  </div>
                </div>
              )}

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

              {/* Bulk Actions & Pitch Review Bar */}
              {selectedProspectIds.length > 0 && (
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
                    transition: "all 0.2s ease",
                  }}
                >
                  <span style={{ fontSize: "13px", fontWeight: 700, color: "var(--accent)" }} className="tabular">
                    {selectedProspectIds.length} selected
                  </span>
                  <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                    <Button
                      type="button"
                      variant="primary"
                      icon={<Send size={13} />}
                      onClick={() => setIsPitchReviewOpen(true)}
                      disabled={!canEdit || isWorking}
                      style={{ fontSize: "12px", padding: "5px 12px" }}
                    >
                      Review Outbound Pitch ({selectedProspectIds.length} Selected)
                    </Button>
                    {onBulkUpdateProspects && (
                      <>
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={() => void handleBulkAction("approve")}
                          disabled={!canEdit || isWorking}
                          style={{ fontSize: "12px", padding: "4px 10px" }}
                        >
                          Approve Selected
                        </Button>
                        <Button
                          type="button"
                          variant="danger"
                          onClick={() => void handleBulkAction("reject")}
                          disabled={!canEdit || isWorking}
                          style={{ fontSize: "12px", padding: "4px 10px" }}
                        >
                          Reject Selected
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={() => void handleBulkAction("needs_review")}
                          disabled={!canEdit || isWorking}
                          style={{ fontSize: "12px", padding: "4px 10px" }}
                        >
                          Mark Needs Review
                        </Button>
                        {project.campaigns[0] && (
                          <Button
                            type="button"
                            variant="secondary"
                            onClick={() => void handleBulkAction("add_to_campaign")}
                            disabled={!canEdit || isWorking}
                            style={{ fontSize: "12px", padding: "4px 10px" }}
                          >
                            Add to Batch ({project.campaigns[0].name})
                          </Button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* Prospect Rows */}
              <div className="project-table" style={{ padding: "16px 20px 20px 20px", overflowX: "auto" }}>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "24px 1.35fr 1fr 1fr 110px 75px 120px 115px 125px",
                    gap: "12px",
                    alignItems: "center",
                    paddingBottom: "10px",
                    borderBottom: "1px solid var(--line)",
                    fontSize: "11px",
                    fontWeight: 700,
                    textTransform: "uppercase",
                    letterSpacing: "0.04em",
                    color: "var(--muted)",
                    minWidth: "920px",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={allFilteredSelected}
                    onChange={toggleSelectAll}
                    style={{ cursor: "pointer" }}
                    aria-label="Select all visible prospects"
                  />
                  <span>Company ({filteredProspects.length})</span>
                  <span>Key Decision Maker</span>
                  <span>Channel / Substack</span>
                  <span>Verification Status</span>
                  <span>Fit Score</span>
                  <span>Validation State</span>
                  <span>Outreach Draft</span>
                  <span style={{ textAlign: "right" }}>Action</span>
                </div>

                {filteredProspects.map((prospect) => {
                  const isChecked = selectedProspectIds.includes(prospect.id);
                  const prospectMsg = project.outreachMessages.find((m) => m.prospectId === prospect.id);
                  const decisionMaker = resolveProspectContactName(prospect);
                  const channelLabel = resolveProspectChannel(prospect);
                  const verificationLabel = formatVerificationStatus(prospect.verificationState);

                  return (
                    <div
                      className="project-row static"
                      key={prospect.id}
                      style={{
                        display: "grid",
                        gridTemplateColumns: "24px 1.35fr 1fr 1fr 110px 75px 120px 115px 125px",
                        gap: "12px",
                        alignItems: "center",
                        padding: "10px 0",
                        borderBottom: "1px solid var(--line)",
                        minWidth: "920px",
                        transition: "all 0.2s ease",
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleSelectProspect(prospect.id)}
                        style={{ cursor: "pointer" }}
                        aria-label={`Select prospect ${prospect.company}`}
                      />

                      <div>
                        <strong style={{ fontSize: "13.5px" }}>{prospect.company}</strong>
                        <span style={{ fontSize: "12px", color: "var(--muted)", display: "block" }}>
                          {prospect.reasonForFit}
                        </span>
                        {onUpdateProspectState && (
                          <div style={{ display: "flex", gap: 6, alignItems: "center", marginTop: 6, flexWrap: "wrap" }}>
                            <input
                              type="email"
                              aria-label={`Recipient email for ${prospect.company}`}
                              placeholder="Verified recipient email"
                              value={recipientEmailDrafts[prospect.id] ?? prospect.recipientEmail ?? ""}
                              onChange={(event) => setRecipientEmailDrafts((drafts) => ({ ...drafts, [prospect.id]: event.target.value }))}
                              onKeyDown={(event) => {
                                if (event.key === "Enter") {
                                  event.preventDefault();
                                  const email = (recipientEmailDrafts[prospect.id] ?? prospect.recipientEmail ?? "").trim();
                                  if (!canEdit || isWorking || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return;
                                  const nextState: ProspectState =
                                    prospect.state === "discovered" || prospect.state === "qualified"
                                      ? "approved"
                                      : prospect.state;
                                  void onUpdateProspectState(project.id, prospect.id, nextState, "verified", email)
                                    .then(() => onNotice(`Recipient email marked manually verified for ${prospect.company}.`))
                                    .catch((error: unknown) => onNotice(error instanceof Error ? error.message : "Could not save recipient email."));
                                }
                              }}
                              style={{ minWidth: 180, maxWidth: "100%", padding: "4px 8px", fontSize: "12px", borderRadius: "6px" }}
                            />
                            <Button
                              type="button"
                              variant="secondary"
                              disabled={!canEdit || isWorking || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((recipientEmailDrafts[prospect.id] ?? prospect.recipientEmail ?? "").trim())}
                              onClick={() => {
                                const email = (recipientEmailDrafts[prospect.id] ?? prospect.recipientEmail ?? "").trim();
                                const nextState: ProspectState =
                                  prospect.state === "discovered" || prospect.state === "qualified"
                                    ? "approved"
                                    : prospect.state;
                                void onUpdateProspectState(project.id, prospect.id, nextState, "verified", email)
                                  .then(() => onNotice(`Recipient email marked manually verified for ${prospect.company}.`))
                                  .catch((error: unknown) => onNotice(error instanceof Error ? error.message : "Could not save recipient email."));
                              }}
                            >
                              Save & mark manually verified
                            </Button>
                            {prospect.verificationState === "verified" && prospect.recipientEmail &&
                              (recipientEmailDrafts[prospect.id] === undefined || recipientEmailDrafts[prospect.id].trim().toLowerCase() === prospect.recipientEmail.toLowerCase()) && (
                              <span className="status status-promising">Manually verified recipient</span>
                            )}
                          </div>
                        )}
                      </div>

                      <div>
                        <strong style={{ fontSize: "12.5px", display: "block" }}>{decisionMaker}</strong>
                        <span style={{ fontSize: "11.5px", color: "var(--muted)" }}>{prospect.suggestedBuyer}</span>
                      </div>

                      <div>
                        <span className="chip" style={{ fontSize: "11px" }}>{channelLabel}</span>
                      </div>

                      <div>
                        <span
                          className={`status status-${
                            prospect.verificationState === "verified"
                              ? "strong"
                              : prospect.verificationState === "failed"
                              ? "weak"
                              : "unknown"
                          }`}
                          style={{ fontSize: "11px", display: "inline-flex", alignItems: "center", gap: "4px" }}
                        >
                          {prospect.verificationState === "verified" && <ShieldCheck size={12} />}
                          {verificationLabel}
                        </span>
                      </div>

                      <span className="num" style={{ fontSize: "12.5px", fontWeight: 600 }}>
                        {prospect.fitScore} fit
                      </span>

                      {onUpdateProspectState ? (
                        <select
                          value={prospect.state}
                          onChange={(e) =>
                            void onUpdateProspectState(
                              project.id,
                              prospect.id,
                              e.target.value as ProspectState
                            )
                              .then(() => onNotice(`Prospect state updated to ${e.target.value}.`))
                              .catch((error: unknown) =>
                                onNotice(error instanceof Error ? error.message : "Could not update prospect state.")
                              )
                          }
                          style={{ fontSize: "11.5px", padding: "4px 8px", borderRadius: "6px", height: "30px" }}
                        >
                          <option value="discovered">Discovered</option>
                          <option value="qualified">Qualified</option>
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
                          {(prospect.state ?? "discovered").replaceAll("_", " ")}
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
                          MSG: {(prospectMsg.reviewState ?? "draft").replaceAll("_", " ").toUpperCase()}
                        </span>
                      ) : (
                        <span className="status status-unknown" style={{ fontSize: "10.5px" }}>
                          NO DRAFT
                        </span>
                      )}

                      <div style={{ display: "flex", justifyContent: "flex-end" }}>
                        <Button
                          type="button"
                          variant="secondary"
                          icon={<Mail size={12} />}
                          style={{ padding: "4px 10px", fontSize: "12px" }}
                          onClick={() => setActiveDrawerProspect(prospect)}
                        >
                          {prospectMsg ? "Edit message" : "Draft message"}
                        </Button>
                      </div>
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
          {/* 3-Step Outreach Progression */}
          <section className="panel" aria-label="Outreach workflow progression">
            <div
              className="panel-body"
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                gap: "12px",
                padding: "14px 18px",
              }}
            >
              <button
                type="button"
                onClick={() => setActiveTab("prospects")}
                style={{
                  textAlign: "left",
                  padding: "10px 12px",
                  borderRadius: "10px",
                  border: "1px solid var(--line)",
                  background: "var(--surface-subtle)",
                  cursor: "pointer",
                }}
              >
                <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--muted)", textTransform: "uppercase" }}>
                  Step 1
                </div>
                <div style={{ fontSize: "13.5px", fontWeight: 600, color: "var(--ink)" }}>1) Prospects</div>
                <div style={{ fontSize: "12px", color: "var(--muted)" }}>
                  {project.prospects.filter((p) => p.recipientEmail && p.verificationState === "verified").length} verified emails
                </div>
              </button>
              <div
                style={{
                  padding: "10px 12px",
                  borderRadius: "10px",
                  border: "1px solid var(--line)",
                  background: "var(--surface-subtle)",
                }}
              >
                <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--muted)", textTransform: "uppercase" }}>
                  Step 2
                </div>
                <div style={{ fontSize: "13.5px", fontWeight: 600, color: "var(--ink)" }}>2) Messages</div>
                <div style={{ fontSize: "12px", color: "var(--muted)" }}>
                  {project.outreachMessages.filter((m) => m.reviewState === "approved" || m.reviewState === "ready").length} approved drafts
                </div>
              </div>
              <div
                style={{
                  padding: "10px 12px",
                  borderRadius: "10px",
                  border: "1px solid var(--line)",
                  background: "var(--surface-subtle)",
                }}
              >
                <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--muted)", textTransform: "uppercase" }}>
                  Step 3
                </div>
                <div style={{ fontSize: "13.5px", fontWeight: 600, color: "var(--ink)" }}>3) Send &amp; Track</div>
                <div style={{ fontSize: "12px", color: "var(--muted)" }}>
                  {project.campaigns.length} {project.campaigns.length === 1 ? "campaign" : "campaigns"}
                </div>
              </div>
            </div>
          </section>

          {project.campaigns.length === 0 && (
            <section className="panel" aria-label="Empty outreach campaigns">
              <div
                className="panel-body"
                style={{
                  padding: "24px",
                  textAlign: "center",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: "10px",
                }}
              >
                <h2 style={{ margin: 0, fontSize: "16px" }}>No Outreach Campaigns Yet</h2>
                <p style={{ margin: 0, fontSize: "13px", color: "var(--muted)", maxWidth: "460px" }}>
                  Create an outreach campaign to group approved prospect messages, run pre-flight checks, and dispatch emails.
                </p>
                <Button
                  type="button"
                  variant="primary"
                  icon={<Plus size={14} />}
                  disabled={!canEdit || isWorking || isCreatingCampaign}
                  onClick={async () => {
                    setIsCreatingCampaign(true);
                    try {
                      if (onCreateCampaign) {
                        await onCreateCampaign(project.id);
                      } else {
                        await activeProjectService.createCampaign(project.id);
                        await onRefreshProject?.();
                      }
                      onNotice("Outreach campaign created.");
                    } catch (err: unknown) {
                      onNotice(err instanceof Error ? err.message : "Could not create outreach campaign.");
                    } finally {
                      setIsCreatingCampaign(false);
                    }
                  }}
                >
                  {isCreatingCampaign ? "Creating Campaign..." : "Create Outreach Campaign"}
                </Button>
              </div>
            </section>
          )}

          {project.campaigns.map((campaign) => {
            const readyIds = campaign.readyProspectIds ?? [];
            const needsReviewIds = campaign.needsReviewProspectIds ?? [];
            const rejectedIds = campaign.rejectedProspectIds ?? [];
            const verifiedEmailsCount = readyIds.filter((id) => {
              const prospect = project.prospects.find((item) => item.id === id);
              return Boolean(prospect?.recipientEmail && prospect.verificationState === "verified");
            }).length;
            const approvedMessagesCount = project.outreachMessages.filter(
              (m) =>
                (m.campaignId === campaign.id || !m.campaignId) &&
                (m.reviewState === "approved" || m.reviewState === "ready")
            ).length;
            const isProPlus = !isFreeTier && currentTier !== "builder";

            return (
            <section className="panel" key={campaign.id}>
              <header className="panel-header">
                <div>
                  <h2>{campaign.name}</h2>
                  <span style={{ fontSize: "12px", color: "var(--muted)" }}>Outreach campaign batch dispatch</span>
                </div>
                <span className={`status status-${campaign.status === "complete" ? "strong" : campaign.status === "failed" ? "weak" : campaign.status === "approved" || campaign.status === "dispatching" ? "promising" : "unknown"}`}>
                  {(campaign.status ?? "draft").replaceAll("_", " ").toUpperCase()}
                </span>
              </header>
              <div className="campaign-grid">
                <div className="campaign-summary">
                  <p>{campaign.valueProposition}</p>
                  <div className="campaign-ask-badge">
                    <Target size={13} />
                    <span><strong>Validation Ask:</strong> {campaign.ask}</span>
                  </div>
                </div>
                <div className="campaign-metrics">
                  <div className="metric metric-promising">
                    <span>Ready / Approved</span>
                    <strong>{readyIds.length}</strong>
                  </div>
                  <div className="metric metric-warn">
                    <span>Needs Review</span>
                    <strong>{needsReviewIds.length}</strong>
                  </div>
                  <div className="metric metric-neutral">
                    <span>Rejected</span>
                    <strong>{rejectedIds.length}</strong>
                  </div>
                </div>
              </div>
              <div
                aria-label="Campaign pre-flight checklist"
                style={{
                  margin: "0 20px 12px 20px",
                  padding: "10px 14px",
                  borderRadius: "10px",
                  background: "var(--surface-subtle)",
                  border: "1px solid var(--line)",
                  display: "flex",
                  flexWrap: "wrap",
                  gap: "14px",
                  fontSize: "12px",
                }}
              >
                <span style={{ fontWeight: 600 }}>Pre-flight:</span>
                <span>
                  Verified emails: <strong>{verifiedEmailsCount}/{readyIds.length}</strong>
                </span>
                <span>
                  Approved messages: <strong>{approvedMessagesCount}</strong>
                </span>
                <span>
                  Plan: <strong>{isProPlus ? "Pro+ active" : "Pro+ required"}</strong>
                </span>
              </div>
              <footer className="campaign-footer" style={{ display: "flex", flexWrap: "wrap", gap: "10px", alignItems: "center" }}>
                {["draft", "ready", "paused", "approved"].includes(campaign.status) && (
                <Button
                  type="button"
                  variant="primary"
                  icon={isFreeTier ? <Lock size={16} /> : <MailCheck size={16} />}
                  disabled={!canSend || isWorking || campaign.status === "approved" || (!isFreeTier && campaign.readyProspectIds.length === 0)}
                  onClick={() => {
                    if (isFreeTier || currentTier === "builder") {
                      setGateFeature("outreach_campaign_approval");
                      return;
                    }
                    setConfirmApproveAndDispatch(false);
                    setConfirmApproveBatchId(campaign.id);
                  }}
                >
                  {isFreeTier
                    ? "Upgrade to Pro to Dispatch Emails"
                    : campaign.status === "approved"
                    ? "Batch approved"
                    : `Approve ready batch (${campaign.readyProspectIds.length})`}
                </Button>
                )}

                {isProPlus &&
                  onApproveCampaign &&
                  onDispatchCampaign &&
                  ["draft", "ready", "paused"].includes(campaign.status) && (
                    <Button
                      type="button"
                      variant="primary"
                      icon={<Send size={15} />}
                      disabled={
                        !canSend ||
                        isWorking ||
                        isDispatching[campaign.id] ||
                        campaign.readyProspectIds.length === 0 ||
                        hasUnverifiedRecipients(campaign)
                      }
                      onClick={() => {
                        setConfirmApproveAndDispatch(true);
                        setConfirmApproveBatchId(campaign.id);
                      }}
                    >
                      Approve &amp; Dispatch
                    </Button>
                  )}

                {!isFreeTier && onDispatchCampaign && (campaign.status === "approved" || campaign.status === "ready") && (
                  <Button
                    type="button"
                    variant="secondary"
                    icon={<Mail size={15} />}
                    disabled={!canSend || isWorking || isDispatching[campaign.id] || hasUnverifiedRecipients(campaign)}
                    onClick={() => void handleDispatch(campaign.id)}
                  >
                    {isDispatching[campaign.id] ? "Enqueuing Dispatch..." : "Dispatch Campaign Emails"}
                  </Button>
                )}

                {isFreeTier && (
                  <span className="campaign-footer-notice">
                    Sending outreach emails is disabled on the Free tier.
                  </span>
                )}
                {!isFreeTier && campaign.readyProspectIds.length === 0 && ["draft", "ready", "paused"].includes(campaign.status) && (
                  <span className="campaign-footer-notice" style={{ color: "var(--warn)" }}>
                    Approve prospect messages before batch dispatch.
                  </span>
                )}
                {["draft", "ready", "paused", "approved"].includes(campaign.status) && hasUnverifiedRecipients(campaign) && (
                  <span className="campaign-footer-notice" style={{ color: "var(--warn)" }}>
                    Enter and verify a recipient email for every ready prospect before dispatch.
                  </span>
                )}
              </footer>

              {!usesMockServices && <OutreachTrackingPanel canEdit={canEdit} projectId={project.id} campaignId={campaign.id} />}
              {/* Delivery Tracking Panel */}
              <CampaignDeliveryPanel
                campaignId={campaign.id}
                logs={deliveryLogs[campaign.id] || []}
                onRetry={onRetryCampaignDelivery ? async (delivery) => {
                  await onRetryCampaignDelivery(project.id, campaign.id, delivery.id, delivery.attemptCount);
                  await handleFetchDelivery(campaign.id, true);
                } : undefined}
                onReconcile={onReconcileCampaignDelivery ? async (delivery, outcome) => {
                  await onReconcileCampaignDelivery(project.id, campaign.id, delivery.id, {
                    outcome, attemptCount: delivery.attemptCount, finalProviderReview: true,
                  });
                  await handleFetchDelivery(campaign.id, true);
                } : undefined}
                isLoading={isLoadingDelivery[campaign.id] || Boolean(onGetCampaignDeliveryStatus && deliveryLogs[campaign.id] === undefined && !deliveryErrors[campaign.id])}
                error={deliveryErrors[campaign.id]}
                onRefresh={() => void handleFetchDelivery(campaign.id, true)}
              />
            </section>
            );
          })}

          {/* Outreach Messages Workflow Table */}
          <section className="panel">
            <header className="panel-header">
              <div>
                <h2>Outreach Messages & Approvals</h2>
                <span style={{ fontSize: "12px", color: "var(--muted)" }} className="tabular">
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
                            {(msg.reviewState ?? "draft").replaceAll("_", " ").toUpperCase()}
                          </span>
                        </div>

                        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", justifyContent: "flex-end" }}>
                          {prospect && (
                            <Button
                              type="button"
                              variant="secondary"
                              icon={<Edit2 size={11} />}
                              style={{ fontSize: "11.5px", padding: "3px 8px" }}
                              onClick={() => setActiveDrawerProspect(prospect)}
                            >
                              Edit
                            </Button>
                          )}

                          {onUpdateOutreachMessageState && !isApproved && (
                            <Button
                              type="button"
                              variant="primary"
                              style={{ fontSize: "11.5px", padding: "3px 8px" }}
                              onClick={() =>
                                void onUpdateOutreachMessageState(project.id, msg.id, "approved").then(() =>
                                  onNotice(`Message for ${prospect?.company ?? "prospect"} approved.`)
                                ).catch((error: unknown) => onNotice(error instanceof Error ? error.message : "Could not approve message."))
                              }
                            >
                              Approve
                            </Button>
                          )}

                          {onUpdateOutreachMessageState && !isReview && !isApproved && (
                            <Button
                              type="button"
                              variant="secondary"
                              style={{ fontSize: "11.5px", padding: "3px 8px" }}
                              onClick={() =>
                                void onUpdateOutreachMessageState(project.id, msg.id, "needs_review").then(() =>
                                  onNotice(`Message for ${prospect?.company ?? "prospect"} moved to review.`)
                                ).catch((error: unknown) => onNotice(error instanceof Error ? error.message : "Could not update message review."))
                              }
                            >
                              To Review
                            </Button>
                          )}

                          {onUpdateOutreachMessageState && !isRejected && (
                            <Button
                              type="button"
                              variant="danger"
                              style={{ fontSize: "11.5px", padding: "3px 8px" }}
                              onClick={() =>
                                void onUpdateOutreachMessageState(project.id, msg.id, "rejected").then(() =>
                                  onNotice(`Message for ${prospect?.company ?? "prospect"} rejected.`)
                                ).catch((error: unknown) => onNotice(error instanceof Error ? error.message : "Could not reject message."))
                              }
                            >
                              Reject
                            </Button>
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
            {onRecordCampaignReplies && (
              <Button
                type="button"
                variant="primary"
                icon={<Plus size={14} />}
                style={{ fontSize: "12px", padding: "4px 10px" }}
                onClick={() => setIngestReplyModal({ campaignId: project.campaigns[0]?.id ?? "" })}
              >
                Log reply signal
              </Button>
            )}
            {onSynthesizeReplies && project.replyInsights.length > 0 && (
              <Button type="button" variant="secondary" disabled={!canEdit || isWorking}
                onClick={async () => {
                  try {
                    await onSynthesizeReplies(project.id);
                    onNotice("Prospect feedback synthesized.");
                  } catch (error) {
                    onNotice(error instanceof Error ? error.message : "Could not synthesize replies.");
                  }
                }}>
                Synthesize feedback
              </Button>
            )}
          </header>
          <div className="panel-body">
            {/* Autonomous Reply Synthesizer */}
            {onRecordCampaignReplies && (
              <div
                style={{
                  padding: "14px 16px",
                  borderRadius: "10px",
                  border: "1px solid var(--line)",
                  background: "var(--surface-subtle)",
                  display: "grid",
                  gap: "10px",
                  marginBottom: "16px",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
                  <div>
                    <strong style={{ fontSize: "13px", display: "inline-flex", alignItems: "center", gap: "6px" }}>
                      <Sparkles size={14} color="var(--accent)" /> Autonomous Reply Synthesizer
                    </strong>
                    <span style={{ display: "block", fontSize: "11.5px", color: "var(--muted)" }}>
                      Parses inbound or simulated replies into structured Evidence with sentiment score, objection tags, and updated dimension certainty.
                    </span>
                  </div>
                  <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                    {REPLY_SYNTHESIS_PRESETS.map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        className="btn-secondary"
                        style={{ fontSize: "11.5px", padding: "4px 9px" }}
                        disabled={!canEdit || isWorking || replySynthesizer.isSynthesizing}
                        onClick={() => {
                          void replySynthesizer.ingestReply(preset.text, {
                            prospectId: synthesizerProspectId || undefined,
                            simulated: synthesizerSimulated,
                          });
                        }}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!synthesizerInput.trim()) return;
                    await replySynthesizer.ingestReply(synthesizerInput, {
                      prospectId: synthesizerProspectId || undefined,
                      simulated: synthesizerSimulated,
                    });
                    setSynthesizerInput("");
                  }}
                  style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}
                >
                  <input
                    type="text"
                    aria-label="Reply text for synthesis"
                    value={synthesizerInput}
                    onChange={(e) => setSynthesizerInput(e.target.value)}
                    placeholder="Paste inbound reply (e.g. 'Interested in beta', 'Send pricing', 'Not relevant')..."
                    style={{ flex: "1 1 260px", padding: "6px 10px", fontSize: "12.5px" }}
                  />
                  {project.prospects.length > 0 && (
                    <select
                      aria-label="Linked prospect for reply"
                      value={synthesizerProspectId}
                      onChange={(e) => setSynthesizerProspectId(e.target.value)}
                      style={{ width: "auto", minWidth: "160px", fontSize: "12px", height: "34px" }}
                    >
                      <option value="">Unlinked prospect</option>
                      {project.prospects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.company}
                        </option>
                      ))}
                    </select>
                  )}
                  <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "11.5px", color: "var(--muted)" }}>
                    <input
                      type="checkbox"
                      checked={synthesizerSimulated}
                      onChange={(e) => setSynthesizerSimulated(e.target.checked)}
                      style={{ width: "auto", minHeight: "auto" }}
                    />
                    <span>Simulate as Desk Research</span>
                  </label>
                  <Button
                    type="submit"
                    variant="primary"
                    disabled={!canEdit || isWorking || replySynthesizer.isSynthesizing || !synthesizerInput.trim()}
                    style={{ fontSize: "12px", padding: "6px 12px" }}
                  >
                    {replySynthesizer.isSynthesizing ? "Synthesizing..." : "Synthesize Reply into Evidence"}
                  </Button>
                </form>
              </div>
            )}

            {/* Dimension Certainty Scores */}
            {project.evidenceStrength.length > 0 && (
              <div style={{ marginBottom: 20 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px", flexWrap: "wrap", gap: "6px" }}>
                  <h3 style={{ margin: 0, fontSize: "14px" }}>Dimension Certainty Scores</h3>
                  <span style={{ fontSize: "11.5px", color: "var(--muted)" }}>
                    Desk Research capped at {DESK_RESEARCH_CERTAINTY_CAP}%; Real Observed proof unlocks higher certainty
                  </span>
                </div>
                <div className="summary-grid compact">
                  {project.evidenceStrength.map((scoreItem) => {
                    const dimEvidence = project.evidence.filter((e) => e.dimension === scoreItem.dimension);
                    const hasReal = dimEvidence.some((e) =>
                      isRealObservedEvidence(e, project.sources.find((s) => s.id === e.sourceId))
                    );
                    return (
                      <div className="metric" key={scoreItem.dimension}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "6px" }}>
                          <span>{EVIDENCE_DIMENSION_LABELS[scoreItem.dimension] ?? scoreItem.dimension}</span>
                          <DataProvenanceBadge tier={hasReal ? "real_observed" : "desk_research"} />
                        </div>
                        <strong className="tabular">{scoreItem.score}%</strong>
                        <small className="metric-hint">{scoreItem.unresolvedQuestion}</small>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Synthesized Reply Evidence Items */}
            {project.evidence.some((ev) => {
              const src = project.sources.find((s) => s.id === ev.sourceId);
              return src?.type === "outreach_reply" || ev.sentimentScore !== undefined;
            }) && (
              <div style={{ marginBottom: 20 }}>
                <h3 style={{ fontSize: "14px", marginBottom: "8px" }}>Synthesized Reply Evidence</h3>
                <div style={{ display: "grid", gap: "8px" }}>
                  {project.evidence
                    .filter((ev) => {
                      const src = project.sources.find((s) => s.id === ev.sourceId);
                      return src?.type === "outreach_reply" || ev.sentimentScore !== undefined;
                    })
                    .slice(0, 8)
                    .map((ev) => {
                      const src = project.sources.find((s) => s.id === ev.sourceId);
                      return (
                        <div
                          key={ev.id}
                          style={{
                            padding: "10px 14px",
                            borderRadius: "8px",
                            border: "1px solid var(--line)",
                            background: "var(--surface-solid)",
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            gap: "12px",
                            flexWrap: "wrap",
                          }}
                        >
                          <div style={{ display: "grid", gap: "4px" }}>
                            <strong style={{ fontSize: "13px" }}>{ev.summary}</strong>
                            <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center" }}>
                              <span className="chip" style={{ fontSize: "10.5px" }}>
                                {EVIDENCE_DIMENSION_LABELS[ev.dimension] ?? ev.dimension}
                              </span>
                              {ev.sentimentScore !== undefined && (
                                <span className="chip tabular" style={{ fontSize: "10.5px" }}>
                                  Sentiment: {ev.sentimentScore}%
                                </span>
                              )}
                              {ev.objectionTags?.map((tag) => (
                                <span key={tag} className="chip" style={{ fontSize: "10.5px" }}>
                                  #{tag}
                                </span>
                              ))}
                            </div>
                          </div>
                          <DataProvenanceBadge evidence={ev} source={src} />
                        </div>
                      );
                    })}
                </div>
              </div>
            )}

            {project.replySynthesis && (
              <div className="metric" style={{ marginBottom: 20 }}>
                <strong>Patterns across {project.replySynthesis.replyCount} replies</strong>
                {project.sources.filter((source) => source.type === "outreach_reply").length > project.replySynthesis.replyCount &&
                  <p>New replies arrived. Synthesize feedback again to include them.</p>}
                <p>{project.replySynthesis.summary}</p>
                <strong>Idea change to test</strong>
                <p>{project.replySynthesis.ideaAdjustment}</p>
              </div>
            )}
            {project.sources.some((source) => source.type === "outreach_reply") && (
              <div style={{ marginBottom: 20 }}>
                <h3>What prospects said</h3>
                {project.sources.filter((source) => source.type === "outreach_reply").slice(0, 5).map((source) => (
                  <div className="metric" key={source.id} style={{ marginBottom: 8 }}>
                    <strong>{(source.title ?? "").replace("Outreach Reply: ", "").replaceAll("_", " ")}</strong>
                    <p>{source.note}</p>
                  </div>
                ))}
              </div>
            )}
            {project.replyInsights.length === 0 ? (
              <p className="empty-inline">No replies logged yet. Log inbound customer responses to test demand and willingness to pay.</p>
            ) : (
              <div className="summary-grid compact">
                {project.replyInsights.map((insight) => (
                  <div className="metric" key={insight.id}>
                    <span>{(insight.label ?? "").replaceAll("_", " ")}</span>
                    <strong>{insight.count} mentions</strong>
                  </div>
                ))}
              </div>
            )}
            {project.replyInsights.length > 0 && project.recommendedProvenance?.nextRecommendedAction && (
              <p><strong>Next step from prospect feedback:</strong> {project.recommendedProvenance.nextRecommendedAction}</p>
            )}
          </div>
        </section>
      )}

      {/* 5. LANDING PAGES */}
      {activeTab === "landing_pages" && (
        <div className="workspace-stack" style={{ gap: "20px" }}>
          {firstPage ? (
            <section className="panel">
              <header className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <h2 style={{ margin: 0 }}>Validation Landing Page</h2>
                    <span
                      className={`status status-${
                        firstPage.state === "published"
                          ? "strong"
                          : firstPage.state === "published_mock"
                          ? "promising"
                          : "weak"
                      }`}
                      style={{ fontSize: "11px", textTransform: "capitalize" }}
                    >
                      {firstPage.state === "published"
                        ? "Published Live"
                        : firstPage.state === "published_mock"
                        ? "Demo Preview"
                        : "Draft"}
                    </span>
                  </div>
                  <span style={{ fontSize: "12px", color: "var(--muted)", marginTop: "2px", display: "block" }}>
                    {firstPage.state === "published"
                      ? "Actively hosted and accepting public conversion traffic."
                      : firstPage.state === "published_mock"
                      ? "Accessible at public slug in simulated developer mode."
                      : "Unpublished draft. Content is only visible in workspace preview."}
                  </span>
                </div>

                <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
                  {onPublishLandingPage && firstPage.state !== "published" && firstPage.state !== "published_mock" && (
                    <Button
                      type="button"
                      variant="primary"
                      icon={isFreeTier ? <Lock size={14} /> : <Globe size={14} />}
                      style={{ fontSize: "12px", padding: "4px 12px" }}
                      onClick={() => {
                        if (isFreeTier) {
                          setGateFeature("landing_pages_publish");
                          return;
                        }
                        void onPublishLandingPage(project.id, firstPage.id)
                          .then(() => {
                            void refreshSubscription();
                            onNotice("Landing page published to public validation route.");
                          })
                          .catch((error: unknown) =>
                            onNotice(error instanceof Error ? error.message : "Could not publish landing page.")
                          );
                      }}
                    >
                      {isFreeTier ? "Upgrade to Publish" : "Publish Live"}
                    </Button>
                  )}

                  {onUnpublishLandingPage && (firstPage.state === "published" || firstPage.state === "published_mock") && (
                    <Button
                      type="button"
                      variant="secondary"
                      style={{ fontSize: "12px", padding: "4px 10px" }}
                      disabled={!canEdit || isWorking}
                      onClick={() =>
                        void onUnpublishLandingPage(project.id, firstPage.id).then(() =>
                          onNotice("Landing page reverted to draft state.")
                        ).catch((error: unknown) => onNotice(error instanceof Error ? error.message : "Could not unpublish landing page. Try again."))
                      }
                    >
                      Revert to Draft
                    </Button>
                  )}

                  {onUpdateLandingPage && (
                    <Button
                      type="button"
                      variant="primary"
                      icon={<Sparkles size={12} />}
                      aria-label="Open Validation Studio — Edit Content & Brand Look"
                      style={{ fontSize: "12px", padding: "6px 14px", fontWeight: 700, borderRadius: "980px" }}
                      onClick={openEditPageModal}
                    >
                      Open Validation Studio
                    </Button>
                  )}

                  {onRecordLandingPageMetrics && (
                    <Button
                      type="button"
                      variant="secondary"
                      style={{ fontSize: "12px", padding: "4px 10px" }}
                      onClick={() => setRecordLpMetricsModal({ pageId: firstPage.id })}
                    >
                      Record results
                    </Button>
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
                  <Button
                    type="button"
                    variant="secondary"
                    icon={copiedSlug ? <Check size={13} color="var(--good)" /> : <Copy size={13} />}
                    style={{ fontSize: "12px", padding: "4px 10px" }}
                    onClick={() => handleCopyPublicUrl(firstPage.slug || `validation-${project.id}`)}
                  >
                    {copiedSlug ? "Copied!" : "Copy Link"}
                  </Button>

                  <Button
                    type="button"
                    variant="secondary"
                    icon={<ExternalLink size={13} />}
                    style={{ fontSize: "12px", padding: "4px 10px" }}
                    onClick={() => onNavigate?.(`/v/${firstPage.slug || `validation-${project.id}`}`)}
                  >
                    Open Page
                  </Button>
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

              {/* Custom Domain Management Card */}
              <div style={{ padding: "0 20px" }}>
                <CustomDomainCard
                  projectId={project.id}
                  landingPageId={firstPage.id}
                  customDomain={firstPage.customDomain}
                  customDomains={project.customDomains}
                  onNotice={onNotice}
                />
              </div>

              {/* Preview Frame */}
              <div style={{ padding: "20px" }}>
                <LandingPagePreviewFrame
                  page={firstPage}
                  headline={liveStudioDraft.headline || editingHeadline}
                  subheadline={liveStudioDraft.subheadline || editingSubheadline}
                  audience={liveStudioDraft.audience || editingAudience}
                  valueProposition={liveStudioDraft.valueProposition || editingValueProp}
                  cta={liveStudioDraft.cta || editingCta}
                  pricingSignal={liveStudioDraft.pricingSignal || editingPricingSignal}
                  trustElements={firstPage.trustElements}
                  onOpenContextModal={openBrandContextStudio}
                />
              </div>
            </section>
          ) : isFreeTier ? (
            <div className="apple-glass-card" style={{ padding: "48px 28px", textAlign: "center", background: "#ffffff" }}>
              <div
                style={{
                  width: "52px",
                  height: "52px",
                  borderRadius: "14px",
                  background: "rgba(0, 113, 227, 0.08)",
                  color: "#0071e3",
                  display: "grid",
                  placeItems: "center",
                  margin: "0 auto 16px auto",
                }}
              >
                <Lock size={26} />
              </div>
              <h3 style={{ fontSize: "20px", fontWeight: 800, margin: "0 0 8px 0", color: "#1d1d1f" }}>
                Landing Page Creation Locked
              </h3>
              <p style={{ fontSize: "14px", color: "var(--muted)", maxWidth: "480px", margin: "0 auto 24px auto", lineHeight: 1.55 }}>
                Creating hosted validation landing pages with live waitlists and conversion telemetry requires a <strong>Builder</strong> plan or higher.
              </p>
              <div style={{ display: "flex", justifyContent: "center", gap: "10px", flexWrap: "wrap" }}>
                <Button
                  type="button"
                  variant="primary"
                  icon={<Sparkles size={14} />}
                  onClick={() => setGateFeature("landing_pages_create")}
                >
                  Upgrade to Builder to Create Landing Pages
                </Button>
              </div>
            </div>
          ) : (
            <div className="apple-glass-card" style={{ padding: "48px 28px", textAlign: "center", background: "#ffffff" }}>
              <div
                style={{
                  width: "52px",
                  height: "52px",
                  borderRadius: "14px",
                  background: "rgba(0, 113, 227, 0.08)",
                  color: "#0071e3",
                  display: "grid",
                  placeItems: "center",
                  margin: "0 auto 16px auto",
                }}
              >
                <Sparkles size={26} />
              </div>
              <h3 style={{ fontSize: "20px", fontWeight: 800, margin: "0 0 8px 0", color: "#1d1d1f" }}>
                No Validation Landing Page Yet
              </h3>
              <p style={{ fontSize: "14px", color: "var(--muted)", maxWidth: "480px", margin: "0 auto 24px auto", lineHeight: 1.55 }}>
                Launch a modern, fluidly animated landing page with an idea presentation, waitlist, and signature Anlyzr verification to test real customer demand for <strong>{project.name}</strong>.
              </p>
              {onUpdateLandingPage && (
                <div style={{ display: "flex", justifyContent: "center", gap: "10px", flexWrap: "wrap" }}>
                  <Button
                    type="button"
                    variant="primary"
                    icon={<Sparkles size={14} />}
                    onClick={() => {
                      const newPageId = `lp-${Date.now().toString(36)}`;
                      void onUpdateLandingPage(project.id, newPageId, {
                        headline: `Validate ${project.name}: Built for ${project.targetCustomer}`,
                        subheadline: `Solving critical workflow friction for ${project.targetCustomer}. ${project.currentHypothesis?.statement ?? ""}`,
                        valueProposition: "Automate manual tasks and gain high-confidence clarity in minutes.",
                        valuePropBullets: [
                          "Instant setup without code",
                          "Automated evidence tracking",
                          "Direct customer feedback loop",
                        ],
                        cta: defaultCta,
                        pricingSignal: defaultPricing,
                        audience: project.targetCustomer,
                        trustElements: ["SOC2 Type II security", "Zero spam guarantee", "Priority founder pricing"],
                        state: "draft",
                      })
                        .then(() => {
                          void refreshSubscription();
                          onNotice("Validation landing page generated successfully.");
                        })
                        .catch((error: unknown) =>
                          onNotice(error instanceof Error ? error.message : "Could not generate landing page.")
                        );
                    }}
                  >
                    Generate Landing Page with Anlyzr
                  </Button>

                  <Button
                    type="button"
                    variant="secondary"
                    icon={<Wand2 size={14} color="var(--accent)" />}
                    onClick={() => {
                      setStudioInitialTab("brand");
                      setIsStudioDrawerOpen(true);
                    }}
                  >
                    Dictate Look with Context Window
                  </Button>
                </div>
              )}
            </div>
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
              <Button
                type="button"
                variant={shouldPromptLandingPage ? "secondary" : "primary"}
                icon={<Plus size={14} />}
                style={{ fontSize: "12px", padding: "4px 12px" }}
                onClick={() => setIsCreateExpOpen(true)}
              >
                New experiment
              </Button>
            )}
          </div>

          {shouldPromptLandingPage && (
            <section
              className="panel"
              aria-labelledby="landing-page-next-step-title"
              style={{
                padding: "16px 20px",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "16px",
                flexWrap: "wrap",
                borderColor: "rgba(0, 113, 227, 0.28)",
                background: "var(--accent-soft, rgba(0, 113, 227, 0.06))",
              }}
            >
              <div style={{ display: "flex", alignItems: "flex-start", gap: "12px", flex: "1 1 360px" }}>
                <Globe size={18} color="var(--accent)" aria-hidden="true" style={{ marginTop: "2px", flex: "0 0 auto" }} />
                <div>
                  <strong id="landing-page-next-step-title" style={{ display: "block", fontSize: "14px", marginBottom: "3px" }}>
                    {firstPage ? "Your demand test is ready to publish" : "Measure demand with a focused test page"}
                  </strong>
                  <span style={{ display: "block", fontSize: "12.5px", color: "var(--muted)", lineHeight: 1.45 }}>
                    {firstPage
                      ? "Publish your draft to start measuring visitor interest, CTA clicks, and signups."
                      : "Create a focused page to measure visitor interest, CTA clicks, and signups."}
                  </span>
                </div>
              </div>
              <Button
                type="button"
                variant="primary"
                icon={<Globe size={14} />}
                onClick={() => setActiveTab("landing_pages")}
              >
                {firstPage ? "Review and publish landing page" : "Create test landing page"}
              </Button>
            </section>
          )}

          <div className="card-list">
            {project.experiments.map((exp) => {
              const isRunning = exp.status === "running";
              const isComplete = exp.status === "complete";

              return (
                <article className="data-card" key={exp.id} style={{ padding: "16px 20px" }}>
                  <div className="row-between">
                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      <span className="chip" style={{ fontSize: "11px" }}>{(exp.type ?? "landing_page").replaceAll("_", " ")}</span>
                      <strong style={{ fontSize: "14px" }}>{exp.hypothesis}</strong>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      {onUpdateExperimentStatus && (VALID_EXPERIMENT_TRANSITIONS[exp.status]?.length ?? 0) > 0 ? (
                        <select
                          value={exp.status}
                          onChange={(e) => {
                            const nextStatus = e.target.value as ExperimentStatus;
                            if (nextStatus !== exp.status) {
                              void onUpdateExperimentStatus(project.id, exp.id, nextStatus)
                                .then(() => onNotice(`Experiment moved to ${nextStatus}.`))
                                .catch((error: unknown) =>
                                  onNotice(error instanceof Error ? error.message : "Could not update experiment status.")
                                );
                            }
                          }}
                          style={{ fontSize: "11px", padding: "2px 6px", borderRadius: "4px" }}
                        >
                          <option value={exp.status}>{(exp.status ?? "draft").toUpperCase()} (Current)</option>
                          {VALID_EXPERIMENT_TRANSITIONS[exp.status].filter((target) => target !== "complete").map((target) => (
                            <option key={target} value={target}>
                              → {target.replaceAll("_", " ").toUpperCase()}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className={`status status-${isComplete ? "strong" : isRunning ? "promising" : "unknown"}`}>
                          {(exp.status ?? "draft").replaceAll("_", " ").toUpperCase()}
                        </span>
                      )}
                    </div>
                  </div>

                  <p style={{ fontSize: "13px", color: "var(--muted)", margin: "8px 0 6px 0", lineHeight: 1.45 }}>
                    <strong>Method:</strong> {exp.method} · <strong>Audience:</strong> {exp.audience}
                  </p>

                  <div style={{ background: "var(--surface-subtle)", padding: "10px 14px", borderRadius: "8px", border: "1px solid var(--line)", fontSize: "12.5px" }}>
                    <span>Expected: <strong>{exp.expectedOutcome}</strong></span>
                    {exp.decisionRule && <span style={{ display: "block", marginTop: 4 }}>Predeclared rule: success ≥{exp.decisionRule.successThreshold}; failure ≤{exp.decisionRule.failureThreshold}; minimum {exp.decisionRule.minimumSampleSize} buyers.</span>}
                    {exp.actualOutcome && (
                      <span style={{ display: "block", marginTop: "4px", color: "var(--ink)" }}>
                        Outcome: <strong>{exp.actualOutcome}</strong> {exp.interpretation && `— ${exp.interpretation}`}
                      </span>
                    )}
                    {exp.resultOutcome && <span style={{ display: "block", marginTop: 4 }}>Measured result: <strong>{exp.resultOutcome}</strong> · Decision: <strong>{exp.decision?.replaceAll("_", " ") || "test more"}</strong></span>}
                  </div>

                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "12px" }}>
                    <span style={{ fontSize: "11.5px", color: "var(--muted)" }}>
                      Generated Evidence: <strong>{(exp.evidenceGenerated ?? []).length} items</strong>
                    </span>

                    <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                      {onUpdateLandingPage && (
                        <Button
                          type="button"
                          variant="secondary"
                          icon={<Globe size={11} />}
                          style={{ fontSize: "11.5px", padding: "3px 8px" }}
                          disabled={!canEdit || isWorking}
                          onClick={async () => {
                            if (isFreeTier && !firstPage) {
                              setGateFeature("landing_pages_create");
                              return;
                            }
                            const targetPageId = firstPage?.id ?? `lp-${Date.now().toString(36)}`;
                            const subheadline = exp.audience
                              ? `${exp.method} — For ${exp.audience}`
                              : exp.method;
                            try {
                              await onUpdateLandingPage(project.id, targetPageId, {
                                headline: exp.hypothesis,
                                subheadline,
                                audience: exp.audience || project.targetCustomer,
                                valueProposition: exp.expectedOutcome || editingValueProp,
                                cta: firstPage?.cta || defaultCta,
                                pricingSignal: firstPage?.pricingSignal || defaultPricing,
                                state: firstPage?.state ?? "draft",
                              });
                              setActiveTab("landing_pages");
                              onNotice("Landing page draft pre-filled from experiment.");
                            } catch (error: unknown) {
                              onNotice(error instanceof Error ? error.message : "Could not pre-fill landing page.");
                            }
                          }}
                        >
                          Launch as Landing Page
                        </Button>
                      )}

                      {(exp.type === "outreach" || exp.type === "interview" || exp.type === "survey" || exp.type === "pilot") && (
                        <Button
                          type="button"
                          variant="secondary"
                          icon={<Mail size={11} />}
                          style={{ fontSize: "11.5px", padding: "3px 8px" }}
                          onClick={() => setActiveTab("outreach")}
                        >
                          Open Outreach
                        </Button>
                      )}

                      {onUpdateExperiment && (exp.status === "draft" || exp.status === "recommended") && (
                        <Button
                          type="button"
                          variant="secondary"
                          icon={<Edit2 size={11} />}
                          style={{ fontSize: "11.5px", padding: "3px 8px" }}
                          onClick={() => setEditingExperiment(exp)}
                        >
                          Edit
                        </Button>
                      )}

                      {onDuplicateExperiment && (
                        <Button
                          type="button"
                          variant="secondary"
                          style={{ fontSize: "11.5px", padding: "3px 8px" }}
                          onClick={() =>
                            void onDuplicateExperiment(project.id, exp.id)
                              .then(() => onNotice("Cloned experiment draft."))
                              .catch((error: unknown) =>
                                onNotice(error instanceof Error ? error.message : "Could not duplicate experiment.")
                              )
                          }
                        >
                          Duplicate
                        </Button>
                      )}

                      {onRecordExperimentResult && (isRunning || exp.status === "needs_review") && (
                        <Button
                          type="button"
                          variant="primary"
                          style={{ fontSize: "11.5px", padding: "3px 10px" }}
                          onClick={() => openRecordExperimentModal(exp)}
                        >
                          Record Outcome
                        </Button>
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
          canEdit={canEdit}
          isOpen={Boolean(activeDrawerProspect)}
          prospect={activeDrawerProspect}
          message={matchedDrawerMessage}
          defaultCampaignId={
            matchedDrawerMessage?.campaignId ||
            project.campaigns.find((c) => ["draft", "ready", "paused"].includes(c.status))?.id
          }
          resolvedAudience={resolveAudienceLabel(project) ?? undefined}
          projectName={project.name}
          hypothesisStatement={project.currentHypothesis?.statement ?? "No active hypothesis"}
          isWorking={isWorking}
          onClose={() => setActiveDrawerProspect(null)}
          onDraftWithAi={async (payload) => {
            if (onDraftOutreachMessage) {
              return onDraftOutreachMessage(project.id, activeDrawerProspect.id, payload);
            }
            return activeProjectService.draftOutreachMessage(project.id, activeDrawerProspect.id, payload);
          }}
          onSave={async (payload) => {
            if (onSaveOutreachMessage) {
              await onSaveOutreachMessage(project.id, payload);
            }
          }}
          onNotice={onNotice}
        />
      )}

      {isPitchReviewOpen && (
        <OutboundPitchReviewModal
          isOpen={isPitchReviewOpen}
          selectedProspects={selectedProspects}
          projectName={project.name}
          hypothesisStatement={project.currentHypothesis?.statement ?? "No active hypothesis"}
          isWorking={isWorking}
          canEdit={canEdit}
          onClose={() => setIsPitchReviewOpen(false)}
          onConfirmDispatch={handleConfirmPitchDispatch}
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
          hypothesisStatement={project.currentHypothesis?.statement ?? "No active hypothesis"}
          pricingSignal={firstPage?.pricingSignal || ""}
          initialVisitors={firstPage?.visitorCount}
          initialSignups={firstPage?.signupCount}
          isWorking={isWorking}
          onClose={() => setRecordLpMetricsModal(null)}
          onSubmit={async (payload) => {
            try {
              await onRecordLandingPageMetrics(project.id, recordLpMetricsModal.pageId, payload);
              setRecordLpMetricsModal(null);
              onNotice("Landing page metrics recorded to evidence ledger.");
            } catch (error: unknown) {
              onNotice(error instanceof Error ? error.message : "Could not record landing page metrics.");
            }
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
              try {
                await onRecordCampaignReplies(project.id, ingestReplyModal.campaignId, [
                  {
                    label: replyLabelSelect,
                    quote: replyQuoteText.trim() || undefined,
                  },
                ]);
                setIngestReplyModal(null);
                setReplyQuoteText("");
                onNotice("Inbound reply signal logged and ingested.");
              } catch (error: unknown) {
                onNotice(error instanceof Error ? error.message : "Could not log reply signal.");
              }
            }}
            className="form-grid"
          >
            <label>
              <span>Prospect Quote (Optional — auto-detects classification)</span>
              <textarea
                rows={3}
                value={replyQuoteText}
                onChange={(e) => {
                  const nextText = e.target.value;
                  setReplyQuoteText(nextText);
                  if (nextText.trim()) {
                    setReplyLabelSelect(parseInboundReply(nextText).label);
                  }
                }}
                placeholder="e.g. 'We struggle with this during month-end close. Let's talk Tuesday.'"
              />
            </label>

            <label>
              <span>Response Classification</span>
              <select
                value={replyLabelSelect}
                onChange={(e) => setReplyLabelSelect(e.target.value as ReplyPayload["label"])}
              >
                <option value="interview_accepted">Interview Accepted (High demand proof)</option>
                <option value="pilot_interest">Pilot Interest (High WTP proof)</option>
                <option value="price_concern">Price Concern (WTP friction / contradiction)</option>
                <option value="timing_concern">Timing Concern / Not Now (Deferred demand)</option>
                <option value="positive">General Positive (Warm signal)</option>
                <option value="negative">Negative / Not interested / Unsubscribe</option>
                <option value="wrong_person">Wrong Person / Referral</option>
              </select>
            </label>

            <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", marginTop: "10px" }}>
              <Button type="button" variant="secondary" onClick={() => setIngestReplyModal(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={!canEdit || isWorking}>
                Save Reply Signal
              </Button>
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
              const fallbackDefaults = selectedResultExperiment
                ? buildExperimentOutcomeDefaults(selectedResultExperiment, observedValue, observedSampleSize)
                : { outcomeText: `${observedValue} of ${observedSampleSize} completed target action.`, interpretationText: "Recorded measured experiment result." };
              try {
                await onRecordExperimentResult(project.id, recordExpResultModal.experimentId, {
                  status: "complete",
                  actualOutcome: expOutcomeInput.trim() || fallbackDefaults.outcomeText,
                  interpretation: expInterpretationInput.trim() || fallbackDefaults.interpretationText,
                  observedValue,
                  observedSampleSize,
                  resultEvidenceKind,
                  sourceUrl: resultSourceUrl.trim() || undefined,
                });
                setRecordExpResultModal(null);
                setExpOutcomeInput("");
                setExpInterpretationInput("");
                onNotice("Measured result and its source were recorded. Review the decision on the project overview.");
              } catch (error: unknown) {
                onNotice(error instanceof Error ? error.message : "Could not record experiment outcome.");
              }
            }}
            className="form-grid"
          >
            {selectedResultExperiment?.decisionRule && <p style={{ margin: 0, color: "var(--muted)", fontSize: 12 }}>Predeclared: success ≥{selectedResultExperiment.decisionRule.successThreshold}; failure ≤{selectedResultExperiment.decisionRule.failureThreshold}; minimum {selectedResultExperiment.decisionRule.minimumSampleSize} buyers.</p>}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <label>
                <span>Observed commitments or actions</span>
                <input
                  type="number"
                  min={0}
                  required
                  value={observedValue}
                  onChange={(event) => {
                    const nextVal = Number(event.target.value);
                    setObservedValue(nextVal);
                    if (selectedResultExperiment) {
                      const { outcomeText, interpretationText } = buildExperimentOutcomeDefaults(
                        selectedResultExperiment,
                        nextVal,
                        observedSampleSize
                      );
                      setExpOutcomeInput(outcomeText);
                      setExpInterpretationInput(interpretationText);
                    }
                  }}
                />
              </label>
              <label>
                <span>Buyers contacted or observed</span>
                <input
                  type="number"
                  min={0}
                  required
                  value={observedSampleSize}
                  onChange={(event) => {
                    const nextSample = Number(event.target.value);
                    setObservedSampleSize(nextSample);
                    if (selectedResultExperiment) {
                      const { outcomeText, interpretationText } = buildExperimentOutcomeDefaults(
                        selectedResultExperiment,
                        observedValue,
                        nextSample
                      );
                      setExpOutcomeInput(outcomeText);
                      setExpInterpretationInput(interpretationText);
                    }
                  }}
                />
              </label>
            </div>
            <p style={{ margin: 0, color: "var(--muted)", fontSize: 12 }}>Rule outcome: {measuredOutcome || "No structured rule"}. A source link is required before a passed test can recommend build.</p>
            <label><span>What did you record?</span><select value={resultEvidenceKind} onChange={(event) => setResultEvidenceKind(event.target.value as EvidenceKind)}><option value="customer_statement">Customer said they would act</option><option value="observed_behavior">Observed customer action</option><option value="committed_value">Money, signed pilot, or other committed value</option></select></label>
            <label><span>Result source link {resultEvidenceKind === "customer_statement" ? "(optional)" : "(required for build recommendation)"}</span><input type="url" value={resultSourceUrl} onChange={(event) => setResultSourceUrl(event.target.value)} placeholder="https://..." /></label>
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
                placeholder="What does the result suggest, and what remains unknown?"
              />
            </label>

            <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", marginTop: "10px" }}>
              <Button type="button" variant="secondary" onClick={() => setRecordExpResultModal(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={!canEdit || isWorking}>
                Save measured result
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {confirmApproveBatchId && (
        <Modal
          isOpen={Boolean(confirmApproveBatchId)}
          title="Confirm Outreach Batch Dispatch"
          subtitle="Are you sure you want to approve and dispatch this campaign batch?"
          onClose={() => setConfirmApproveBatchId(null)}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            <p style={{ margin: 0, fontSize: "13.5px", color: "var(--ink)", lineHeight: 1.5 }}>
              This will transition all <strong>approved & ready prospects</strong> in this batch to the <strong>contacted</strong> state and begin tracking response sentiment.
            </p>
            <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", marginTop: "10px" }}>
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setConfirmApproveBatchId(null);
                  setConfirmApproveAndDispatch(false);
                }}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                disabled={!canSend || isWorking}
                onClick={async () => {
                  if (!canSend || !onApproveCampaign) return;
                  const targetId = confirmApproveBatchId;
                  const shouldDispatch = confirmApproveAndDispatch;
                  setConfirmApproveBatchId(null);
                  setConfirmApproveAndDispatch(false);
                  if (targetId) {
                    try {
                      await onApproveCampaign(project.id, targetId);
                      void refreshSubscription();
                      if (shouldDispatch && onDispatchCampaign) {
                        await handleDispatch(targetId);
                      } else {
                        onNotice("Outreach batch approved. Ready prospects transitioned to contacted.");
                      }
                    } catch (error: unknown) {
                      onNotice(error instanceof Error ? error.message : "Could not approve outreach batch.");
                    }
                  }
                }}
              >
                {confirmApproveAndDispatch ? "Confirm Approve & Dispatch" : "Confirm & Dispatch Batch"}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Consolidated Validation Studio Drawer */}
      {firstPage && (
        <ValidationStudioDrawer
          isOpen={isStudioDrawerOpen}
          onClose={() => {
            setIsStudioDrawerOpen(false);
            setLiveStudioDraft({});
          }}
          initialTab={studioInitialTab}
          projectName={project.name}
          targetCustomer={project.targetCustomer}
          currentHypothesis={project.currentHypothesis?.statement ?? "No active hypothesis"}
          initialHeadline={firstPage.headline}
          initialSubheadline={firstPage.subheadline}
          initialAudience={firstPage.audience || project.targetCustomer}
          initialValueProposition={firstPage.valueProposition}
          initialValuePropBullets={firstPage.valuePropBullets}
          initialCta={firstPage.cta || defaultCta}
          initialPricingSignal={firstPage.pricingSignal || defaultPricing}
          initialTrustElements={firstPage.trustElements}
          initialVariant="b2b"
          onSaveContent={async (saved) => {
            if (!onUpdateLandingPage) return;
            await onUpdateLandingPage(project.id, firstPage.id, saved);
            setLiveStudioDraft({});
            onNotice("Landing page content updated successfully.");
          }}
          onApplySynthesis={async (customized) => {
            if (isFreeTier) {
              setIsStudioDrawerOpen(false);
              setGateFeature("landing_pages_create");
              return;
            }
            if (onUpdateLandingPage) {
              await onUpdateLandingPage(project.id, firstPage.id, {
                headline: customized.headline,
                subheadline: customized.subheadline,
                audience: customized.audience,
                valueProposition: customized.valueProposition,
                valuePropBullets: customized.narrativeStages,
                cta: customized.cta,
                pricingSignal: customized.pricingSignal,
                trustElements: customized.trustElements,
                state: firstPage.state || "draft",
              });
              void refreshSubscription();
              setLiveStudioDraft({});
              onNotice("Landing page visual narrative updated from context window.");
            }
          }}
          onLiveChange={(draft) => {
            setLiveStudioDraft(draft);
          }}
        />
      )}

      {gateFeature && (
        <FeatureGateModal
          isOpen={Boolean(gateFeature)}
          feature={gateFeature}
          currentTier={currentTier}
          onClose={() => setGateFeature(null)}
          onOpenUpgrade={(targetTier) => {
            setGateFeature(null);
            onNavigate?.(`/settings?upgrade=${targetTier || "builder"}`);
          }}
        />
      )}
    </div>
  );
}

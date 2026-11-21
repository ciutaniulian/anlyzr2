import {
  CheckCircle2,
  CheckSquare,
  Link2,
  MessageSquare,
  Plus,
  Square,
  Zap,
  XCircle,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { BusinessProject } from "../../domain/project";
import { EVIDENCE_KIND_LABELS, type Evidence, type EvidenceDimension, type Source } from "../../domain/evidence";
import { resolveEvidenceProvenance } from "../../domain/certainty";
import type { AddEvidencePayload, ReplyPayload } from "../../services/contracts";
import { FilterBar } from "../../components/ui/FilterBar";
import { Modal } from "../../components/ui/Modal";
import { DataProvenanceBadge, ProvenanceBadge } from "../../components/ui/ProvenanceBadge";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { EvidenceSourceDrawer } from "../../components/ui/EvidenceSourceDrawer";
import { AddEvidenceModal } from "./components/AddEvidenceModal";
import { REPLY_SYNTHESIS_PRESETS, parseInboundReply } from "../validation/replySynthesizer";

interface EvidenceLedgerViewProps {
  project: BusinessProject;
  isWorking?: boolean;
  onAddEvidence?: (projectId: string, payload: AddEvidencePayload) => Promise<BusinessProject>;
  onRecordCampaignReplies?: (projectId: string, campaignId: string, replies: ReplyPayload[]) => Promise<BusinessProject>;
  onAttachEvidenceToHypothesis?: (
    projectId: string,
    hypothesisId: string,
    evidenceId: string,
    relationship: "supports" | "contradicts"
  ) => Promise<BusinessProject>;
  onNotice?: (message: string) => void;
}

type DimensionFilter =
  | "all"
  | "market"
  | "customer_problem"
  | "demand"
  | "willingness_to_pay"
  | "differentiation"
  | "acquisition"
  | "economics";

type RelationshipFilter = "all" | "supports" | "contradicts";

function inferQuickRelationship(text: string): "supports" | "contradicts" {
  const lower = text.toLowerCase();
  if (/(?:\bwon't\b|\bwont\b|\bexpensive\b|\balready use\b|\bno budget\b|\bnot interested\b)/.test(lower)) {
    return "contradicts";
  }
  return "supports";
}

function resolveQuickHypothesisId(project: BusinessProject, dimension: EvidenceDimension): string {
  const categoryMap: Record<EvidenceDimension, string> = {
    customer_problem: "problem",
    demand: "demand",
    willingness_to_pay: "willingness_to_pay",
    differentiation: "positioning",
    acquisition: "acquisition",
    economics: "willingness_to_pay",
    market: "demand",
  };
  const targetCategory = categoryMap[dimension];
  const matched = project.hypotheses?.find(
    (h) => h.category === targetCategory || (h.category as string) === dimension
  );
  return matched?.id ?? project.currentHypothesis?.id ?? project.hypotheses?.[0]?.id ?? "";
}

export function EvidenceLedgerView({
  project,
  isWorking,
  onAddEvidence,
  onRecordCampaignReplies,
  onAttachEvidenceToHypothesis,
  onNotice,
}: EvidenceLedgerViewProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [activeDimension, setActiveDimension] = useState<DimensionFilter>("all");
  const [relationshipFilter, setRelationshipFilter] = useState<RelationshipFilter>("all");

  // Multi-select batch operations state
  const [selectedClaimIds, setSelectedClaimIds] = useState<Set<string>>(new Set());
  const [batchHypothesisId, setBatchHypothesisId] = useState<string>(project.hypotheses?.[0]?.id ?? "");
  const [batchRelationship, setBatchRelationship] = useState<"supports" | "contradicts">("supports");
  const [isBatchLinking, setIsBatchLinking] = useState(false);

  // Quick Capture Bar state
  const quickInputRef = useRef<HTMLInputElement>(null);
  const [quickSummary, setQuickSummary] = useState("");
  const [quickDimension, setQuickDimension] = useState<EvidenceDimension>("customer_problem");
  const [quickRelationship, setQuickRelationship] = useState<"supports" | "contradicts">("supports");
  const [quickSourceTitle, setQuickSourceTitle] = useState("");
  const [isQuickLogging, setIsQuickLogging] = useState(false);

  // Inbound Reply Synthesizer state
  const [replyText, setReplyText] = useState("");
  const [isReplySynthesizing, setIsReplySynthesizing] = useState(false);

  // Drawer state
  const [drawerEvidence, setDrawerEvidence] = useState<Evidence | null>(null);
  const [drawerSource, setDrawerSource] = useState<Source | null>(null);

  // Modals state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [attachModalEvidence, setAttachModalEvidence] = useState<Evidence | null>(null);
  const [attachHypothesisId, setAttachHypothesisId] = useState<string>(project.hypotheses?.[0]?.id ?? "");
  const [attachRelationship, setAttachRelationship] = useState<"supports" | "contradicts">("supports");

  // Global hotkey E and URL ?quick=true support
  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("quick") === "true") {
        quickInputRef.current?.focus();
      }
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if ((e.key === "e" || e.key === "E") && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        quickInputRef.current?.focus();
        quickInputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  function openDrawer(ev: Evidence) {
    const src = project.sources.find((s) => s.id === ev.sourceId) ?? null;
    setDrawerEvidence(ev);
    setDrawerSource(src);
  }

  function openSourceOnlyDrawer(source: Source) {
    const matchedEv = project.evidence.find((e) => e.sourceId === source.id) ?? null;
    setDrawerEvidence(matchedEv);
    setDrawerSource(source);
  }

  async function handleQuickCapture(e: React.FormEvent) {
    e.preventDefault();
    if (!quickSummary.trim() || !onAddEvidence || isQuickLogging) return;

    const targetHypothesisId = resolveQuickHypothesisId(project, quickDimension);
    try {
      setIsQuickLogging(true);
      await onAddEvidence(project.id, {
        claimText: quickSummary.trim(),
        dimension: quickDimension,
        summary: quickSummary.trim(),
        sourceTitle: quickSourceTitle.trim() || "Discovery Note",
        sourceType: "interview",
        status: quickRelationship === "contradicts" ? "contradictory" : "user_supplied",
        evidenceKind: "customer_statement",
        strength: "strong",
        hypothesisId: targetHypothesisId,
        relationship: quickRelationship,
      });
      setQuickSummary("");
      onNotice?.("Quick evidence captured and linked to active hypothesis.");
    } catch (err) {
      onNotice?.(err instanceof Error ? err.message : "Failed to capture quick evidence. Please try again.");
    } finally {
      setIsQuickLogging(false);
    }
  }

  // Batch actions
  function toggleSelectClaim(id: string) {
    setSelectedClaimIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelectAll() {
    if (selectedClaimIds.size === filteredClaims.length) {
      setSelectedClaimIds(new Set());
    } else {
      setSelectedClaimIds(new Set(filteredClaims.map((c) => c.id)));
    }
  }

  async function handleBatchLinkHypothesis() {
    if (!onAttachEvidenceToHypothesis || !batchHypothesisId || selectedClaimIds.size === 0) return;
    try {
      setIsBatchLinking(true);
      const selectedClaims = project.claims.filter((c) => selectedClaimIds.has(c.id));
      const evidenceIdsToLink = Array.from(new Set(selectedClaims.flatMap((c) => c.evidenceIds)));

      for (const evId of evidenceIdsToLink) {
        await onAttachEvidenceToHypothesis(project.id, batchHypothesisId, evId, batchRelationship);
      }

      onNotice?.(`Batch linked ${evidenceIdsToLink.length} evidence items across ${selectedClaimIds.size} claims to hypothesis.`);
      setSelectedClaimIds(new Set());
    } catch (err) {
      onNotice?.(err instanceof Error ? err.message : "Failed to batch link evidence. Please try again.");
    } finally {
      setIsBatchLinking(false);
    }
  }

  const filteredClaims = project.claims.filter((claim) => {
    const matchesDimension = activeDimension === "all" || claim.assumptionType === activeDimension;
    const matchesSearch =
      searchQuery.trim() === "" ||
      claim.text.toLowerCase().includes(searchQuery.toLowerCase()) ||
      claim.assumptionType.toLowerCase().includes(searchQuery.toLowerCase());

    const claimEvList = claim.evidenceIds
      .map((id) => project.evidence.find((e) => e.id === id))
      .filter((e): e is Evidence => Boolean(e));

    const matchesRel =
      relationshipFilter === "all" ||
      (relationshipFilter === "supports" && claimEvList.some((e) => e.status !== "contradictory")) ||
      (relationshipFilter === "contradicts" && claimEvList.some((e) => e.status === "contradictory"));

    return matchesDimension && matchesSearch && matchesRel;
  });

  const supportingCount = project.evidence.filter((e) => e.status !== "contradictory").length;
  const contradictingCount = project.evidence.filter((e) => e.status === "contradictory").length;
  const provenanceCounts = {
    assumption: project.evidence.filter((e) => !e.kind || e.kind === "assumption").length,
    external_research: project.evidence.filter((e) => e.kind === "external_research").length,
    customer_statement: project.evidence.filter((e) => e.kind === "customer_statement").length,
    direct: project.evidence.filter((e) => e.kind === "observed_behavior" || e.kind === "committed_value").length,
    realObserved: project.evidence.filter((e) => resolveEvidenceProvenance(e, project.sources.find((s) => s.id === e.sourceId)) === "real_observed").length,
    deskResearch: project.evidence.filter((e) => resolveEvidenceProvenance(e, project.sources.find((s) => s.id === e.sourceId)) === "desk_research").length,
  };

  async function handleSynthesizeReply(rawText: string) {
    const trimmed = rawText.trim();
    if (!trimmed || isReplySynthesizing) return;
    const parsed = parseInboundReply(trimmed);
    try {
      setIsReplySynthesizing(true);
      if (onRecordCampaignReplies) {
        const campaignId = project.campaigns[0]?.id ?? "";
        await onRecordCampaignReplies(project.id, campaignId, [
          {
            label: parsed.label,
            quote: trimmed,
            sentimentScore: parsed.sentimentScore,
            objectionTags: parsed.objectionTags,
            provenance: "real_observed",
          },
        ]);
      } else if (onAddEvidence) {
        await onAddEvidence(project.id, {
          claimText: `Inbound reply (${parsed.label.replaceAll("_", " ")}): "${trimmed}"`,
          dimension: parsed.dimension,
          summary: `Inbound reply signal (Sentiment ${parsed.sentimentScore}%): "${trimmed}"`,
          sourceTitle: `Outreach Reply (${parsed.label})`,
          sourceType: "outreach_reply",
          status: parsed.sentimentPolarity === "negative" ? "contradictory" : "verified",
          evidenceKind: parsed.evidenceKind,
          strength: parsed.strength,
          hypothesisId: resolveQuickHypothesisId(project, parsed.dimension),
          relationship: parsed.sentimentPolarity === "negative" ? "contradicts" : "supports",
        });
      }
      setReplyText("");
      onNotice?.(
        `Synthesized inbound reply (${parsed.label.replaceAll("_", " ")} · Sentiment ${parsed.sentimentScore}%).`
      );
    } catch (err) {
      onNotice?.(err instanceof Error ? err.message : "Failed to synthesize reply.");
    } finally {
      setIsReplySynthesizing(false);
    }
  }

  return (
    <div className="workspace-stack" style={{ gap: "20px" }}>
      {/* 0. RAPID QUICK-CAPTURE BAR */}
      <section
        className="panel"
        style={{
          borderRadius: "14px",
          padding: "16px 20px",
          background: "linear-gradient(135deg, rgba(0, 113, 227, 0.05) 0%, rgba(175, 82, 222, 0.04) 100%)",
          border: "1px solid rgba(0, 113, 227, 0.2)",
          boxShadow: "0 2px 12px rgba(0, 113, 227, 0.04)",
        }}
      >
        <form onSubmit={handleQuickCapture} style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "4px",
                  fontSize: "11px",
                  fontWeight: 750,
                  textTransform: "uppercase",
                  letterSpacing: "0.6px",
                  color: "var(--accent)",
                  background: "var(--accent-soft)",
                  padding: "2px 8px",
                  borderRadius: "980px",
                }}
              >
                <Zap size={12} /> Quick Capture (Press E)
              </span>
              <span style={{ fontSize: "12px", color: "var(--muted)" }}>
                Fast customer quote & interview entry directly to active hypothesis
              </span>
            </div>
          </div>

          <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
            <div style={{ flex: "1 1 340px", minWidth: "260px" }}>
              <input
                ref={quickInputRef}
                type="text"
                required
                value={quickSummary}
                onChange={(e) => {
                  const val = e.target.value;
                  setQuickSummary(val);
                  setQuickRelationship(inferQuickRelationship(val));
                }}
                placeholder='Quote or observation, e.g. "Buyer unwilling to switch without SSO integration"'
                style={{
                  width: "100%",
                  padding: "10px 14px",
                  fontSize: "13.5px",
                  borderRadius: "10px",
                  border: "1px solid var(--line)",
                  background: "var(--surface-solid, #ffffff)",
                  color: "var(--ink)",
                }}
              />
            </div>

            <select
              value={quickDimension}
              onChange={(e) => setQuickDimension(e.target.value as EvidenceDimension)}
              style={{
                padding: "10px 12px",
                fontSize: "12.5px",
                fontWeight: 600,
                borderRadius: "10px",
                border: "1px solid var(--line)",
                background: "var(--surface-solid, #ffffff)",
                color: "var(--ink)",
                cursor: "pointer",
              }}
            >
              <option value="customer_problem">Problem Urgency</option>
              <option value="demand">Demand Signal</option>
              <option value="willingness_to_pay">Willingness to Pay</option>
              <option value="differentiation">Differentiation</option>
              <option value="acquisition">Acquisition</option>
              <option value="economics">Unit Economics</option>
              <option value="market">Market Size</option>
            </select>

            <input
              type="text"
              value={quickSourceTitle}
              onChange={(e) => setQuickSourceTitle(e.target.value)}
              placeholder="Discovery Note (default)"
              style={{
                width: "160px",
                padding: "10px 12px",
                fontSize: "12.5px",
                borderRadius: "10px",
                border: "1px solid var(--line)",
                background: "var(--surface-solid, #ffffff)",
                color: "var(--ink)",
              }}
            />

            <button
              type="button"
              aria-label={`Toggle evidence relationship, currently ${quickRelationship}`}
              aria-pressed={quickRelationship === "supports"}
              onClick={() => setQuickRelationship((prev) => (prev === "supports" ? "contradicts" : "supports"))}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                padding: "9px 14px",
                borderRadius: "10px",
                border: `1px solid ${quickRelationship === "supports" ? "rgba(52, 199, 89, 0.4)" : "rgba(255, 59, 48, 0.4)"}`,
                background: quickRelationship === "supports" ? "var(--good-soft)" : "var(--bad-soft)",
                color: quickRelationship === "supports" ? "var(--good)" : "var(--bad)",
                fontSize: "12.5px",
                fontWeight: 700,
                cursor: "pointer",
                transition: "all 0.15s ease",
              }}
            >
              {quickRelationship === "supports" ? <CheckCircle2 size={13} /> : <XCircle size={13} />}
              {quickRelationship === "supports" ? "Supports" : "Contradicts"}
            </button>

            <Button
              type="submit"
              variant="primary"
              disabled={!quickSummary.trim() || isQuickLogging}
              style={{ padding: "10px 18px", fontSize: "13px", borderRadius: "10px" }}
            >
              {isQuickLogging ? "Logging..." : "Quick Log"}
            </Button>
          </div>
        </form>
      </section>

      {/* 1. Header & Quick Summary */}
      <section className="panel" style={{ borderRadius: "14px" }}>
        <header className="panel-header" style={{ padding: "18px 24px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "14px" }}>
          <div>
            <h2 style={{ fontSize: "16px", margin: 0, fontWeight: 700 }}>Claims & Evidence Ledger</h2>
            <span style={{ fontSize: "12px", color: "var(--muted)" }} className="tabular">
              {project.claims.length} claims · {supportingCount} supporting sources · {contradictingCount} conflicting sources
            </span>
          </div>

          <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
            {onAddEvidence && (
              <Button
                type="button"
                variant="primary"
                icon={<Plus size={14} />}
                style={{ fontSize: "12px", padding: "6px 12px" }}
                onClick={() => setIsAddModalOpen(true)}
              >
                Detailed log
              </Button>
            )}
          </div>
        </header>

        <div style={{ padding: "0 24px 14px", display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }} aria-label="Evidence provenance lanes">
          <DataProvenanceBadge tier="real_observed" />
          <span className="chip tabular">{provenanceCounts.realObserved} Real Observed</span>
          <DataProvenanceBadge tier="desk_research" />
          <span className="chip tabular">{provenanceCounts.deskResearch} Desk Research</span>
          <span className="chip tabular">Assumptions / synthetic {provenanceCounts.assumption}</span>
          <span className="chip tabular">External research {provenanceCounts.external_research}</span>
          <span className="chip tabular">Customer statements {provenanceCounts.customer_statement}</span>
          <span className="chip tabular">Observed behavior / committed value {provenanceCounts.direct}</span>
        </div>

        {(onRecordCampaignReplies || onAddEvidence) && (
          <div
            style={{
              margin: "0 24px 16px 24px",
              padding: "12px 16px",
              borderRadius: "10px",
              border: "1px solid var(--line)",
              background: "var(--surface-subtle)",
              display: "flex",
              flexDirection: "column",
              gap: "8px",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
              <span style={{ fontSize: "12px", fontWeight: 700, display: "inline-flex", alignItems: "center", gap: "6px" }}>
                <MessageSquare size={14} color="var(--accent)" /> Inbound Reply Synthesizer
              </span>
              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                {REPLY_SYNTHESIS_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    className="btn-secondary"
                    style={{ fontSize: "11px", padding: "3px 8px", minHeight: "26px" }}
                    disabled={isReplySynthesizing}
                    onClick={() => void handleSynthesizeReply(preset.text)}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
            <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
              <input
                type="text"
                aria-label="Inbound reply text"
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Paste founder/prospect reply (e.g. 'Interested in beta', 'Send pricing')..."
                style={{ flex: "1 1 280px", padding: "8px 12px", fontSize: "12.5px" }}
              />
              <Button
                type="button"
                variant="secondary"
                disabled={!replyText.trim() || isReplySynthesizing}
                onClick={() => void handleSynthesizeReply(replyText)}
              >
                {isReplySynthesizing ? "Synthesizing..." : "Synthesize Reply"}
              </Button>
            </div>
          </div>
        )}

        {/* Filters Bar & Polarity Selector */}
        <div style={{ padding: "0 24px 16px 24px", display: "flex", flexDirection: "column", gap: "12px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
            <FilterBar
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              activeFilter={activeDimension}
              filterOptions={[
                { id: "all", label: "All Dimensions", count: project.claims.length },
                { id: "customer_problem", label: "Problem", count: project.claims.filter((c) => c.assumptionType === "customer_problem").length },
                { id: "demand", label: "Demand", count: project.claims.filter((c) => c.assumptionType === "demand").length },
                { id: "willingness_to_pay", label: "WTP", count: project.claims.filter((c) => c.assumptionType === "willingness_to_pay").length },
                { id: "market", label: "Market", count: project.claims.filter((c) => c.assumptionType === "market").length },
                { id: "differentiation", label: "Differentiation", count: project.claims.filter((c) => c.assumptionType === "differentiation").length },
                { id: "economics", label: "Economics", count: project.claims.filter((c) => c.assumptionType === "economics").length },
              ]}
              onFilterChange={setActiveDimension}
              searchPlaceholder="Search claims or evidence..."
            />

            {/* Relationship / Polarity Filter Toggle */}
            <div style={{ display: "flex", gap: "4px", background: "var(--surface-subtle)", padding: "3px", borderRadius: "8px" }}>
              <button
                type="button"
                onClick={() => setRelationshipFilter("all")}
                style={{
                  padding: "4px 10px",
                  borderRadius: "6px",
                  border: "none",
                  fontSize: "11.5px",
                  fontWeight: 600,
                  background: relationshipFilter === "all" ? "var(--surface-solid, #ffffff)" : "transparent",
                  color: relationshipFilter === "all" ? "var(--ink)" : "var(--muted)",
                  boxShadow: relationshipFilter === "all" ? "0 1px 3px rgba(0,0,0,0.06)" : "none",
                  cursor: "pointer",
                }}
              >
                All Evidence
              </button>
              <button
                type="button"
                onClick={() => setRelationshipFilter("supports")}
                style={{
                  padding: "4px 10px",
                  borderRadius: "6px",
                  border: "none",
                  fontSize: "11.5px",
                  fontWeight: 600,
                  background: relationshipFilter === "supports" ? "var(--surface-solid, #ffffff)" : "transparent",
                  color: relationshipFilter === "supports" ? "var(--good, #34c759)" : "var(--muted)",
                  boxShadow: relationshipFilter === "supports" ? "0 1px 3px rgba(0,0,0,0.06)" : "none",
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "4px",
                }}
              >
                <CheckCircle2 size={12} /> Supporting <span className="tabular">({supportingCount})</span>
              </button>
              <button
                type="button"
                onClick={() => setRelationshipFilter("contradicts")}
                style={{
                  padding: "4px 10px",
                  borderRadius: "6px",
                  border: "none",
                  fontSize: "11.5px",
                  fontWeight: 600,
                  background: relationshipFilter === "contradicts" ? "var(--surface-solid, #ffffff)" : "transparent",
                  color: relationshipFilter === "contradicts" ? "var(--bad, #ff3b30)" : "var(--muted)",
                  boxShadow: relationshipFilter === "contradicts" ? "0 1px 3px rgba(0,0,0,0.06)" : "none",
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "4px",
                }}
              >
                <XCircle size={12} /> Contradicting <span className="tabular">({contradictingCount})</span>
              </button>
            </div>
          </div>

          {/* Master Select All Row */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingTop: "6px" }}>
            <button
              type="button"
              onClick={toggleSelectAll}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                background: "none",
                border: "none",
                color: "var(--muted)",
                fontSize: "12px",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              {selectedClaimIds.size === filteredClaims.length && filteredClaims.length > 0 ? (
                <CheckSquare size={14} color="var(--accent)" />
              ) : (
                <Square size={14} />
              )}
              {selectedClaimIds.size === filteredClaims.length && filteredClaims.length > 0
                ? "Deselect All Claims"
                : <span>Select All <span className="tabular">({filteredClaims.length})</span></span>}
            </button>

            {selectedClaimIds.size > 0 && (
              <span style={{ fontSize: "12px", fontWeight: 700, color: "var(--accent)" }} className="tabular">
                {selectedClaimIds.size} of {filteredClaims.length} selected
              </span>
            )}
          </div>
        </div>

        {/* BATCH OPERATIONS STICKY TOOLBAR */}
        {selectedClaimIds.size > 0 && (
          <div
            style={{
              margin: "0 24px 16px 24px",
              padding: "12px 18px",
              borderRadius: "12px",
              background: "var(--ink, #1d1d1f)",
              color: "#ffffff",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "12px",
              boxShadow: "0 8px 24px rgba(0,0,0,0.18)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <span
                className="tabular"
                style={{
                  background: "rgba(255,255,255,0.2)",
                  padding: "3px 9px",
                  borderRadius: "980px",
                  fontSize: "12px",
                  fontWeight: 750,
                }}
              >
                {selectedClaimIds.size} Selected
              </span>
              <span style={{ fontSize: "12.5px", color: "rgba(255,255,255,0.8)" }}>
                Batch Actions:
              </span>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
              {project.hypotheses && project.hypotheses.length > 0 && (
                <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                  <select
                    value={batchHypothesisId}
                    onChange={(e) => setBatchHypothesisId(e.target.value)}
                    style={{
                      background: "rgba(255,255,255,0.12)",
                      color: "#ffffff",
                      border: "1px solid rgba(255,255,255,0.25)",
                      borderRadius: "6px",
                      padding: "5px 8px",
                      fontSize: "12px",
                      maxWidth: "200px",
                    }}
                  >
                    {project.hypotheses.map((h) => (
                      <option key={h.id} value={h.id} style={{ color: "#1d1d1f" }}>
                        [{h.category.toUpperCase()}] {h.statement}
                      </option>
                    ))}
                  </select>

                  <select
                    value={batchRelationship}
                    onChange={(e) => setBatchRelationship(e.target.value as "supports" | "contradicts")}
                    style={{
                      background: "rgba(255,255,255,0.12)",
                      color: "#ffffff",
                      border: "1px solid rgba(255,255,255,0.25)",
                      borderRadius: "6px",
                      padding: "5px 8px",
                      fontSize: "12px",
                    }}
                  >
                    <option value="supports" style={{ color: "#1d1d1f" }}>Supports</option>
                    <option value="contradicts" style={{ color: "#1d1d1f" }}>Contradicts</option>
                  </select>

                  <button
                    type="button"
                    onClick={handleBatchLinkHypothesis}
                    disabled={isBatchLinking}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "5px",
                      background: "var(--accent, #0071e3)",
                      color: "#ffffff",
                      border: "none",
                      borderRadius: "6px",
                      padding: "6px 12px",
                      fontSize: "12px",
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    <Link2 size={13} /> {isBatchLinking ? "Linking..." : "Link All to Hypothesis"}
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => setSelectedClaimIds(new Set())}
                style={{
                  background: "transparent",
                  color: "rgba(255,255,255,0.7)",
                  border: "1px solid rgba(255,255,255,0.2)",
                  borderRadius: "6px",
                  padding: "5px 10px",
                  fontSize: "11.5px",
                  cursor: "pointer",
                }}
              >
                Clear
              </button>
            </div>
          </div>
        )}

        {/* Claims Table / List */}
        <div className="ledger" style={{ padding: "0 24px 24px 24px" }}>
          {filteredClaims.length === 0 ? (
            <EmptyState
              compact
              title="No claims match this filter"
              description="Log first-party evidence, customer interview excerpts, or market research to populate claims."
              actionLabel="Log new evidence"
              onAction={() => setIsAddModalOpen(true)}
            />
          ) : (
            filteredClaims.map((claim) => {
              const claimEvidence = claim.evidenceIds
                .map((id) => project.evidence.find((item) => item.id === id))
                .filter((e): e is Evidence => Boolean(e));
              const isSelected = selectedClaimIds.has(claim.id);

              return (
                <article
                  key={claim.id}
                  className="ledger-row"
                  style={{
                    padding: "16px",
                    borderRadius: "12px",
                    background: isSelected ? "var(--accent-soft, rgba(0,113,227,0.06))" : "var(--surface)",
                    border: isSelected ? "1px solid var(--accent)" : "1px solid var(--line)",
                    boxShadow: isSelected ? "0 0 0 1px var(--accent)" : "none",
                    marginBottom: "12px",
                    transition: "all 0.12s ease",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "12px", marginBottom: "8px" }}>
                    <div style={{ display: "flex", alignItems: "flex-start", gap: "12px", flex: 1, minWidth: 0 }}>
                      <button
                        type="button"
                        onClick={() => toggleSelectClaim(claim.id)}
                        aria-label={isSelected ? `Deselect claim ${claim.text}` : `Select claim ${claim.text}`}
                        style={{
                          background: "none",
                          border: "none",
                          cursor: "pointer",
                          padding: "2px",
                          marginTop: "2px",
                          color: isSelected ? "var(--accent)" : "var(--muted)",
                        }}
                      >
                        {isSelected ? <CheckSquare size={16} /> : <Square size={16} />}
                      </button>

                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
                          <span className="chip" style={{ fontSize: "10.5px", textTransform: "uppercase" }}>
                            {claim.assumptionType.replaceAll("_", " ")}
                          </span>
                          <strong style={{ fontSize: "12px", color: "var(--accent)" }} className="tabular">
                            {claim.confidence}% confidence
                          </strong>
                        </div>
                        <h3 style={{ fontSize: "15px", fontWeight: 700, margin: 0, color: "var(--ink)", lineHeight: 1.4, wordBreak: "break-word", overflowWrap: "break-word" }}>
                          {claim.text}
                        </h3>
                      </div>
                    </div>

                    <ProvenanceBadge state={claim.status} />
                  </div>

                  {/* Connected Citation Pills & Citations */}
                  <div style={{ display: "flex", flexDirection: "column", gap: "6px", marginTop: "10px", paddingLeft: "28px" }}>
                    <span style={{ fontSize: "11px", fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.5px" }}>
                      Connected Evidence (<span className="tabular">{claimEvidence.length}</span> sources)
                    </span>

                    <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                      {claimEvidence.map((ev, idx) => {
                        const src = project.sources.find((s) => s.id === ev.sourceId);
                        const isSupp = ev.status !== "contradictory";

                        return (
                          <button
                            key={ev.id}
                            type="button"
                            onClick={() => openDrawer(ev)}
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "6px",
                              padding: "5px 10px",
                              borderRadius: "8px",
                              background: isSupp ? "var(--surface-solid, #ffffff)" : "var(--bad-soft, rgba(255, 59, 48, 0.08))",
                              border: `1px solid ${isSupp ? "var(--line)" : "rgba(255, 59, 48, 0.3)"}`,
                              fontSize: "12px",
                              color: isSupp ? "var(--ink)" : "var(--bad, #ff3b30)",
                              cursor: "pointer",
                              textAlign: "left",
                              transition: "all 0.12s ease",
                            }}
                          >
                            <span style={{ fontWeight: 700, color: "var(--accent)" }} className="tabular">
                              [{idx + 1}]
                            </span>
                            <span style={{ maxWidth: "240px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                              {src?.title ?? ev.summary}
                            </span>
                            <ProvenanceBadge state={ev.status} />
                            <DataProvenanceBadge evidence={ev} source={src} />
                            {ev.sentimentScore !== undefined && (
                              <span className="chip tabular" style={{ fontSize: "10.5px", padding: "1px 6px" }}>
                                Sentiment {ev.sentimentScore}%
                              </span>
                            )}
                            {ev.objectionTags?.map((tag) => (
                              <span key={tag} className="chip" style={{ fontSize: "10.5px", padding: "1px 6px" }}>
                                #{tag}
                              </span>
                            ))}
                            <span>{EVIDENCE_KIND_LABELS[ev.kind ?? "assumption"]}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      </section>

      {/* 2. Sources Directory Ledger */}
      {project.sources.length > 0 && (
        <section className="panel" style={{ borderRadius: "14px" }}>
          <header className="panel-header" style={{ padding: "16px 24px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <h2 style={{ fontSize: "15px", margin: 0 }}>Citations & Source Index</h2>
              <span style={{ fontSize: "12px", color: "var(--muted)" }} className="tabular">{project.sources.length} total source references</span>
            </div>
          </header>

          <div className="project-table" style={{ padding: "0 12px 12px 12px" }}>
            {project.sources.map((source, index) => (
              <button
                type="button"
                key={source.id}
                className="project-row static"
                onClick={() => openSourceOnlyDrawer(source)}
                style={{
                  width: "100%",
                  cursor: "pointer",
                  textAlign: "left",
                  padding: "12px 16px",
                  borderRadius: "10px",
                  margin: "4px 0",
                  display: "grid",
                  gridTemplateColumns: "36px 1fr 140px auto",
                  alignItems: "center",
                  gap: "12px",
                  background: "var(--surface)",
                  border: "1px solid var(--line)",
                }}
              >
                <span style={{ fontWeight: 700, color: "var(--accent)", fontSize: "12px" }} className="tabular">
                  [{index + 1}]
                </span>
                <div>
                  <strong style={{ fontSize: "13.5px", color: "var(--ink)" }}>{source.title}</strong>
                  <span style={{ fontSize: "12px", color: "var(--muted)", display: "block" }}>
                    {source.publisher} · {source.type.replaceAll("_", " ")}
                  </span>
                </div>
                <span style={{ fontSize: "12px", color: "var(--muted)" }} className="tabular">
                  {new Date(source.capturedAt).toLocaleDateString()}
                </span>
                <div style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                  <DataProvenanceBadge source={source} />
                  <ProvenanceBadge state={source.status} />
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* 3. Evidence Detail Drawer */}
      <EvidenceSourceDrawer
        isOpen={Boolean(drawerEvidence || drawerSource)}
        evidence={drawerEvidence}
        source={drawerSource}
        onClose={() => {
          setDrawerEvidence(null);
          setDrawerSource(null);
        }}
        onLinkHypothesis={(ev) => {
          setAttachModalEvidence(ev);
          setAttachHypothesisId(project.hypotheses?.[0]?.id ?? "");
        }}
      />

      {/* 4. Progressive Add Evidence Slide-Over Drawer */}
      {isAddModalOpen && onAddEvidence && (
        <AddEvidenceModal
          isOpen={isAddModalOpen}
          project={project}
          onClose={() => setIsAddModalOpen(false)}
          onAddEvidence={onAddEvidence}
          onNotice={onNotice}
        />
      )}

      {/* 5. Link Hypothesis Modal */}
      {attachModalEvidence && onAttachEvidenceToHypothesis && (
        <Modal
          isOpen={Boolean(attachModalEvidence)}
          title="Connect evidence to hypothesis"
          subtitle="Define how this evidence supports or challenges a tracked assumption."
          onClose={() => setAttachModalEvidence(null)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!attachHypothesisId) return;
              await onAttachEvidenceToHypothesis(project.id, attachHypothesisId, attachModalEvidence.id, attachRelationship);
              setAttachModalEvidence(null);
              onNotice?.("Evidence connected to hypothesis.");
            }}
            className="form-grid"
          >
            <label>
              <span>Hypothesis</span>
              <select value={attachHypothesisId} onChange={(e) => setAttachHypothesisId(e.target.value)}>
                {project.hypotheses?.map((h) => (
                  <option key={h.id} value={h.id}>
                    [{h.category.replaceAll("_", " ").toUpperCase()}] {h.statement}
                  </option>
                ))}
              </select>
            </label>

            <label>
              <span>Relationship</span>
              <select value={attachRelationship} onChange={(e) => setAttachRelationship(e.target.value as "supports" | "contradicts")}>
                <option value="supports">Supports Hypothesis</option>
                <option value="contradicts">Contradicts Hypothesis</option>
              </select>
            </label>

            <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", marginTop: "12px" }}>
              <Button type="button" variant="secondary" onClick={() => setAttachModalEvidence(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={isWorking}>
                {isWorking ? "Connecting..." : "Connect Evidence"}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

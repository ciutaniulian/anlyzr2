import {
  CheckCircle2,
  Plus,
  XCircle,
} from "lucide-react";
import { useState } from "react";
import type { BusinessProject } from "../../domain/project";
import type { Evidence, EvidenceDimension, EvidenceStatus, Source } from "../../domain/evidence";
import type { AddEvidencePayload } from "../../services/contracts";
import { FilterBar } from "../../components/ui/FilterBar";
import { Modal } from "../../components/ui/Modal";
import { ProvenanceBadge } from "../../components/ui/ProvenanceBadge";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { EvidenceSourceDrawer } from "../../components/ui/EvidenceSourceDrawer";

interface EvidenceLedgerViewProps {
  project: BusinessProject;
  isWorking?: boolean;
  onAddEvidence?: (projectId: string, payload: AddEvidencePayload) => Promise<BusinessProject>;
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

export function EvidenceLedgerView({
  project,
  isWorking,
  onAddEvidence,
  onAttachEvidenceToHypothesis,
  onNotice,
}: EvidenceLedgerViewProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [activeDimension, setActiveDimension] = useState<DimensionFilter>("all");
  const [relationshipFilter, setRelationshipFilter] = useState<RelationshipFilter>("all");

  // Drawer state
  const [drawerEvidence, setDrawerEvidence] = useState<Evidence | null>(null);
  const [drawerSource, setDrawerSource] = useState<Source | null>(null);

  // Modals state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [attachModalEvidence, setAttachModalEvidence] = useState<Evidence | null>(null);
  const [attachHypothesisId, setAttachHypothesisId] = useState<string>(project.hypotheses?.[0]?.id ?? "");
  const [attachRelationship, setAttachRelationship] = useState<"supports" | "contradicts">("supports");

  // Form State
  const [claimText, setClaimText] = useState("");
  const [dimension, setDimension] = useState<EvidenceDimension>("customer_problem");
  const [summary, setSummary] = useState("");
  const [sourceTitle, setSourceTitle] = useState("");
  const [sourceType, setSourceType] = useState<AddEvidencePayload["sourceType"]>("interview");
  const [sourcePublisher, setSourcePublisher] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [status, setStatus] = useState<EvidenceStatus>("verified");
  const [strength, setStrength] = useState<"weak" | "medium" | "strong">("strong");
  const [selectedHypothesisId, setSelectedHypothesisId] = useState<string>(project.hypotheses?.[0]?.id ?? "");
  const [relationship, setRelationship] = useState<"supports" | "contradicts">("supports");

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

  async function handleAddEvidenceSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!claimText.trim() || !summary.trim() || !sourceTitle.trim() || !onAddEvidence) return;
    try {
      await onAddEvidence(project.id, {
        claimText: claimText.trim(),
        dimension,
        summary: summary.trim(),
        sourceTitle: sourceTitle.trim(),
        sourceType,
        sourcePublisher: sourcePublisher.trim() || undefined,
        sourceUrl: sourceUrl.trim() || undefined,
        status,
        strength,
        hypothesisId: selectedHypothesisId || undefined,
        relationship,
      });
      setIsAddModalOpen(false);
      onNotice?.("Evidence item logged and verdict recalculated.");
      setClaimText("");
      setSummary("");
      setSourceTitle("");
      setSourcePublisher("");
      setSourceUrl("");
    } catch {
      // handled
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

  return (
    <div className="workspace-stack" style={{ gap: "20px" }}>
      {/* 1. Header & Quick Summary */}
      <section className="panel" style={{ borderRadius: "14px" }}>
        <header className="panel-header" style={{ padding: "18px 24px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "14px" }}>
          <div>
            <h2 style={{ fontSize: "16px", margin: 0, fontWeight: 700 }}>Claims & Evidence Ledger</h2>
            <span style={{ fontSize: "12px", color: "var(--muted)" }}>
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
                Log evidence
              </Button>
            )}
          </div>
        </header>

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
                <CheckCircle2 size={12} /> Supporting ({supportingCount})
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
                <XCircle size={12} /> Contradicting ({contradictingCount})
              </button>
            </div>
          </div>
        </div>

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

              return (
                <article
                  key={claim.id}
                  className="ledger-row"
                  style={{
                    padding: "16px",
                    borderRadius: "12px",
                    background: "var(--surface)",
                    border: "1px solid var(--line)",
                    marginBottom: "12px",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "12px", marginBottom: "8px" }}>
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
                        <span className="chip" style={{ fontSize: "10.5px", textTransform: "uppercase" }}>
                          {claim.assumptionType.replaceAll("_", " ")}
                        </span>
                        <strong style={{ fontSize: "12px", color: "var(--accent)" }}>
                          {claim.confidence}% confidence
                        </strong>
                      </div>
                      <h3 style={{ fontSize: "15px", fontWeight: 700, margin: 0, color: "var(--ink)", lineHeight: 1.4 }}>
                        {claim.text}
                      </h3>
                    </div>

                    <ProvenanceBadge state={claim.status} />
                  </div>

                  {/* Connected Citation Pills & Citations */}
                  <div style={{ display: "flex", flexDirection: "column", gap: "6px", marginTop: "10px" }}>
                    <span style={{ fontSize: "11px", fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.5px" }}>
                      Connected Evidence ({claimEvidence.length} sources)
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
                            <span style={{ fontWeight: 700, color: "var(--accent)" }}>
                              [{idx + 1}]
                            </span>
                            <span style={{ maxWidth: "240px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                              {src?.title ?? ev.summary}
                            </span>
                            <ProvenanceBadge state={ev.status} />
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
              <span style={{ fontSize: "12px", color: "var(--muted)" }}>{project.sources.length} total source references</span>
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
                <span style={{ fontWeight: 700, color: "var(--accent)", fontSize: "12px" }}>
                  [{index + 1}]
                </span>
                <div>
                  <strong style={{ fontSize: "13.5px", color: "var(--ink)" }}>{source.title}</strong>
                  <span style={{ fontSize: "12px", color: "var(--muted)", display: "block" }}>
                    {source.publisher} · {source.type.replaceAll("_", " ")}
                  </span>
                </div>
                <span style={{ fontSize: "12px", color: "var(--muted)" }}>
                  {new Date(source.capturedAt).toLocaleDateString()}
                </span>
                <ProvenanceBadge state={source.status} />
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

      {/* 4. Add Evidence Modal */}
      {isAddModalOpen && onAddEvidence && (
        <Modal
          isOpen={isAddModalOpen}
          title="Log new evidence"
          subtitle="Record customer quotes, discovery notes, survey metrics, or report findings."
          onClose={() => setIsAddModalOpen(false)}
          maxWidth="640px"
        >
          <form onSubmit={handleAddEvidenceSubmit} className="form-grid">
            <label>
              <span>Associated Claim / Conclusion</span>
              <input
                required
                value={claimText}
                onChange={(e) => setClaimText(e.target.value)}
                placeholder="e.g. 8 out of 10 controllers experience 4+ days of invoice review delays"
              />
            </label>

            <label>
              <span>Dimension</span>
              <select value={dimension} onChange={(e) => setDimension(e.target.value as EvidenceDimension)}>
                <option value="customer_problem">Customer Problem Urgency</option>
                <option value="demand">Market Demand</option>
                <option value="willingness_to_pay">Willingness to Pay</option>
                <option value="market">Market Size & Growth</option>
                <option value="differentiation">Differentiation</option>
                <option value="acquisition">Customer Acquisition</option>
                <option value="economics">Unit Economics</option>
              </select>
            </label>

            <label>
              <span>Evidence Observation / Quote</span>
              <textarea
                required
                rows={3}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Direct quote, observed workflow difficulty, or metric..."
              />
            </label>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
              <label>
                <span>Source Name / Title</span>
                <input
                  required
                  value={sourceTitle}
                  onChange={(e) => setSourceTitle(e.target.value)}
                  placeholder="e.g. Interview #3 — Construction CFO"
                />
              </label>

              <label>
                <span>Source Type</span>
                <select value={sourceType} onChange={(e) => setSourceType(e.target.value as AddEvidencePayload["sourceType"])}>
                  <option value="interview">Customer Interview</option>
                  <option value="market_report">Market Report</option>
                  <option value="website">Public Web Source / G2</option>
                  <option value="outreach_reply">Outreach Reply</option>
                  <option value="uploaded_document">Uploaded Document</option>
                  <option value="analytics_event">Analytics Telemetry</option>
                  <option value="user_observation">User Observation</option>
                  <option value="dataset">Industry Dataset</option>
                </select>
              </label>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
              <label>
                <span>Publisher / Contact (optional)</span>
                <input
                  value={sourcePublisher}
                  onChange={(e) => setSourcePublisher(e.target.value)}
                  placeholder="e.g. Acme Builders, Gartner"
                />
              </label>

              <label>
                <span>URL Reference (optional)</span>
                <input
                  type="url"
                  value={sourceUrl}
                  onChange={(e) => setSourceUrl(e.target.value)}
                  placeholder="https://..."
                />
              </label>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
              <label>
                <span>Verification State</span>
                <select value={status} onChange={(e) => setStatus(e.target.value as EvidenceStatus)}>
                  <option value="verified">Verified First-Party</option>
                  <option value="user_supplied">User Supplied</option>
                  <option value="discovered">Discovered Research</option>
                  <option value="contradictory">Contradictory Signal</option>
                  <option value="unverified">Unverified</option>
                </select>
              </label>

              <label>
                <span>Evidence Strength</span>
                <select value={strength} onChange={(e) => setStrength(e.target.value as "weak" | "medium" | "strong")}>
                  <option value="strong">Strong (Decisive signal)</option>
                  <option value="medium">Medium (Moderate signal)</option>
                  <option value="weak">Weak (Anecdotal)</option>
                </select>
              </label>
            </div>

            {project.hypotheses && project.hypotheses.length > 0 && (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                <label>
                  <span>Link to Hypothesis</span>
                  <select value={selectedHypothesisId} onChange={(e) => setSelectedHypothesisId(e.target.value)}>
                    <option value="">None</option>
                    {project.hypotheses.map((h) => (
                      <option key={h.id} value={h.id}>
                        [{h.category.replaceAll("_", " ").toUpperCase()}] {h.statement}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  <span>Relationship</span>
                  <select value={relationship} onChange={(e) => setRelationship(e.target.value as "supports" | "contradicts")}>
                    <option value="supports">Supports Hypothesis</option>
                    <option value="contradicts">Contradicts Hypothesis</option>
                  </select>
                </label>
              </div>
            )}

            <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", marginTop: "12px" }}>
              <Button type="button" variant="secondary" onClick={() => setIsAddModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={isWorking}>
                {isWorking ? "Saving..." : "Save Evidence Record"}
              </Button>
            </div>
          </form>
        </Modal>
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

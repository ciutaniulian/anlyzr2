import { BookOpen, ExternalLink, Plus } from "lucide-react";
import { useState } from "react";
import type { BusinessProject } from "../../domain/project";
import type { Evidence, EvidenceDimension, EvidenceStatus, Source } from "../../domain/evidence";
import type { AddEvidencePayload } from "../../services/contracts";
import { Drawer } from "../../components/ui/Drawer";
import { FilterBar } from "../../components/ui/FilterBar";
import { Modal } from "../../components/ui/Modal";
import { ProvenanceBadge } from "../../components/ui/ProvenanceBadge";

interface EvidenceLedgerViewProps {
  project: BusinessProject;
  isWorking?: boolean;
  onAddEvidence?: (projectId: string, payload: AddEvidencePayload) => Promise<BusinessProject>;
  onAttachEvidenceToHypothesis?: (projectId: string, hypothesisId: string, evidenceId: string, relationship: "supports" | "contradicts") => Promise<BusinessProject>;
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

export function EvidenceLedgerView({ project, isWorking, onAddEvidence, onAttachEvidenceToHypothesis, onNotice }: EvidenceLedgerViewProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [activeDimension, setActiveDimension] = useState<DimensionFilter>("all");
  const [selectedSource, setSelectedSource] = useState<Source | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [attachModalEvidence, setAttachModalEvidence] = useState<Evidence | null>(null);
  const [attachHypothesisId, setAttachHypothesisId] = useState<string>(project.hypotheses?.[0]?.id ?? "");
  const [attachRelationship, setAttachRelationship] = useState<"supports" | "contradicts">("supports");

  // New Evidence Form State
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
      onNotice?.("Evidence item recorded and verdict updated.");
      setClaimText("");
      setSummary("");
      setSourceTitle("");
      setSourcePublisher("");
      setSourceUrl("");
    } catch {
      // error handled in hook
    }
  }

  const filteredClaims = project.claims.filter((claim) => {
    const matchesDimension = activeDimension === "all" || claim.assumptionType === activeDimension;
    const matchesSearch =
      searchQuery.trim() === "" ||
      claim.text.toLowerCase().includes(searchQuery.toLowerCase()) ||
      claim.assumptionType.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesDimension && matchesSearch;
  });

  const dimensionCounts: Record<DimensionFilter, number> = {
    all: project.claims.length,
    market: project.claims.filter((c) => c.assumptionType === "market").length,
    customer_problem: project.claims.filter((c) => c.assumptionType === "customer_problem").length,
    demand: project.claims.filter((c) => c.assumptionType === "demand").length,
    willingness_to_pay: project.claims.filter((c) => c.assumptionType === "willingness_to_pay").length,
    differentiation: project.claims.filter((c) => c.assumptionType === "differentiation").length,
    acquisition: project.claims.filter((c) => c.assumptionType === "acquisition").length,
    economics: project.claims.filter((c) => c.assumptionType === "economics").length,
  };

  return (
    <div className="workspace-stack">
      <section className="panel">
        <header className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <h2 style={{ margin: 0 }}>Claims & evidence</h2>
            <span style={{ fontSize: "13px", color: "var(--muted)" }}>{project.claims.length} claims · {project.evidence.length} evidence items</span>
          </div>
          {onAddEvidence && (
            <button
              type="button"
              className="primary-action"
              style={{ fontSize: "12px", padding: "6px 12px", gap: "4px" }}
              onClick={() => setIsAddModalOpen(true)}
            >
              <Plus size={14} /> Add evidence
            </button>
          )}
        </header>

        <div style={{ padding: "16px 20px 0 20px" }}>
          <FilterBar
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            activeFilter={activeDimension}
            filterOptions={[
              { id: "all", label: "All", count: dimensionCounts.all },
              { id: "market", label: "Market", count: dimensionCounts.market },
              { id: "customer_problem", label: "Problem", count: dimensionCounts.customer_problem },
              { id: "demand", label: "Demand", count: dimensionCounts.demand },
              { id: "willingness_to_pay", label: "WTP", count: dimensionCounts.willingness_to_pay },
              { id: "differentiation", label: "Differentiation", count: dimensionCounts.differentiation },
              { id: "acquisition", label: "Acquisition", count: dimensionCounts.acquisition },
              { id: "economics", label: "Economics", count: dimensionCounts.economics },
            ]}
            onFilterChange={setActiveDimension}
            searchPlaceholder="Search claims..."
          />
        </div>

        <div className="ledger" style={{ padding: "0 20px 20px 20px" }}>
          {filteredClaims.length === 0 && (
            <p className="empty-inline">
              {project.claims.length === 0
                ? "No claims yet. Run research or add evidence."
                : "No claims match the selected search or dimension filter."}
            </p>
          )}

          {filteredClaims.map((claim) => (
            <article className="ledger-row" key={claim.id}>
              <div>
                <strong>{claim.text}</strong>
                <span>
                  {claim.assumptionType.replaceAll("_", " ")} · {claim.confidence}% confidence score
                </span>
              </div>
              <ProvenanceBadge state={claim.status} />

              <div className="evidence-nested">
                {claim.evidenceIds.map((id) => {
                  const evidenceItem = project.evidence.find((item) => item.id === id);
                  const sourceObj = evidenceItem ? project.sources.find((item) => item.id === evidenceItem.sourceId) : undefined;
                  return evidenceItem ? (
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", gap: "8px" }}>
                      <button
                        type="button"
                        key={id}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "6px",
                          background: "none",
                          border: "none",
                          padding: 0,
                          font: "inherit",
                          color: "inherit",
                          textAlign: "left",
                          cursor: sourceObj ? "pointer" : "default",
                        }}
                        onClick={() => sourceObj && setSelectedSource(sourceObj)}
                      >
                        <BookOpen size={14} />
                        <span>{evidenceItem.summary}</span>
                        <small style={{ display: "inline-flex", alignItems: "center", gap: "4px", flexWrap: "wrap" }}>
                          {sourceObj?.title ?? "Unknown source"} · <ProvenanceBadge state={evidenceItem.status} />
                          {sourceObj && <ExternalLink size={10} />}
                        </small>
                      </button>
                      {onAttachEvidenceToHypothesis && project.hypotheses && project.hypotheses.length > 0 && (
                        <button
                          type="button"
                          style={{ fontSize: "11px", padding: "2px 8px", background: "var(--surface-subtle)", border: "1px solid var(--line)", borderRadius: "4px", cursor: "pointer", whiteSpace: "nowrap" }}
                          onClick={() => {
                            setAttachModalEvidence(evidenceItem);
                            setAttachHypothesisId(project.hypotheses?.[0]?.id ?? "");
                          }}
                        >
                        Link
                        </button>
                      )}
                    </div>
                  ) : null;
                })}
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Sources Overview Ledger */}
      {project.sources.length > 0 && (
        <section className="panel">
          <header className="panel-header">
            <h2>Sources</h2>
            <span>{project.sources.length} sources</span>
          </header>
          <div className="project-table">
            {project.sources.map((source) => (
              <button
                type="button"
                key={source.id}
                className="project-row static"
                onClick={() => setSelectedSource(source)}
                style={{ cursor: "pointer", textAlign: "left" }}
              >
                <div>
                  <strong>{source.title}</strong>
                  <span>{source.publisher} · {source.type.replaceAll("_", " ")}</span>
                </div>
                <ProvenanceBadge state={source.status} />
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Source Provenance Drawer */}
      <Drawer
        isOpen={Boolean(selectedSource)}
        title={selectedSource?.title ?? "Source"}
        subtitle={`Publisher: ${selectedSource?.publisher ?? "--"}`}
        onClose={() => setSelectedSource(null)}
      >
        {selectedSource && (
          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <div className="metric">
              <span>Type</span>
              <strong>{selectedSource.type.replaceAll("_", " ")}</strong>
            </div>
            <div className="metric">
              <span>Status</span>
              <strong><ProvenanceBadge state={selectedSource.status} /></strong>
            </div>
            <div className="metric">
              <span>Captured</span>
              <strong>{new Date(selectedSource.capturedAt).toLocaleDateString()}</strong>
            </div>
            {selectedSource.url && (
              <div className="metric">
              <span>URL</span>
                <a href={selectedSource.url} target="_blank" rel="noopener noreferrer" style={{ color: "var(--accent)" }}>
                  {selectedSource.url}
                </a>
              </div>
            )}
            <div className="metric">
              <span>Note</span>
              <p style={{ margin: 0, fontSize: "13px", lineHeight: 1.5 }}>{selectedSource.note}</p>
            </div>
          </div>
        )}
      </Drawer>

      {/* Add Evidence Modal */}
      {isAddModalOpen && onAddEvidence && (
        <Modal
          isOpen={isAddModalOpen}
          title="Add evidence"
          subtitle="Record an interview, survey, or metric."
          onClose={() => setIsAddModalOpen(false)}
        >
          <form onSubmit={handleAddEvidenceSubmit} className="form-grid">
            <label>
              <span>Claim</span>
              <input
                required
                value={claimText}
                onChange={(e) => setClaimText(e.target.value)}
                placeholder="e.g. 7 out of 10 construction buyers experience 5+ day invoice delays"
              />
            </label>
            <label>
              <span>Dimension</span>
              <select value={dimension} onChange={(e) => setDimension(e.target.value as EvidenceDimension)}>
                <option value="market">Market Size & Growth</option>
                <option value="customer_problem">Customer Problem Urgency</option>
                <option value="demand">Market Demand</option>
                <option value="willingness_to_pay">Willingness to Pay</option>
                <option value="differentiation">Differentiation</option>
                <option value="acquisition">Customer Acquisition</option>
                <option value="economics">Unit Economics</option>
              </select>
            </label>
            <label>
              <span>Summary</span>
              <textarea
                required
                rows={3}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                  placeholder="Quote, observation, or metric"
              />
            </label>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
              <label>
                <span>Source</span>
                <input
                  required
                  value={sourceTitle}
                  onChange={(e) => setSourceTitle(e.target.value)}
                  placeholder="e.g. Customer Interview #4"
                />
              </label>
              <label>
                <span>Type</span>
                <select value={sourceType} onChange={(e) => setSourceType(e.target.value as AddEvidencePayload["sourceType"])}>
                  <option value="interview">Interview</option>
                  <option value="market_report">Market Report</option>
                  <option value="website">Website</option>
                  <option value="uploaded_document">Uploaded Document</option>
                  <option value="outreach_reply">Outreach Reply</option>
                  <option value="analytics_event">Analytics Event</option>
                  <option value="user_observation">User Observation</option>
                  <option value="dataset">Dataset</option>
                </select>
              </label>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
              <label>
                <span>Publisher (optional)</span>
                <input
                  value={sourcePublisher}
                  onChange={(e) => setSourcePublisher(e.target.value)}
                  placeholder="e.g. Gartner, Internal Notes"
                />
              </label>
              <label>
                <span>Source URL (optional)</span>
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
                <span>Status</span>
                <select value={status} onChange={(e) => setStatus(e.target.value as EvidenceStatus)}>
                  <option value="verified">Verified</option>
                  <option value="contradictory">Contradictory</option>
                  <option value="discovered">Discovered</option>
                  <option value="user_supplied">User Supplied</option>
                  <option value="unverified">Unverified</option>
                  <option value="stale">Stale</option>
                </select>
              </label>
              <label>
                <span>Strength</span>
                <select value={strength} onChange={(e) => setStrength(e.target.value as "weak" | "medium" | "strong")}>
                  <option value="strong">Strong</option>
                  <option value="medium">Medium</option>
                  <option value="weak">Weak</option>
                </select>
              </label>
            </div>
            {project.hypotheses && project.hypotheses.length > 0 && (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                <label>
                  <span>Hypothesis</span>
                  <select value={selectedHypothesisId} onChange={(e) => setSelectedHypothesisId(e.target.value)}>
                    <option value="">None</option>
                    {project.hypotheses.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.category.toUpperCase()}: {h.statement.slice(0, 40)}...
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
            <p className="evidence-preview-note">
              Saving will recalculate this project's verdict from the selected provenance, evidence strength, and hypothesis relationship.
            </p>
            <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", marginTop: "10px" }}>
              <button type="button" onClick={() => setIsAddModalOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="primary-action" disabled={isWorking}>
                {isWorking ? "Saving..." : "Save Evidence"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Link Hypothesis Modal */}
      {attachModalEvidence && onAttachEvidenceToHypothesis && (
        <Modal
          isOpen={Boolean(attachModalEvidence)}
          title="Link evidence"
          subtitle="Choose how this evidence affects a hypothesis."
          onClose={() => setAttachModalEvidence(null)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!attachHypothesisId) return;
              await onAttachEvidenceToHypothesis(project.id, attachHypothesisId, attachModalEvidence.id, attachRelationship);
              setAttachModalEvidence(null);
              onNotice?.("Evidence item linked to hypothesis and confidence recalculated.");
            }}
            className="form-grid"
          >
            <label>
              <span>Hypothesis</span>
              <select value={attachHypothesisId} onChange={(e) => setAttachHypothesisId(e.target.value)}>
                {project.hypotheses?.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.category.toUpperCase()}: {h.statement.slice(0, 40)}...
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Relationship</span>
              <select value={attachRelationship} onChange={(e) => setAttachRelationship(e.target.value as "supports" | "contradicts")}>
                <option value="supports">Supports</option>
                <option value="contradicts">Contradicts</option>
              </select>
            </label>
            <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", marginTop: "10px" }}>
              <button type="button" onClick={() => setAttachModalEvidence(null)}>
                Cancel
              </button>
              <button type="submit" className="primary-action" disabled={isWorking}>
                {isWorking ? "Linking..." : "Link evidence"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

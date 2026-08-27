import { BookOpen, ExternalLink, Plus } from "lucide-react";
import { useState } from "react";
import type { BusinessProject } from "../../domain/project";
import type { EvidenceDimension, EvidenceStatus, Source } from "../../domain/evidence";
import type { AddEvidencePayload } from "../../services/contracts";
import { Drawer } from "../../components/ui/Drawer";
import { FilterBar } from "../../components/ui/FilterBar";
import { Modal } from "../../components/ui/Modal";

interface EvidenceLedgerViewProps {
  project: BusinessProject;
  isWorking?: boolean;
  onAddEvidence?: (projectId: string, payload: AddEvidencePayload) => Promise<BusinessProject>;
  onNotice?: (message: string) => void;
}

type DimensionFilter = "all" | "market" | "customer_problem" | "demand" | "willingness_to_pay" | "differentiation" | "economics";

export function EvidenceLedgerView({ project, isWorking, onAddEvidence, onNotice }: EvidenceLedgerViewProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [activeDimension, setActiveDimension] = useState<DimensionFilter>("all");
  const [selectedSource, setSelectedSource] = useState<Source | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  // New Evidence Form State
  const [claimText, setClaimText] = useState("");
  const [dimension, setDimension] = useState<EvidenceDimension>("customer_problem");
  const [summary, setSummary] = useState("");
  const [sourceTitle, setSourceTitle] = useState("");
  const [sourceType, setSourceType] = useState<AddEvidencePayload["sourceType"]>("interview");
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
    economics: project.claims.filter((c) => c.assumptionType === "economics").length,
  };

  return (
    <div className="workspace-stack">
      <section className="panel">
        <header className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <h2 style={{ margin: 0 }}>Claims & Provenance Ledger</h2>
            <span style={{ fontSize: "13px", color: "var(--muted)" }}>{project.claims.length} claims · {project.evidence.length} evidence items</span>
          </div>
          {onAddEvidence && (
            <button
              type="button"
              className="primary-action"
              style={{ fontSize: "12px", padding: "6px 12px", gap: "4px" }}
              onClick={() => setIsAddModalOpen(true)}
            >
              <Plus size={14} /> Add Direct Evidence
            </button>
          )}
        </header>

        <div style={{ padding: "16px 20px 0 20px" }}>
          <FilterBar
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            activeFilter={activeDimension}
            filterOptions={[
              { id: "all", label: "All Dimensions", count: dimensionCounts.all },
              { id: "market", label: "Market", count: dimensionCounts.market },
              { id: "customer_problem", label: "Problem", count: dimensionCounts.customer_problem },
              { id: "demand", label: "Demand", count: dimensionCounts.demand },
              { id: "willingness_to_pay", label: "WTP", count: dimensionCounts.willingness_to_pay },
              { id: "differentiation", label: "Differentiation", count: dimensionCounts.differentiation },
              { id: "economics", label: "Economics", count: dimensionCounts.economics },
            ]}
            onFilterChange={setActiveDimension}
            searchPlaceholder="Filter claims by text or dimension..."
          />
        </div>

        <div className="ledger" style={{ padding: "0 20px 20px 20px" }}>
          {filteredClaims.length === 0 && (
            <p className="empty-inline">
              {project.claims.length === 0
                ? "No evidence-backed claims recorded yet. Run mock research or add direct evidence to build provenance."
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
              <span
                className={`status status-${
                  claim.status === "verified" ? "strong" : claim.status === "synthetic" ? "unknown" : "promising"
                }`}
              >
                {claim.status.replaceAll("_", " ")}
              </span>

              <div className="evidence-nested">
                {claim.evidenceIds.map((id) => {
                  const evidenceItem = project.evidence.find((item) => item.id === id);
                  const sourceObj = evidenceItem ? project.sources.find((item) => item.id === evidenceItem.sourceId) : undefined;
                  return evidenceItem ? (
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
                      <small style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                        {sourceObj?.title ?? "Unknown source"} · {evidenceItem.status.replaceAll("_", " ")}
                        {sourceObj && <ExternalLink size={10} />}
                      </small>
                    </button>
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
            <h2>Sources & Citations Index</h2>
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
                <span className={`status status-${source.status === "verified" ? "strong" : "unknown"}`}>
                  {source.status}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Source Provenance Drawer */}
      <Drawer
        isOpen={Boolean(selectedSource)}
        title={selectedSource?.title ?? "Source Provenance"}
        subtitle={`Publisher: ${selectedSource?.publisher ?? "--"}`}
        onClose={() => setSelectedSource(null)}
      >
        {selectedSource && (
          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <div className="metric">
              <span>Source Type</span>
              <strong style={{ textTransform: "capitalize" }}>{selectedSource.type.replaceAll("_", " ")}</strong>
            </div>
            <div className="metric">
              <span>Status</span>
              <strong style={{ textTransform: "capitalize" }}>{selectedSource.status}</strong>
            </div>
            <div className="metric">
              <span>Captured At</span>
              <strong>{new Date(selectedSource.capturedAt).toLocaleDateString()}</strong>
            </div>
            <div>
              <strong style={{ fontSize: "13px", color: "var(--muted)", display: "block", marginBottom: "4px" }}>Note & Context</strong>
              <p style={{ fontSize: "13px", lineHeight: 1.5 }}>{selectedSource.note}</p>
            </div>
            {selectedSource.url && (
              <a
                href={selectedSource.url}
                target="_blank"
                rel="noreferrer"
                className="primary-action"
                style={{ display: "inline-flex", alignItems: "center", gap: "6px", textDecoration: "none" }}
              >
                Open Source URL <ExternalLink size={14} />
              </a>
            )}
          </div>
        )}
      </Drawer>

      {/* Add Evidence Modal */}
      {isAddModalOpen && (
        <Modal
          isOpen={isAddModalOpen}
          title="Add Direct Customer Evidence"
          subtitle={`Project: ${project.name}`}
          onClose={() => setIsAddModalOpen(false)}
        >
          <form onSubmit={handleAddEvidenceSubmit} className="form-grid">
            <label>
              <span>Underlying Claim Statement</span>
              <input
                required
                value={claimText}
                onChange={(e) => setClaimText(e.target.value)}
                placeholder="e.g. Finance managers spend 10+ hours on invoice reconciliation"
              />
            </label>
            <label>
              <span>Evidence Dimension</span>
              <select value={dimension} onChange={(e) => setDimension(e.target.value as EvidenceDimension)}>
                <option value="customer_problem">Customer Problem</option>
                <option value="demand">Demand</option>
                <option value="willingness_to_pay">Willingness to Pay</option>
                <option value="differentiation">Differentiation</option>
                <option value="market">Market</option>
                <option value="economics">Economics</option>
              </select>
            </label>
            <label>
              <span>Evidence Summary / Digest</span>
              <textarea
                required
                rows={3}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Direct customer quote, interview observation, or analytics metric result"
              />
            </label>
            <label>
              <span>Source Title</span>
              <input
                required
                value={sourceTitle}
                onChange={(e) => setSourceTitle(e.target.value)}
                placeholder="e.g. Customer Interview Digest #4 or Landing Page Analytics"
              />
            </label>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
              <label>
                <span>Status</span>
                <select value={status} onChange={(e) => setStatus(e.target.value as EvidenceStatus)}>
                  <option value="verified">Verified</option>
                  <option value="contradictory">Contradictory</option>
                  <option value="user_supplied">User Supplied</option>
                  <option value="unverified">Unverified</option>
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
                  <span>Link Hypothesis</span>
                  <select value={selectedHypothesisId} onChange={(e) => setSelectedHypothesisId(e.target.value)}>
                    <option value="">-- None --</option>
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
    </div>
  );
}

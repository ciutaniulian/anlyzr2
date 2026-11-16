import { BookOpen, Calendar, CheckCircle2, ExternalLink, Globe, Link2, Quote, XCircle } from "lucide-react";
import { EVIDENCE_KIND_LABELS, type Evidence, type Source } from "../../domain/evidence";
import { Drawer } from "./Drawer";
import { DataProvenanceBadge, ProvenanceBadge } from "./ProvenanceBadge";

interface EvidenceSourceDrawerProps {
  isOpen: boolean;
  evidence: Evidence | null;
  source: Source | null;
  onClose: () => void;
  onLinkHypothesis?: (evidence: Evidence) => void;
}

export function EvidenceSourceDrawer({
  isOpen,
  evidence,
  source,
  onClose,
  onLinkHypothesis,
}: EvidenceSourceDrawerProps) {
  if (!isOpen || (!evidence && !source)) return null;

  const title = source?.title ?? evidence?.summary ?? "Evidence Detail";
  const publisher = source?.publisher ?? "Logged Signal";
  const isContradicting = evidence?.status === "contradictory" || source?.status === "contradictory";
  const isSupporting = !isContradicting;

  return (
    <Drawer
      isOpen={isOpen}
      title={title}
      subtitle={`Source: ${publisher} · ${source?.type ? source.type.replaceAll("_", " ") : "Direct Record"}`}
      onClose={onClose}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
        {evidence && <p style={{ margin: 0, fontSize: 12, color: "var(--muted)" }}>Evidence kind: {EVIDENCE_KIND_LABELS[evidence.kind ?? "assumption"]}</p>}
        {/* Relationship Banner */}
        <div
          style={{
            padding: "12px 16px",
            borderRadius: "10px",
            background: isSupporting
              ? "var(--good-soft, rgba(52, 199, 89, 0.1))"
              : isContradicting
              ? "var(--bad-soft, rgba(255, 59, 48, 0.1))"
              : "var(--surface-subtle)",
            border: `1px solid ${
              isSupporting
                ? "rgba(52, 199, 89, 0.3)"
                : isContradicting
                ? "rgba(255, 59, 48, 0.3)"
                : "var(--line)"
            }`,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            {isSupporting ? (
              <CheckCircle2 size={18} color="var(--good, #34c759)" />
            ) : isContradicting ? (
              <XCircle size={18} color="var(--bad, #ff3b30)" />
            ) : (
              <BookOpen size={18} color="var(--accent)" />
            )}
            <strong
              style={{
                fontSize: "13px",
                textTransform: "uppercase",
                letterSpacing: "0.5px",
                color: isSupporting
                  ? "var(--good, #248a3d)"
                  : isContradicting
                  ? "var(--bad, #d70015)"
                  : "var(--ink)",
              }}
            >
              {isSupporting
                ? "Supporting Evidence"
                : isContradicting
                ? "Contradicting Evidence"
                : "Contextual Signal"}
            </strong>
          </div>
          <span style={{ fontSize: "12px", fontWeight: 700, textTransform: "capitalize", color: "var(--ink)" }}>
            Strength: {evidence?.strength ?? "Strong"}
          </span>
        </div>

        {/* Excerpt / Summary */}
        {evidence?.summary && (
          <div
            style={{
              padding: "14px 16px",
              borderRadius: "12px",
              border: "1px solid var(--line)",
              background: "var(--surface-subtle)",
              display: "flex",
              flexDirection: "column",
              gap: "8px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <span
                style={{
                  fontSize: "11px",
                  color: "var(--muted)",
                  textTransform: "uppercase",
                  letterSpacing: "0.5px",
                  fontWeight: 650,
                }}
              >
                Evidence Excerpt & Observation
              </span>
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "4px",
                  padding: "2px 8px",
                  borderRadius: "980px",
                  fontSize: "10.5px",
                  fontWeight: 650,
                  letterSpacing: "0.04em",
                  textTransform: "uppercase",
                  background: "var(--accent-soft)",
                  color: "var(--accent)",
                }}
              >
                <Quote size={11} /> Quote
              </span>
            </div>
            <blockquote
              style={{
                margin: 0,
                padding: 0,
                fontSize: "13.5px",
                lineHeight: 1.55,
                color: "var(--ink)",
                fontStyle: "italic",
                border: "none",
              }}
            >
              &ldquo;{evidence.summary}&rdquo;
            </blockquote>
          </div>
        )}

        {/* Metadata Grid */}
        <div className="summary-grid compact" style={{ gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
          <div className="metric">
            <span>Dimension</span>
            <strong style={{ textTransform: "capitalize" }}>
              {evidence?.dimension ? evidence.dimension.replaceAll("_", " ") : "Customer Problem"}
            </strong>
          </div>

          <div className="metric">
            <span>Verification Status</span>
            <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
              <ProvenanceBadge state={evidence?.status ?? source?.status ?? "verified"} />
              <DataProvenanceBadge evidence={evidence} source={source} />
            </div>
          </div>

          <div className="metric">
            <span>Source Type</span>
            <strong style={{ textTransform: "capitalize" }}>
              {source?.type ? source.type.replaceAll("_", " ") : "User Recorded"}
            </strong>
          </div>

          <div className="metric">
            <span>Captured Date</span>
            <strong style={{ display: "flex", alignItems: "center", gap: "4px" }}>
              <Calendar size={12} />
              {source?.capturedAt
                ? new Date(source.capturedAt).toLocaleDateString()
                : "Recent"}
            </strong>
          </div>
        </div>

        {/* Sentiment & Objection Tags if present */}
        {(evidence?.sentimentScore !== undefined || (evidence?.objectionTags && evidence.objectionTags.length > 0)) && (
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            {evidence.sentimentScore !== undefined && (
              <span className="chip tabular" style={{ fontSize: "11px" }}>
                Sentiment: {evidence.sentimentScore}%
              </span>
            )}
            {evidence.objectionTags?.map((tag) => (
              <span key={tag} className="chip" style={{ fontSize: "11px" }}>
                #{tag}
              </span>
            ))}
          </div>
        )}

        {/* Source URL link if present */}
        {source?.url && (
          <div
            style={{
              padding: "12px 14px",
              background: "var(--surface-subtle)",
              borderRadius: "10px",
              border: "1px solid var(--line)",
            }}
          >
            <span style={{ fontSize: "11px", color: "var(--muted)", textTransform: "uppercase", display: "block", marginBottom: "4px" }}>
              External Reference URL
            </span>
            <a
              href={source.url}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                color: "var(--accent)",
                fontSize: "13px",
                fontWeight: 600,
                wordBreak: "break-all",
              }}
            >
              <Globe size={14} />
              <span>{source.url}</span>
              <ExternalLink size={12} />
            </a>
          </div>
        )}

        {/* Source Note */}
        {source?.note && (
          <div>
            <span style={{ fontSize: "11px", color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.5px", display: "block", marginBottom: "4px" }}>
              Source Context & Notes
            </span>
            <p style={{ margin: 0, fontSize: "13px", color: "var(--muted)", lineHeight: 1.5 }}>
              {source.note}
            </p>
          </div>
        )}

        {/* Hypothesis link action */}
        {evidence && onLinkHypothesis && (
          <div style={{ marginTop: "auto", paddingTop: "16px", borderTop: "1px solid var(--line)" }}>
            <button
              type="button"
              className="primary-action"
              style={{ width: "100%", justifyContent: "center", fontSize: "13px" }}
              onClick={() => {
                onClose();
                onLinkHypothesis(evidence);
              }}
            >
              <Link2 size={14} /> Connect to another hypothesis
            </button>
          </div>
        )}
      </div>
    </Drawer>
  );
}

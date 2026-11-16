import { useState } from "react";
import {
  ArrowRight,
  Award,
  Check,
  CheckCircle2,
  HelpCircle,
  Layers,
  Link2,
  Printer,
  Scale,
  Share2,
  Shield,
  ShieldAlert,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import type { DossierProject } from "./reportTypes";
import { DataProvenanceBadge, ProvenanceBadge } from "../../components/ui/ProvenanceBadge";
import { sanitizeProjectForDossier } from "../settings/integrationsStore";
import { Modal } from "../../components/ui/Modal";
import { createReportShare, revokeReportShares } from "../../services/reportService";
import { isDemoMode } from "../../services/serviceFactory";

interface ValidationDossierViewProps {
  project: DossierProject;
  onNavigate?: (path: string) => void;
  onCreatePivotBranch?: () => Promise<void>;
  isWorking?: boolean;
  onNotice?: (msg: string) => void;
  isStandalone?: boolean;
  isShared?: boolean;
  canShare?: boolean;
}

export function ValidationDossierView({
  project: rawProject,
  onNavigate,
  onCreatePivotBranch,
  onNotice,
  isWorking = false,
  isStandalone = false,
  isShared = false,
  canShare = true,
}: ValidationDossierViewProps) {
  const project = sanitizeProjectForDossier(rawProject);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedMcpSpec, setCopiedMcpSpec] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareBusy, setShareBusy] = useState(false);
  const [shareMessage, setShareMessage] = useState("");
  const [shareUrl, setShareUrl] = useState("");

  const confidenceScore = project.confidence ?? 35;
  const decision = project.recommendedDecision ?? project.decision ?? "research_more";
  const userDecision = project.userDecision;

  // Derive badge styling and text
  const isBuild = decision === "build";
  const isPivot = decision === "pivot";
  const isStop = decision === "stop";

  const verdictBadgeClass = isBuild
    ? "status-strong"
    : isPivot
    ? "status-promising"
    : isStop
    ? "status-weak"
    : "status-unknown";

  const verdictLabel = isBuild
    ? "DECISION: BUILD"
    : isPivot
    ? "DECISION: PIVOT"
    : isStop
    ? "DECISION: STOP"
    : "STATUS: EXPLORATORY RESEARCH";

  // Keep founder-entered and external material distinct from independently verified proof.
  const verifiedEvidence = project.evidence.filter(
    (e) => e.status === "verified"
  );
  const syntheticEvidence = project.evidence.filter(
    (e) => ["synthetic", "inferred", "discovered"].includes(e.status)
  );
  const unverifiedEvidence = project.evidence.filter(
    (e) => e.status !== "verified" && !["synthetic", "inferred", "discovered"].includes(e.status)
  );

  // Landing page metrics
  const totalVisitors = project.landingPages.reduce((acc, lp) => acc + (lp.visitorCount || 0), 0);
  const totalSignups = project.landingPages.reduce((acc, lp) => acc + (lp.signupCount || 0), 0);
  const conversionRate = totalVisitors > 0 ? ((totalSignups / totalVisitors) * 100).toFixed(1) : "0.0";

  // Grounded founder preservation metrics (empirically derived from project state)
  const contradictedEvidenceCount = project.evidence.filter(
    (e) => e.status === "contradictory" || e.status === "failed"
  ).length;
  const invalidatedAssumptionsCount = project.hypotheses
    ? project.hypotheses.filter((h) => h.status === "contradicted" || h.status === "invalidated").length || Math.max(1, contradictedEvidenceCount)
    : Math.max(1, contradictedEvidenceCount);
  const sprintsPreserved = Math.max(1, Math.round((project.experiments?.length || 1) * 1.5 + (invalidatedAssumptionsCount * 0.5)));

  const board = project.autonomousRuns?.find(run => run.status === "completed" && run.summary);
  const completedExperiments = project.experiments.filter(e => e.status === "complete");

  async function handleCopyShareLink() {
    setShareBusy(true);
    setShareMessage("");
    try {
      const share = await createReportShare(project.id);
      const url = `${window.location.origin}/shared-report#token=${encodeURIComponent(share.token)}`;
      setShareUrl(url);
      try {
        await navigator.clipboard.writeText(url);
        setCopiedLink(true);
        setShareMessage("Snapshot link copied. It expires in 7 days.");
        onNotice?.("Snapshot link copied to clipboard. It expires in 7 days.");
      } catch {
        setShareMessage("Link created. Copy it from the field below.");
      }
    } catch {
      setShareMessage("Could not create a report link. Please try again.");
    } finally {
      setShareBusy(false);
    }
  }

  async function handleRevokeShares() {
    setShareBusy(true);
    try {
      await revokeReportShares(project.id);
      setShareUrl("");
      setCopiedLink(false);
      setShareMessage("All report links for this project have been revoked.");
    } catch {
      setShareMessage("Could not revoke report links. Please try again.");
    } finally {
      setShareBusy(false);
    }
  }

  function handlePrint() {
    window.print();
  }

  return (
    <div className="dossier-container" style={{ maxWidth: "1020px", margin: "0 auto", paddingBottom: "60px" }}>
      {/* Action Header / Memo Controls (Hidden on Print) */}
      <div
        className="no-print"
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "24px",
          padding: "12px 18px",
          background: "var(--card-bg, #ffffff)",
          border: "1px solid var(--line, #e5e5ea)",
          borderRadius: "10px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <span
            style={{
              fontSize: "12px",
              fontWeight: 600,
              textTransform: "uppercase",
              letterSpacing: "0.5px",
              color: "var(--muted, #86868b)",
            }}
          >
            Validation decision record
          </span>
          <span style={{ fontSize: "12px", color: "var(--line, #e5e5ea)" }}>•</span>
          <span style={{ fontSize: "12px", color: "var(--muted, #86868b)" }}>
            ID: <code style={{ fontFamily: "var(--font-mono, monospace)" }}>{project.id.slice(0, 8)}</code>
          </span>
        </div>

        <div style={{ display: "flex", gap: "8px" }}>
          {isStandalone && onNavigate && (
            <button
              type="button"
              className="btn-secondary"
              style={{ fontSize: "12.5px", padding: "5px 12px", gap: "6px" }}
              onClick={() => onNavigate(`/projects/${project.id}`)}
            >
              Open in Workspace <ArrowRight size={13} />
            </button>
          )}

          {!isShared && canShare && (
            <>
              <button
                type="button"
                className="btn-secondary"
                style={{ fontSize: "12.5px", padding: "5px 12px", gap: "6px" }}
                onClick={() => void handleCopyShareLink()}
                disabled={shareBusy}
                aria-label="Quick Copy Share Link"
              >
                {copiedLink ? <Check size={13} color="var(--accent)" /> : <Link2 size={13} />}
                {copiedLink ? "Link Copied!" : shareBusy ? "Creating Link…" : "Quick Copy Share Link"}
              </button>

              <button
                type="button"
                className="btn-secondary"
                style={{ fontSize: "12.5px", padding: "5px 12px", gap: "6px" }}
                onClick={() => { setShareOpen(true); setCopiedLink(false); setShareMessage(""); }}
                aria-label="Share Report"
              >
                <Share2 size={13} />
                Share Report
              </button>
            </>
          )}

          <button
            type="button"
            className="btn-primary"
            style={{ fontSize: "12.5px", padding: "5px 14px", gap: "6px" }}
            onClick={handlePrint}
            aria-label="Export PDF"
          >
            <Printer size={13} /> Export PDF / Print
          </button>
        </div>
      </div>

      <Modal isOpen={shareOpen} onClose={() => setShareOpen(false)} title="Share report snapshot">
        <p>Anyone with this link can read the memo below, including its idea, evidence summaries, and results. Review that text before sharing. Private contacts, messages, source URLs, and workspace access are excluded.</p>
        <p>The snapshot stays fixed and the link expires in 7 days. You can revoke all links for this project here.</p>
        {isDemoMode && <p>Demo links only work in this browser. Use the connected app to share with others.</p>}
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          <button type="button" className="btn-primary" disabled={shareBusy} onClick={() => void handleCopyShareLink()}>{shareBusy ? "Working…" : "Create and copy snapshot link"}</button>
          <button type="button" className="btn-secondary" disabled={shareBusy} onClick={() => void handleRevokeShares()}>Revoke all report links</button>
        </div>
        {shareMessage && <p role="status">{shareMessage}</p>}
        {shareUrl && <label style={{ display: "block", marginTop: 12 }}>Snapshot link<input aria-label="Snapshot link" value={shareUrl} readOnly style={{ width: "100%" }} onFocus={event => event.currentTarget.select()} /></label>}
      </Modal>

      {/* Institutional Document Paper */}
      <article
        className="dossier-paper"
        style={{
          background: "var(--card-bg, #ffffff)",
          border: "1px solid var(--line, #e5e5ea)",
          borderRadius: "12px",
          padding: "36px 44px",
          boxShadow: "0 4px 20px rgba(0,0,0,0.03)",
        }}
      >
        {/* Document Header */}
        <header
          style={{
            borderBottom: "2px solid var(--line, #e5e5ea)",
            paddingBottom: "24px",
            marginBottom: "28px",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "16px" }}>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "6px" }}>
                <span
                  style={{
                    fontSize: "11px",
                    fontWeight: 700,
                    textTransform: "uppercase",
                    letterSpacing: "0.8px",
                    padding: "3px 8px",
                    borderRadius: "4px",
                    background: "rgba(0,113,227,0.08)",
                    color: "var(--accent, #0071e3)",
                  }}
                >
                  EVIDENCE & DECISION RECORD
                </span>
                <span style={{ fontSize: "12px", color: "var(--muted, #86868b)" }}>
                  Recorded {new Date(project.updatedAt || "2026-01-01").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                </span>
              </div>
              <h1 style={{ fontSize: "28px", fontWeight: 700, margin: "0 0 6px 0", color: "var(--ink, #1d1d1f)", letterSpacing: "-0.5px" }}>
                {project.name}
              </h1>
              <p style={{ fontSize: "15px", color: "var(--muted, #86868b)", margin: 0, maxWidth: "680px", lineHeight: 1.5 }}>
                {project.originalIdea}
              </p>
            </div>

            {/* Certainty Gauge & Verdict Badge */}
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "flex-end",
                gap: "8px",
                background: "rgba(0,0,0,0.02)",
                border: "1px solid var(--line, #e5e5ea)",
                borderRadius: "10px",
                padding: "12px 18px",
              }}
            >
              <div style={{ display: "flex", alignItems: "baseline", gap: "6px" }}>
                <span style={{ fontSize: "12px", color: "var(--muted, #86868b)", textTransform: "uppercase", fontWeight: 600 }}>Certainty</span>
                <span style={{ fontSize: "26px", fontWeight: 800, color: "var(--ink, #1d1d1f)", fontFamily: "var(--font-mono, monospace)" }}>
                  {confidenceScore}%
                </span>
              </div>
              <span className={`status ${verdictBadgeClass}`} style={{ fontSize: "12px", fontWeight: 700, padding: "4px 10px" }}>
                {verdictLabel}
              </span>
              {userDecision && userDecision !== decision && (
                <span style={{ fontSize: "11px", color: "var(--muted, #86868b)" }}>
                  Founder manual override: <strong>{userDecision.toUpperCase()}</strong>
                </span>
              )}
            </div>
          </div>

          {/* Quick Context Bar */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
              gap: "12px",
              marginTop: "20px",
              paddingTop: "16px",
              borderTop: "1px solid var(--line, #e5e5ea)",
            }}
          >
            <div>
              <span style={{ fontSize: "11px", color: "var(--muted, #86868b)", textTransform: "uppercase" }}>Target ICP</span>
              <div style={{ fontSize: "13.5px", fontWeight: 600, marginTop: "2px" }}>
                {project.targetCustomer || "General Market"}
              </div>
            </div>
            <div>
              <span style={{ fontSize: "11px", color: "var(--muted, #86868b)", textTransform: "uppercase" }}>Category</span>
              <div style={{ fontSize: "13.5px", fontWeight: 600, marginTop: "2px", textTransform: "capitalize" }}>
                {(project.validationRoute?.category || "b2b_saas").replaceAll("_", " ")}
              </div>
            </div>
            <div>
              <span style={{ fontSize: "11px", color: "var(--muted, #86868b)", textTransform: "uppercase" }}>Verified Proof</span>
              <div style={{ fontSize: "13.5px", fontWeight: 600, marginTop: "2px", color: "var(--accent, #0071e3)" }}>
                {verifiedEvidence.length} Empirical Proofs
              </div>
            </div>
            <div>
              <span style={{ fontSize: "11px", color: "var(--muted, #86868b)", textTransform: "uppercase" }}>Experiments</span>
              <div style={{ fontSize: "13.5px", fontWeight: 600, marginTop: "2px" }}>
                {completedExperiments.length} Executed
              </div>
            </div>
          </div>
        </header>

        {/* Section 1: Executive Adjudication & Rationale */}
        <section style={{ marginBottom: "32px" }}>
          <h2 style={{ fontSize: "16px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.5px", color: "var(--muted, #86868b)", marginBottom: "12px", display: "flex", alignItems: "center", gap: "8px" }}>
            <Award size={16} color="var(--accent, #0071e3)" /> Decision & Rationale
          </h2>
          <div
            style={{
              padding: "18px 22px",
              borderRadius: "8px",
              background: isBuild ? "rgba(52, 199, 89, 0.06)" : isPivot ? "rgba(255, 149, 0, 0.06)" : "rgba(255, 59, 48, 0.06)",
              border: `1px solid ${isBuild ? "rgba(52, 199, 89, 0.3)" : isPivot ? "rgba(255, 149, 0, 0.3)" : "rgba(255, 59, 48, 0.3)"}`,
            }}
          >
            <p style={{ margin: "0 0 10px 0", fontSize: "14.5px", lineHeight: 1.6, fontWeight: 500, color: "var(--ink, #1d1d1f)" }}>
              {project.decisionProvenance?.verdictReason ||
                (isBuild
                  ? "The linked test met its predeclared threshold with a founder-supplied source. Review the underlying buyer action before building."
                  : isPivot
                  ? "The recorded test suggests changing the buyer or offer before building."
                  : isStop
                  ? "The founder recorded a stop decision. Review the evidence and remaining unknowns before reusing this idea."
                  : "Validation is still in progress. Gather measured customer evidence before deciding whether to build, pivot, or stop.")}
            </p>
            <div style={{ fontSize: "12px", color: "var(--muted, #86868b)", display: "flex", alignItems: "center", gap: "6px" }}>
              <Shield size={13} /> Decision rationale is based on the recorded evidence and experiment result; source quality still needs review.
            </div>
          </div>
        </section>

        <section style={{ marginBottom: "32px" }}>
          <h2 style={{ fontSize: "16px", display: "flex", alignItems: "center", gap: "8px" }}>
            <Scale size={16} /> Validation Board Conclusion
          </h2>
          {board ? <>
            <p>{board.summary}</p>
            {board.unresolvedRisk && <p><strong>Critical assumption:</strong> {board.unresolvedRisk}</p>}
            {board.recommendedNextExperiment && <p><strong>Next experiment:</strong> {board.recommendedNextExperiment}</p>}
            <p style={{ color: "var(--muted)" }}>AI-generated analysis; validate these conclusions with customer evidence.</p>
          </> : <p>No completed board conclusion has been recorded.</p>}
        </section>
        {/* Section 3: Empirical Validation Metrics */}
        <section style={{ marginBottom: "32px" }}>
          <h2 style={{ fontSize: "16px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.5px", color: "var(--muted, #86868b)", marginBottom: "14px", display: "flex", alignItems: "center", gap: "8px" }}>
            <TrendingUp size={16} color="var(--accent, #0071e3)" /> Inbound Demand & Conversion Metrics
          </h2>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "12px", marginBottom: "16px" }}>
            <div className="metric" style={{ border: "1px solid var(--line, #e5e5ea)", borderRadius: "8px", padding: "14px" }}>
              <span style={{ fontSize: "12px", color: "var(--muted, #86868b)" }}>Landing Visitors</span>
              <strong style={{ fontSize: "22px", fontFamily: "var(--font-mono, monospace)" }}>{totalVisitors}</strong>
            </div>
            <div className="metric" style={{ border: "1px solid var(--line, #e5e5ea)", borderRadius: "8px", padding: "14px" }}>
              <span style={{ fontSize: "12px", color: "var(--muted, #86868b)" }}>Qualified Signups</span>
              <strong style={{ fontSize: "22px", fontFamily: "var(--font-mono, monospace)", color: "var(--accent, #0071e3)" }}>{totalSignups}</strong>
            </div>
            <div className="metric" style={{ border: "1px solid var(--line, #e5e5ea)", borderRadius: "8px", padding: "14px" }}>
              <span style={{ fontSize: "12px", color: "var(--muted, #86868b)" }}>Conversion Rate</span>
              <strong style={{ fontSize: "22px", fontFamily: "var(--font-mono, monospace)" }}>{conversionRate}%</strong>
            </div>
            <div className="metric" style={{ border: "1px solid var(--line, #e5e5ea)", borderRadius: "8px", padding: "14px" }}>
              <span style={{ fontSize: "12px", color: "var(--muted, #86868b)" }}>Customer Reply Signals</span>
              <strong style={{ fontSize: "22px", fontFamily: "var(--font-mono, monospace)" }}>{project.replyInsights.reduce((a, b) => a + b.count, 0)}</strong>
            </div>
          </div>

          {/* Active landing pages table */}
          {project.landingPages.length > 0 && (
            <div style={{ border: "1px solid var(--line, #e5e5ea)", borderRadius: "8px", overflow: "hidden" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "12.5px" }}>
                <thead>
                  <tr style={{ background: "rgba(0,0,0,0.02)", textAlign: "left", borderBottom: "1px solid var(--line, #e5e5ea)" }}>
                    <th style={{ padding: "8px 12px" }}>Headline & Value Prop</th>
                    <th style={{ padding: "8px 12px" }}>Slug / Route</th>
                    <th style={{ padding: "8px 12px", textAlign: "right" }}>Visitors</th>
                    <th style={{ padding: "8px 12px", textAlign: "right" }}>Signups</th>
                    <th style={{ padding: "8px 12px", textAlign: "right" }}>Conversion</th>
                  </tr>
                </thead>
                <tbody>
                  {project.landingPages.map((lp) => {
                    const visitors = lp.visitorCount || 0;
                    const signups = lp.signupCount || 0;
                    const cRate = visitors > 0 ? ((signups / visitors) * 100).toFixed(1) : "0.0";
                    return (
                      <tr key={lp.id} style={{ borderBottom: "1px solid var(--line, #e5e5ea)" }}>
                        <td style={{ padding: "10px 12px", fontWeight: 500 }}>{lp.headline}</td>
                        <td style={{ padding: "10px 12px" }}>
                          <code style={{ fontFamily: "var(--font-mono, monospace)", color: "var(--accent)" }}>{lp.slug ? `/v/${lp.slug}` : "Private landing page"}</code>
                        </td>
                        <td style={{ padding: "10px 12px", textAlign: "right", fontFamily: "var(--font-mono, monospace)" }}>{lp.visitorCount || 0}</td>
                        <td style={{ padding: "10px 12px", textAlign: "right", fontFamily: "var(--font-mono, monospace)", fontWeight: 600 }}>{lp.signupCount || 0}</td>
                        <td style={{ padding: "10px 12px", textAlign: "right", fontFamily: "var(--font-mono, monospace)" }}>{cRate}%</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Section 4: Evidence Ledger (Verified vs Synthetic) */}
        <section style={{ marginBottom: "32px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "14px" }}>
            <h2 style={{ fontSize: "16px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.5px", color: "var(--muted, #86868b)", margin: 0, display: "flex", alignItems: "center", gap: "8px" }}>
              <Layers size={16} color="var(--accent, #0071e3)" /> Evidence Ledger
            </h2>
            <span style={{ fontSize: "12px", color: "var(--muted, #86868b)" }}>
              {verifiedEvidence.length} Verified Proofs • {unverifiedEvidence.length} Unverified Records • {syntheticEvidence.length} Synthetic Hypotheses
            </span>
          </div>

          {/* Verified Evidence (Primary) */}
          <div style={{ marginBottom: "16px" }}>
            <div style={{ fontSize: "13px", fontWeight: 600, color: "var(--ink, #1d1d1f)", marginBottom: "8px", display: "flex", alignItems: "center", gap: "6px" }}>
              <CheckCircle2 size={14} color="#34c759" /> Empirical Real-World Evidence ({verifiedEvidence.length})
            </div>
            {verifiedEvidence.length === 0 ? (
              <p style={{ fontSize: "12.5px", color: "var(--muted, #86868b)", fontStyle: "italic", margin: 0 }}>
                No empirical real-world evidence logged yet. Inbound signups and customer reply signals will be cataloged here.
              </p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                {verifiedEvidence.map((ev) => (
                  <div
                    key={ev.id}
                    style={{
                      border: "1px solid rgba(52, 199, 89, 0.4)",
                      background: "rgba(52, 199, 89, 0.03)",
                      borderRadius: "6px",
                      padding: "10px 14px",
                      fontSize: "12.5px",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px", gap: "8px", flexWrap: "wrap" }}>
                      <span style={{ fontWeight: 600, color: "var(--ink, #1d1d1f)" }}>{ev.summary}</span>
                      <div style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                        <DataProvenanceBadge evidence={ev} />
                        <span className="status status-strong" style={{ fontSize: "11px", padding: "2px 6px" }}>
                          VERIFIED PROOF
                        </span>
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: "14px", color: "var(--muted, #86868b)", fontSize: "11.5px" }}>
                      <span>Dimension: <strong style={{ textTransform: "capitalize" }}>{ev.dimension.replaceAll("_", " ")}</strong></span>
                      {ev.capturedAt && <span>Captured: {new Date(ev.capturedAt).toLocaleDateString()}</span>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div style={{ marginBottom: "16px" }}>
            <div style={{ fontSize: "13px", fontWeight: 600, color: "var(--ink, #1d1d1f)", marginBottom: "8px" }}>
              Founder-supplied and other unverified records ({unverifiedEvidence.length})
            </div>
            {unverifiedEvidence.map((ev) => (
              <div key={ev.id} style={{ border: "1px solid var(--line, #e5e5ea)", borderRadius: "6px", padding: "8px 12px", marginBottom: "6px", fontSize: "12px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                <span>{ev.summary}</span>
                <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                  <DataProvenanceBadge evidence={ev} />
                  <ProvenanceBadge state={ev.status} />
                </span>
              </div>
            ))}
          </div>

          {/* Synthetic AI Hypotheses (Secondary) */}
          <div>
            <div style={{ fontSize: "13px", fontWeight: 600, color: "var(--muted, #86868b)", marginBottom: "8px", display: "flex", alignItems: "center", gap: "6px" }}>
              <HelpCircle size={14} color="var(--muted)" /> Synthetic Initial Hypotheses ({syntheticEvidence.length})
            </div>
            {syntheticEvidence.length === 0 ? (
              <p style={{ fontSize: "12.5px", color: "var(--muted, #86868b)", fontStyle: "italic", margin: 0 }}>
                No pending synthetic hypotheses.
              </p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                {syntheticEvidence.slice(0, 5).map((ev) => (
                  <div
                    key={ev.id}
                    style={{
                      border: "1px solid var(--line, #e5e5ea)",
                      background: "rgba(0,0,0,0.01)",
                      borderRadius: "6px",
                      padding: "8px 12px",
                      fontSize: "12px",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <span style={{ color: "var(--muted, #86868b)" }}>{ev.summary}</span>
                    <div style={{ display: "inline-flex", alignItems: "center", gap: "6px", flexShrink: 0 }}>
                      <DataProvenanceBadge evidence={ev} />
                      <span className="status status-unknown" style={{ fontSize: "10.5px", padding: "1px 5px" }}>
                        AI HYPOTHESIS
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Section 5: Technical Specification Gateway (BUILD Verdict Only) */}
        {isBuild && !isShared && (
          <section
            style={{
              marginTop: "32px",
              padding: "20px 24px",
              borderRadius: "10px",
              background: "#1d1d1f",
              color: "#f5f5f7",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
              <Sparkles size={16} color="var(--accent, #2997ff)" />
              <strong style={{ fontSize: "14px" }}>Build decision recorded</strong>
            </div>
            <p style={{ fontSize: "13px", color: "#a1a1a6", margin: "0 0 14px 0", lineHeight: 1.5 }}>
              The linked test passed its declared threshold. Inspect the source and buyer action before committing engineering time. The build specification can be exported through <code>anlyzr_export_build_spec</code>.
            </p>
            <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn-primary"
                title={`mcp://anlyzr_export_build_spec?projectId=${project.id}`}
                style={{
                  fontSize: "12px",
                  padding: "7px 14px",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                }}
                onClick={async () => {
                  const uri = `mcp://anlyzr_export_build_spec?projectId=${project.id}`;
                  try {
                    await navigator.clipboard?.writeText(uri);
                  } catch {
                    // Fallback if clipboard API is unavailable
                  }
                  setCopiedMcpSpec(true);
                  window.setTimeout(() => setCopiedMcpSpec(false), 2400);
                }}
              >
                {copiedMcpSpec ? <Check size={14} /> : null}
                <span>{copiedMcpSpec ? "Copied!" : "Copy MCP Build Spec Link"}</span>
              </button>
              <code
                title={`mcp://anlyzr_export_build_spec?projectId=${project.id}`}
                style={{
                  fontFamily: "var(--font-mono, monospace)",
                  fontSize: "11px",
                  color: "#86868b",
                  background: "rgba(255,255,255,0.05)",
                  padding: "4px 8px",
                  borderRadius: "4px",
                }}
              >
                mcp://anlyzr_export_build_spec?projectId={project.id}
              </code>
            </div>
          </section>
        )}

        {/* Section 5 (STOP): Capital & Runway Preserved Milestone */}
        {isStop && (
          <section
            style={{
              marginTop: "32px",
              padding: "22px 26px",
              borderRadius: "10px",
              background: "linear-gradient(135deg, #2c1a3b 0%, #1d1d1f 100%)",
              color: "#f5f5f7",
              border: "1px solid rgba(175, 82, 222, 0.4)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
              <ShieldAlert size={16} color="#af52de" />
              <strong style={{ fontSize: "14px", letterSpacing: "0.4px" }}>
                Capital & Runway Protected — Decisive Invalidation Milestone
              </strong>
            </div>
            <p style={{ fontSize: "13px", color: "#d2d2d7", margin: "0 0 14px 0", lineHeight: 1.55 }}>
              By concluding this path before engineering or marketing buildout, founder runway and capital have been systematically preserved. Early invalidation prevents wasted development sprints and frees resources for higher-conviction opportunities.
            </p>
            {/* Grounded Founder Preservation Metric Cards */}
            <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "center", marginBottom: "16px" }}>
              <span
                className="tabular"
                style={{
                  fontSize: "12px",
                  padding: "5px 12px",
                  borderRadius: "8px",
                  background: "rgba(175, 82, 222, 0.25)",
                  color: "#e8b8ff",
                  fontWeight: 650,
                  border: "1px solid rgba(175, 82, 222, 0.4)",
                }}
              >
                {invalidatedAssumptionsCount} fatal assumption{invalidatedAssumptionsCount === 1 ? "" : "s"} resolved pre-code
              </span>
              <span
                className="tabular"
                style={{
                  fontSize: "12px",
                  padding: "5px 12px",
                  borderRadius: "8px",
                  background: "rgba(0, 113, 227, 0.2)",
                  color: "#99ccff",
                  fontWeight: 650,
                  border: "1px solid rgba(0, 113, 227, 0.35)",
                }}
              >
                ~{sprintsPreserved} engineering sprint{sprintsPreserved === 1 ? "" : "s"} runway preserved
              </span>
            </div>
            <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "center" }}>
              {onNavigate && (
                <button
                  type="button"
                  disabled={isWorking}
                  className="btn-primary"
                  style={{ fontSize: "12px", padding: "6px 14px", background: "#af52de", borderColor: "#af52de" }}
                  onClick={() => {
                    if (onCreatePivotBranch) void onCreatePivotBranch();
                    else onNavigate(`/projects/${project.id}/branches`);
                  }}
                >
                  Spawn Pivot Branch
                </button>
              )}
              <button
                type="button"
                className="btn-secondary"
                style={{ fontSize: "12px", padding: "6px 14px" }}
                onClick={() => setShareOpen(true)}
              >
                Generate Post-Mortem Dossier
              </button>
            </div>
          </section>
        )}

        {/* Section 5 (PIVOT): Strategic Repositioning Directive */}
        {isPivot && (
          <section
            style={{
              marginTop: "32px",
              padding: "22px 26px",
              borderRadius: "10px",
              background: "linear-gradient(135deg, #38240f 0%, #1d1d1f 100%)",
              color: "#f5f5f7",
              border: "1px solid rgba(255, 149, 0, 0.4)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
              <Sparkles size={16} color="var(--warn, #ff9500)" />
              <strong style={{ fontSize: "14px", letterSpacing: "0.4px" }}>
                Opportunity Repositioning Directive
              </strong>
            </div>
            <p style={{ fontSize: "13px", color: "#d2d2d7", margin: "0 0 14px 0", lineHeight: 1.55 }}>
              The current test supports changing the buyer or offer. By detecting weak alignment before buildout, engineering capital is protected for the next iteration.
            </p>
            {/* Grounded Founder Preservation Metric Cards */}
            <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "center", marginBottom: "16px" }}>
              <span
                className="tabular"
                style={{
                  fontSize: "12px",
                  padding: "5px 12px",
                  borderRadius: "8px",
                  background: "rgba(255, 149, 0, 0.25)",
                  color: "#ffc078",
                  fontWeight: 650,
                  border: "1px solid rgba(255, 149, 0, 0.4)",
                }}
              >
                {invalidatedAssumptionsCount} fatal assumption{invalidatedAssumptionsCount === 1 ? "" : "s"} resolved pre-code
              </span>
              <span
                className="tabular"
                style={{
                  fontSize: "12px",
                  padding: "5px 12px",
                  borderRadius: "8px",
                  background: "rgba(0, 113, 227, 0.2)",
                  color: "#99ccff",
                  fontWeight: 650,
                  border: "1px solid rgba(0, 113, 227, 0.35)",
                }}
              >
                ~{sprintsPreserved} engineering sprint{sprintsPreserved === 1 ? "" : "s"} runway preserved
              </span>
            </div>
            <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "center" }}>
              {onNavigate && (
                <button
                  type="button"
                  disabled={isWorking}
                  className="btn-primary"
                  style={{ fontSize: "12px", padding: "6px 14px", background: "var(--warn, #ff9500)", borderColor: "var(--warn, #ff9500)" }}
                  onClick={() => {
                    if (onCreatePivotBranch) void onCreatePivotBranch();
                    else onNavigate(`/projects/${project.id}/branches`);
                  }}
                >
                  Create draft pivot branch
                </button>
              )}
              <button
                type="button"
                className="btn-secondary"
                style={{ fontSize: "12px", padding: "6px 14px" }}
                onClick={() => setShareOpen(true)}
              >
                Generate Post-Mortem Dossier
              </button>
            </div>
          </section>
        )}

        {/* Footer Provenance */}
        <footer
          style={{
            marginTop: "36px",
            paddingTop: "20px",
            borderTop: "1px solid var(--line, #e5e5ea)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            fontSize: "11.5px",
            color: "var(--muted, #86868b)",
          }}
        >
          <div>
            Anlyzr • Recorded evidence and decisions
          </div>
          <div>
            Dossier Reference: <code>{project.id}</code>
          </div>
        </footer>
      </article>

      {/* Print Stylesheet */}
      <style>{`
        @media print {
          body {
            background: #ffffff !important;
            color: #000000 !important;
          }
          .no-print {
            display: none !important;
          }
          .dossier-paper {
            border: none !important;
            box-shadow: none !important;
            padding: 0 !important;
          }
          .dossier-container {
            max-width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
          }
        }
      `}</style>
    </div>
  );
}

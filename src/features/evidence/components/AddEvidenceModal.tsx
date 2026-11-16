import { useState, useEffect } from "react";
import { Check } from "lucide-react";
import { Drawer } from "../../../components/ui/Drawer";
import { Button } from "../../../components/ui/Button";
import type { BusinessProject } from "../../../domain/project";
import type { EvidenceDimension, EvidenceKind } from "../../../domain/evidence";
import { EVIDENCE_KIND_LABELS } from "../../../domain/evidence";
import type { AddEvidencePayload } from "../../../services/contracts";

export interface AddEvidenceModalProps {
  isOpen: boolean;
  onClose: () => void;
  project: BusinessProject;
  onAddEvidence: (projectId: string, payload: AddEvidencePayload) => Promise<BusinessProject>;
  onNotice?: (message: string) => void;
}

function deriveClaimFromSummary(summaryText: string): string {
  const cleaned = summaryText.trim();
  if (!cleaned) return "";
  const firstSentence = cleaned.split(/(?<=[.!?])\s+|\n+/)[0]?.trim() || cleaned;
  return firstSentence.length > 140 ? `${firstSentence.slice(0, 137)}...` : firstSentence;
}

function extractUrlFromText(text: string): string | null {
  const match = text.match(/https?:\/\/[^\s)]+/i);
  return match ? match[0] : null;
}

function deriveSourceTitle(urlStr: string): string {
  if (urlStr.trim()) {
    try {
      const host = new URL(urlStr.trim()).hostname.replace(/^www\./, "");
      if (host) return `Web Source (${host})`;
    } catch {
      // ignore invalid URL
    }
  }
  return "Field Observation";
}

export function AddEvidenceModal({
  isOpen,
  onClose,
  project,
  onAddEvidence,
  onNotice,
}: AddEvidenceModalProps) {
  // Step navigation (1: Core Observation, 2: Provenance & Citation, 3: Confidence Weighting)
  const [activeStep, setActiveStep] = useState<1 | 2 | 3>(1);

  // Fieldset 1: Core Observation
  const [claimText, setClaimText] = useState("");
  const [isClaimCustomized, setIsClaimCustomized] = useState(false);
  const [dimension, setDimension] = useState<EvidenceDimension>("customer_problem");
  const [summary, setSummary] = useState("");

  // Fieldset 2: Provenance & Citation
  const [sourceTitle, setSourceTitle] = useState("");
  const [isSourceTitleCustomized, setIsSourceTitleCustomized] = useState(false);
  const [sourceType, setSourceType] = useState<AddEvidencePayload["sourceType"]>("interview");
  const [sourcePublisher, setSourcePublisher] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");

  // Fieldset 3: Confidence Weighting
  const [evidenceKind, setEvidenceKind] = useState<EvidenceKind>("customer_statement");
  const [strength, setStrength] = useState<"weak" | "medium" | "strong">("strong");
  const [selectedHypothesisId, setSelectedHypothesisId] = useState(project.currentHypothesis.id);
  const [relationship, setRelationship] = useState<"supports" | "contradicts">("supports");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Reset fields on modal open
  useEffect(() => {
    if (isOpen) {
      setClaimText("");
      setIsClaimCustomized(false);
      setDimension("customer_problem");
      setSummary("");
      setSourceTitle("");
      setIsSourceTitleCustomized(false);
      setSourceType("interview");
      setSourcePublisher("");
      setSourceUrl("");
      setEvidenceKind("customer_statement");
      setStrength("strong");
      setSelectedHypothesisId(project.currentHypothesis.id);
      setRelationship("supports");
      setActiveStep(1);
      setError(null);
    }
  }, [isOpen, project.currentHypothesis.id]);

  const handleSummaryChange = (val: string) => {
    setSummary(val);
    if (!isClaimCustomized) {
      const derived = deriveClaimFromSummary(val);
      if (derived) setClaimText(derived);
    }
    if (!isSourceTitleCustomized) {
      const detectedUrl = sourceUrl.trim() || extractUrlFromText(val) || "";
      const derivedSrc = deriveSourceTitle(detectedUrl);
      if (derivedSrc) setSourceTitle(derivedSrc);
    }
  };

  const handleUrlChange = (val: string) => {
    setSourceUrl(val);
    if (!isSourceTitleCustomized && val.trim()) {
      setSourceTitle(deriveSourceTitle(val.trim()));
    }
  };

  const isStep1Complete = summary.trim().length > 0;
  const isStep2Complete =
    sourceTitle.trim().length > 0 &&
    (evidenceKind !== "external_research" || sourceUrl.trim().length > 0);
  const isStep3Complete = Boolean(evidenceKind && strength);

  const submitRecord = async () => {
    if (isSubmitting || !summary.trim()) {
      return;
    }
    const detectedUrl = sourceUrl.trim() || extractUrlFromText(summary) || "";
    const resolvedClaimText = claimText.trim() || deriveClaimFromSummary(summary);
    const resolvedSourceTitle = sourceTitle.trim() || deriveSourceTitle(detectedUrl);

    if (evidenceKind === "external_research" && !detectedUrl) {
      setActiveStep(2);
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      await onAddEvidence(project.id, {
        claimText: resolvedClaimText,
        summary: summary.trim(),
        sourceTitle: resolvedSourceTitle,
        sourceType,
        sourcePublisher: sourcePublisher.trim() || undefined,
        sourceUrl: detectedUrl || undefined,
        dimension,
        evidenceKind,
        relationship,
        status: relationship === "contradicts" ? "contradictory" : "user_supplied",
        strength,
        hypothesisId: selectedHypothesisId || undefined,
      });

      onNotice?.("Evidence item logged and verdict recalculated.");

      // Reset
      setClaimText("");
      setSummary("");
      setSourceTitle("");
      setSourcePublisher("");
      setSourceUrl("");
      onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save evidence. Try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitRecord();
  };

  return (
    <Drawer
      isOpen={isOpen}
      title="Log new evidence"
      subtitle="Record customer quotes, discovery notes, survey metrics, or report findings."
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} noValidate className="form-grid" style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
        {/* Progressive Step Progress Indicator */}
        <div
          role="navigation"
          aria-label="Add Evidence Progress Steps"
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr 1fr",
            gap: "8px",
            background: "rgba(0, 0, 0, 0.03)",
            padding: "4px",
            borderRadius: "12px",
            border: "1px solid var(--line, rgba(0, 0, 0, 0.08))",
          }}
        >
          <button
            type="button"
            onClick={() => setActiveStep(1)}
            style={{
              padding: "6px 8px",
              borderRadius: "8px",
              border: "none",
              cursor: "pointer",
              fontSize: "11px",
              fontWeight: 650,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "5px",
              background: activeStep === 1 ? "#ffffff" : "transparent",
              color: activeStep === 1 ? "var(--ink)" : "var(--muted)",
              boxShadow: activeStep === 1 ? "0 2px 8px rgba(0,0,0,0.08)" : "none",
              transition: "all 150ms ease",
            }}
          >
            <span
              className="tabular"
              style={{
                width: "16px",
                height: "16px",
                borderRadius: "980px",
                background: isStep1Complete ? "var(--good-soft, rgba(52, 199, 89, 0.15))" : "var(--accent-soft, rgba(0, 113, 227, 0.12))",
                color: isStep1Complete ? "var(--good, #34c759)" : "var(--accent, #0071e3)",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "10px",
                fontWeight: 700,
              }}
            >
              {isStep1Complete ? <Check size={10} /> : "1"}
            </span>
            <span>Observation</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveStep(2)}
            style={{
              padding: "6px 8px",
              borderRadius: "8px",
              border: "none",
              cursor: "pointer",
              fontSize: "11px",
              fontWeight: 650,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "5px",
              background: activeStep === 2 ? "#ffffff" : "transparent",
              color: activeStep === 2 ? "var(--ink)" : "var(--muted)",
              boxShadow: activeStep === 2 ? "0 2px 8px rgba(0,0,0,0.08)" : "none",
              transition: "all 150ms ease",
            }}
          >
            <span
              className="tabular"
              style={{
                width: "16px",
                height: "16px",
                borderRadius: "980px",
                background: isStep2Complete ? "var(--good-soft, rgba(52, 199, 89, 0.15))" : "var(--accent-soft, rgba(0, 113, 227, 0.12))",
                color: isStep2Complete ? "var(--good, #34c759)" : "var(--accent, #0071e3)",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "10px",
                fontWeight: 700,
              }}
            >
              {isStep2Complete ? <Check size={10} /> : "2"}
            </span>
            <span>Provenance</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveStep(3)}
            style={{
              padding: "6px 8px",
              borderRadius: "8px",
              border: "none",
              cursor: "pointer",
              fontSize: "11px",
              fontWeight: 650,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "5px",
              background: activeStep === 3 ? "#ffffff" : "transparent",
              color: activeStep === 3 ? "var(--ink)" : "var(--muted)",
              boxShadow: activeStep === 3 ? "0 2px 8px rgba(0,0,0,0.08)" : "none",
              transition: "all 150ms ease",
            }}
          >
            <span
              className="tabular"
              style={{
                width: "16px",
                height: "16px",
                borderRadius: "980px",
                background: isStep3Complete ? "var(--good-soft, rgba(52, 199, 89, 0.15))" : "var(--accent-soft, rgba(0, 113, 227, 0.12))",
                color: isStep3Complete ? "var(--good, #34c759)" : "var(--accent, #0071e3)",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "10px",
                fontWeight: 700,
              }}
            >
              {isStep3Complete ? <Check size={10} /> : "3"}
            </span>
            <span>Confidence</span>
          </button>
        </div>

        {/* Step 1: Core Observation & Type */}
        <fieldset
          style={{
            border: activeStep === 1 ? "1px solid var(--accent, #0071e3)" : "1px solid var(--line, rgba(0, 0, 0, 0.08))",
            borderRadius: "12px",
            padding: "16px",
            margin: 0,
            display: "grid",
            gap: "12px",
            background: "rgba(255, 255, 255, 0.72)",
            backdropFilter: "blur(20px)",
            boxShadow: activeStep === 1 ? "0 4px 16px rgba(0, 113, 227, 0.08)" : "0 2px 8px rgba(0, 0, 0, 0.02)",
            transition: "border 150ms ease, box-shadow 150ms ease",
          }}
        >
          <legend
            style={{
              fontSize: "12px",
              fontWeight: 650,
              color: "var(--ink, #1d1d1f)",
              padding: "0 6px",
              display: "flex",
              alignItems: "center",
              gap: "6px",
            }}
          >
            <span
              className="tabular"
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                width: "18px",
                height: "18px",
                borderRadius: "980px",
                background: isStep1Complete ? "var(--good-soft, rgba(52, 199, 89, 0.15))" : "var(--accent-soft, rgba(0, 113, 227, 0.1))",
                color: isStep1Complete ? "var(--good, #34c759)" : "var(--accent, #0071e3)",
                fontSize: "11px",
                fontWeight: 700,
              }}
            >
              1
            </span>
            Core Observation & Type
          </legend>

          <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", fontWeight: 600 }}>
            <span style={{ color: "var(--ink)" }}>Evidence Observation / Quote or URL</span>
            <textarea
              required
              rows={3}
              value={summary}
              onChange={(e) => handleSummaryChange(e.target.value)}
              onFocus={() => setActiveStep(1)}
              placeholder="Direct quote, observed workflow difficulty, or metric..."
              style={{
                padding: "8px 10px",
                borderRadius: "8px",
                border: "1px solid var(--line)",
                background: "#ffffff",
                fontSize: "13px",
                color: "var(--ink)",
                resize: "vertical",
              }}
            />
          </label>

          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", padding: "6px 0" }}>
            <Button
              type="button"
              variant="primary"
              disabled={isSubmitting || !summary.trim()}
              onClick={() => void submitRecord()}
              style={{ borderRadius: "980px", padding: "6px 14px", fontSize: "12px" }}
            >
              {isSubmitting ? "Saving..." : "Save Evidence (Smart Auto-Fill)"}
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setActiveStep(2)}
              style={{ fontSize: "12px", padding: "6px 12px" }}
            >
              Customize source &amp; calibration &rarr;
            </Button>
          </div>

          <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", fontWeight: 600 }}>
            <span style={{ color: "var(--ink)", display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>Associated Claim / Conclusion <small style={{ fontWeight: 500, color: "var(--accent, #0071e3)" }}>(Default / auto-derived — editable)</small></span>
            <input
              required
              value={claimText}
              onChange={(e) => { setIsClaimCustomized(true); setClaimText(e.target.value); }}
              onFocus={() => setActiveStep(1)}
              placeholder="e.g. 8 out of 10 controllers experience 4+ days of invoice review delays"
              style={{
                minHeight: "38px",
                padding: "0 10px",
                borderRadius: "8px",
                border: "1px solid var(--line)",
                background: "#ffffff",
                fontSize: "13px",
                color: "var(--ink)",
              }}
            />
          </label>

          <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", fontWeight: 600 }}>
            <span style={{ color: "var(--ink)" }}>Dimension</span>
            <select
              value={dimension}
              onChange={(e) => setDimension(e.target.value as EvidenceDimension)}
              onFocus={() => setActiveStep(1)}
              style={{
                minHeight: "38px",
                padding: "0 8px",
                borderRadius: "8px",
                border: "1px solid var(--line)",
                background: "#ffffff",
                fontSize: "13px",
                color: "var(--ink)",
              }}
            >
              <option value="customer_problem">Customer Problem Urgency</option>
              <option value="demand">Market Demand</option>
              <option value="willingness_to_pay">Willingness to Pay</option>
              <option value="market">Market Size & Growth</option>
              <option value="differentiation">Differentiation</option>
              <option value="acquisition">Customer Acquisition</option>
              <option value="economics">Unit Economics</option>
            </select>
          </label>
        </fieldset>

        {/* Step 2: Provenance & Citation Source */}
        <fieldset
          style={{
            border: activeStep === 2 ? "1px solid var(--accent, #0071e3)" : "1px solid var(--line, rgba(0, 0, 0, 0.08))",
            borderRadius: "12px",
            padding: "16px",
            margin: 0,
            display: "grid",
            gap: "12px",
            background: "rgba(255, 255, 255, 0.72)",
            backdropFilter: "blur(20px)",
            boxShadow: activeStep === 2 ? "0 4px 16px rgba(0, 113, 227, 0.08)" : "0 2px 8px rgba(0, 0, 0, 0.02)",
            transition: "border 150ms ease, box-shadow 150ms ease",
          }}
        >
          <legend
            style={{
              fontSize: "12px",
              fontWeight: 650,
              color: "var(--ink, #1d1d1f)",
              padding: "0 6px",
              display: "flex",
              alignItems: "center",
              gap: "6px",
            }}
          >
            <span
              className="tabular"
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                width: "18px",
                height: "18px",
                borderRadius: "980px",
                background: isStep2Complete ? "var(--good-soft, rgba(52, 199, 89, 0.15))" : "var(--accent-soft, rgba(0, 113, 227, 0.1))",
                color: isStep2Complete ? "var(--good, #34c759)" : "var(--accent, #0071e3)",
                fontSize: "11px",
                fontWeight: 700,
              }}
            >
              2
            </span>
            Provenance & Citation Source
          </legend>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
            <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", fontWeight: 600 }}>
              <span style={{ color: "var(--ink)", display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>Source Name / Title <small style={{ fontWeight: 500, color: "var(--accent, #0071e3)" }}>(Default / auto-derived — editable)</small></span>
              <input
                required
                value={sourceTitle}
                onChange={(e) => { setIsSourceTitleCustomized(true); setSourceTitle(e.target.value); }}
                onFocus={() => setActiveStep(2)}
                placeholder="e.g. Interview #3 — Construction CFO"
                style={{
                  minHeight: "38px",
                  padding: "0 10px",
                  borderRadius: "8px",
                  border: "1px solid var(--line)",
                  background: "#ffffff",
                  fontSize: "13px",
                  color: "var(--ink)",
                }}
              />
            </label>

            <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", fontWeight: 600 }}>
              <span style={{ color: "var(--ink)" }}>Source Type</span>
              <select
                value={sourceType}
                onChange={(e) => setSourceType(e.target.value as AddEvidencePayload["sourceType"])}
                onFocus={() => setActiveStep(2)}
                style={{
                  minHeight: "38px",
                  padding: "0 8px",
                  borderRadius: "8px",
                  border: "1px solid var(--line)",
                  background: "#ffffff",
                  fontSize: "13px",
                  color: "var(--ink)",
                }}
              >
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
            <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", fontWeight: 600 }}>
              <span style={{ color: "var(--ink)" }}>Publisher / Contact (optional)</span>
              <input
                value={sourcePublisher}
                onChange={(e) => setSourcePublisher(e.target.value)}
                onFocus={() => setActiveStep(2)}
                placeholder="e.g. Acme Builders, Gartner"
                style={{
                  minHeight: "38px",
                  padding: "0 10px",
                  borderRadius: "8px",
                  border: "1px solid var(--line)",
                  background: "#ffffff",
                  fontSize: "13px",
                  color: "var(--ink)",
                }}
              />
            </label>

            <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", fontWeight: 600 }}>
              <span style={{ color: "var(--ink)" }}>
                URL Reference {evidenceKind === "external_research" ? "(required)" : "(optional)"}
              </span>
              <input
                type="url"
                required={evidenceKind === "external_research"}
                value={sourceUrl}
                onChange={(e) => handleUrlChange(e.target.value)}
                onFocus={() => setActiveStep(2)}
                placeholder="https://..."
                style={{
                  minHeight: "38px",
                  padding: "0 10px",
                  borderRadius: "8px",
                  border: "1px solid var(--line)",
                  background: "#ffffff",
                  fontSize: "13px",
                  color: "var(--ink)",
                }}
              />
            </label>
          </div>
        </fieldset>

        {/* Step 3: Polarities & Confidence Weight */}
        <fieldset
          style={{
            border: activeStep === 3 ? "1px solid var(--accent, #0071e3)" : "1px solid var(--line, rgba(0, 0, 0, 0.08))",
            borderRadius: "12px",
            padding: "16px",
            margin: 0,
            display: "grid",
            gap: "12px",
            background: "rgba(255, 255, 255, 0.72)",
            backdropFilter: "blur(20px)",
            boxShadow: activeStep === 3 ? "0 4px 16px rgba(0, 113, 227, 0.08)" : "0 2px 8px rgba(0, 0, 0, 0.02)",
            transition: "border 150ms ease, box-shadow 150ms ease",
          }}
        >
          <legend
            style={{
              fontSize: "12px",
              fontWeight: 650,
              color: "var(--ink, #1d1d1f)",
              padding: "0 6px",
              display: "flex",
              alignItems: "center",
              gap: "6px",
            }}
          >
            <span
              className="tabular"
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                width: "18px",
                height: "18px",
                borderRadius: "980px",
                background: isStep3Complete ? "var(--good-soft, rgba(52, 199, 89, 0.15))" : "var(--accent-soft, rgba(0, 113, 227, 0.1))",
                color: isStep3Complete ? "var(--good, #34c759)" : "var(--accent, #0071e3)",
                fontSize: "11px",
                fontWeight: 700,
              }}
            >
              3
            </span>
            Polarities & Confidence Weight
          </legend>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
            <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", fontWeight: 600 }}>
              <span style={{ color: "var(--ink)", display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>Evidence kind <small style={{ fontWeight: 500, color: "var(--accent, #0071e3)" }}>(Default / auto-derived — editable)</small></span>
              <select
                value={evidenceKind}
                onChange={(e) => setEvidenceKind(e.target.value as EvidenceKind)}
                onFocus={() => setActiveStep(3)}
                style={{
                  minHeight: "38px",
                  padding: "0 8px",
                  borderRadius: "8px",
                  border: "1px solid var(--line)",
                  background: "#ffffff",
                  fontSize: "13px",
                  color: "var(--ink)",
                }}
              >
                {Object.entries(EVIDENCE_KIND_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>

            <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", fontWeight: 600 }}>
              <span style={{ color: "var(--ink)", display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>Evidence Strength <small style={{ fontWeight: 500, color: "var(--accent, #0071e3)" }}>(Default / auto-derived — editable)</small></span>
              <select
                value={strength}
                onChange={(e) => setStrength(e.target.value as "weak" | "medium" | "strong")}
                onFocus={() => setActiveStep(3)}
                style={{
                  minHeight: "38px",
                  padding: "0 8px",
                  borderRadius: "8px",
                  border: "1px solid var(--line)",
                  background: "#ffffff",
                  fontSize: "13px",
                  color: "var(--ink)",
                }}
              >
                <option value="strong">Strong (Decisive signal)</option>
                <option value="medium">Medium (Moderate signal)</option>
                <option value="weak">Weak (Anecdotal)</option>
              </select>
            </label>
          </div>

          {project.hypotheses && project.hypotheses.length > 0 && (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
              <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", fontWeight: 600 }}>
                <span style={{ color: "var(--ink)" }}>Link to Hypothesis</span>
                <select
                  value={selectedHypothesisId}
                  onChange={(e) => setSelectedHypothesisId(e.target.value)}
                  onFocus={() => setActiveStep(3)}
                  style={{
                    minHeight: "38px",
                    padding: "0 8px",
                    borderRadius: "8px",
                    border: "1px solid var(--line)",
                    background: "#ffffff",
                    fontSize: "13px",
                    color: "var(--ink)",
                  }}
                >
                  <option value="">None</option>
                  {project.hypotheses.map((h) => (
                    <option key={h.id} value={h.id}>
                      [{h.category.replaceAll("_", " ").toUpperCase()}] {h.statement}
                    </option>
                  ))}
                </select>
              </label>

              <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", fontWeight: 600 }}>
                <span style={{ color: "var(--ink)" }}>Relationship</span>
                <select
                  value={relationship}
                  onChange={(e) => setRelationship(e.target.value as "supports" | "contradicts")}
                  onFocus={() => setActiveStep(3)}
                  style={{
                    minHeight: "38px",
                    padding: "0 8px",
                    borderRadius: "8px",
                    border: "1px solid var(--line)",
                    background: "#ffffff",
                    fontSize: "13px",
                    color: "var(--ink)",
                  }}
                >
                  <option value="supports">Supports Hypothesis</option>
                  <option value="contradicts">Contradicts Hypothesis</option>
                </select>
              </label>
            </div>
          )}
        </fieldset>

        {/* Actions Bar */}
        {error && <p role="alert">{error}</p>}
        <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", marginTop: "4px" }}>
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={isSubmitting}
            style={{ borderRadius: "980px", padding: "8px 18px" }}
          >
            {isSubmitting ? "Saving..." : "Save Evidence Record"}
          </Button>
        </div>
      </form>
    </Drawer>
  );
}

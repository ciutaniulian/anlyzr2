import { useState } from "react";
import { Check, Sparkles, Wand2, Eye } from "lucide-react";
import { Modal } from "../../../components/ui/Modal";
import { Button } from "../../../components/ui/Button";
import type { ValidationLandingPage } from "../../../domain/experiment";
import {
  ARCHETYPES,
  type CampaignVariant,
  type ContextTone,
  type ContextDesignMood,
  type SynthesisResult,
  synthesizeLandingPageFromContext,
} from "../landingPageContextEngine";

export interface LandingPageContextModalProps {
  isOpen: boolean;
  onClose: () => void;
  projectName: string;
  targetCustomer: string;
  currentHypothesis?: string;
  initialHeadline?: string;
  initialSubheadline?: string;
  initialAudience?: string;
  initialValueProposition?: string;
  initialValuePropBullets?: string[];
  initialCta?: ValidationLandingPage["cta"];
  initialTrustElements?: string[];
  initialPricingSignal?: string;
  initialVariant?: CampaignVariant;
  onApply: (customized: SynthesisResult) => Promise<void> | void;
}

export function LandingPageContextModal({
  isOpen,
  onClose,
  projectName,
  targetCustomer,
  currentHypothesis,
  initialCta,
  initialPricingSignal,
  initialVariant = "b2b",
  onApply,
}: LandingPageContextModalProps) {
  const [contextPrompt, setContextPrompt] = useState("");
  const [variant, setVariant] = useState<CampaignVariant>(initialVariant);
  const [tone, setTone] = useState<ContextTone>("executive");
  const [designMood] = useState<ContextDesignMood>("cinematic_dark");
  const [ctaOverride, setCtaOverride] = useState<ValidationLandingPage["cta"]>(initialCta || ARCHETYPES[initialVariant]?.defaultCta || "Join waitlist");
  const [pricingOverride, setPricingOverride] = useState<string>(initialPricingSignal || "");
  const [isApplying, setIsApplying] = useState(false);

  // Synthesized preview computed on the fly
  const synthesis: SynthesisResult = synthesizeLandingPageFromContext({
    projectName,
    targetCustomer,
    currentHypothesis,
    contextPrompt,
    variant,
    tone,
    designMood,
    ctaOverride,
    pricingOverride: pricingOverride.trim() ? pricingOverride : undefined,
  });

  const activeArchetype = ARCHETYPES[variant] || ARCHETYPES.b2b;

  async function handleApply() {
    setIsApplying(true);
    try {
      await onApply(synthesis);
      onClose();
    } finally {
      setIsApplying(false);
    }
  }

  function handleSelectChip(chipText: string) {
    setContextPrompt((prev) => (prev ? `${prev}. ${chipText}` : chipText));
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Landing Page Context Window"
      subtitle="Dictate the aesthetic look, narrative arc, tone, and positioning for this validation page."
      maxWidth="780px"
    >
      <div style={{ display: "grid", gap: "22px", paddingBottom: "8px" }}>
        {/* 1. Natural Language Prompt Input */}
        <div style={{ display: "grid", gap: "8px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <label htmlFor="context-prompt-input" style={{ fontSize: "12px", fontWeight: 700, color: "var(--ink)", display: "flex", alignItems: "center", gap: "6px" }}>
              <Wand2 size={14} color="var(--accent)" />
              Dictate Look & Positioning Instructions
            </label>
            <span style={{ fontSize: "11px", color: "var(--muted)" }}>
              Natural language styling & tone context
            </span>
          </div>

          <textarea
            id="context-prompt-input"
            rows={3}
            value={contextPrompt}
            onChange={(e) => setContextPrompt(e.target.value)}
            placeholder={`e.g., "Make it feel like an authoritative executive advisory practice. Dark espresso palette, capped at 5 clients, high contrast, focus on cashflow audits and bank line covenant protection. Zero marketing fluff."`}
            style={{
              width: "100%",
              padding: "10px 14px",
              borderRadius: "10px",
              border: "1px solid var(--line)",
              fontSize: "13px",
              lineHeight: 1.5,
              background: "var(--surface)",
              color: "var(--ink)",
              resize: "vertical",
              fontFamily: "inherit",
            }}
          />

          {/* Quick Prompt Chips */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", alignItems: "center" }}>
            <span style={{ fontSize: "11px", color: "var(--muted)", marginRight: "2px" }}>Quick context:</span>
            {activeArchetype.promptChips.map((chip, i) => (
              <button
                key={i}
                type="button"
                onClick={() => handleSelectChip(chip)}
                style={{
                  padding: "3px 10px",
                  borderRadius: "999px",
                  border: "1px solid var(--line)",
                  background: "var(--surface-subtle)",
                  fontSize: "11px",
                  color: "var(--ink)",
                  cursor: "pointer",
                  textAlign: "left",
                  lineHeight: 1.3,
                  transition: "all 150ms ease",
                }}
              >
                + {chip.length > 45 ? `${chip.slice(0, 42)}…` : chip}
              </button>
            ))}
          </div>
        </div>

        {/* 2. Visual Archetype / Family Selector */}
        <div style={{ display: "grid", gap: "10px" }}>
          <div style={{ fontSize: "12px", fontWeight: 700, color: "var(--ink)", display: "flex", alignItems: "center", gap: "6px" }}>
            <Sparkles size={14} color="var(--accent)" />
            Visual Archetype & Art Direction
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "10px" }}>
            {(Object.keys(ARCHETYPES) as CampaignVariant[]).map((key) => {
              const arch = ARCHETYPES[key];
              const isSelected = variant === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setVariant(key);
                    setCtaOverride(arch.defaultCta);
                  }}
                  style={{
                    display: "grid",
                    gap: "6px",
                    padding: "12px",
                    borderRadius: "12px",
                    border: isSelected ? `2px solid ${arch.color}` : "1px solid var(--line)",
                    background: isSelected ? "var(--surface-subtle)" : "var(--surface)",
                    cursor: "pointer",
                    textAlign: "left",
                    transition: "all 150ms ease",
                    boxShadow: isSelected ? `0 4px 14px color-mix(in srgb, ${arch.color} 20%, transparent)` : "none",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <div style={{ width: "12px", height: "12px", borderRadius: "50%", background: arch.color }} />
                    {isSelected && <Check size={14} color={arch.color} />}
                  </div>
                  <strong style={{ fontSize: "12px", color: "var(--ink)" }}>{arch.name}</strong>
                  <span style={{ fontSize: "11px", color: "var(--muted)", lineHeight: 1.35 }}>{arch.badge}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 3. Tone & CTA Controls */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "14px" }}>
          <label style={{ display: "grid", gap: "5px", fontSize: "12px", fontWeight: 600 }}>
            <span>Positioning Voice & Tone</span>
            <select
              value={tone}
              onChange={(e) => setTone(e.target.value as ContextTone)}
              style={{
                minHeight: "36px",
                padding: "0 10px",
                borderRadius: "8px",
                border: "1px solid var(--line)",
                background: "var(--surface)",
                fontSize: "12px",
                color: "var(--ink)",
              }}
            >
              <option value="executive">Authoritative & Executive (C-Suite)</option>
              <option value="technical">Technical & Auditable (Engineering)</option>
              <option value="lifestyle">Warm & Lifestyle (Consumer)</option>
              <option value="urgent">Urgent & Problem-First (High Pain)</option>
            </select>
          </label>

          <label style={{ display: "grid", gap: "5px", fontSize: "12px", fontWeight: 600 }}>
            <span>Target Call to Action (CTA)</span>
            <select
              value={ctaOverride}
              onChange={(e) => setCtaOverride(e.target.value as ValidationLandingPage["cta"])}
              style={{
                minHeight: "36px",
                padding: "0 10px",
                borderRadius: "8px",
                border: "1px solid var(--line)",
                background: "var(--surface)",
                fontSize: "12px",
                color: "var(--ink)",
              }}
            >
              <option value="Request pilot">Request pilot</option>
              <option value="Book discovery call">Book discovery call</option>
              <option value="Join waitlist">Join waitlist</option>
              <option value="Get early access">Get early access</option>
              <option value="Reserve spot">Reserve spot</option>
              <option value="Notify me">Notify me</option>
            </select>
          </label>

          <label style={{ display: "grid", gap: "5px", fontSize: "12px", fontWeight: 600 }}>
            <span>Pricing / Commitment Signal</span>
            <input
              type="text"
              value={pricingOverride}
              placeholder={activeArchetype.defaultPricing}
              onChange={(e) => setPricingOverride(e.target.value)}
              style={{
                minHeight: "36px",
                padding: "0 10px",
                borderRadius: "8px",
                border: "1px solid var(--line)",
                background: "var(--surface)",
                fontSize: "12px",
                color: "var(--ink)",
              }}
            />
          </label>
        </div>

        {/* 4. Live Synthesized Preview Frame */}
        <div style={{ border: "1px solid var(--line)", borderRadius: "14px", overflow: "hidden", background: "var(--surface)" }}>
          <div style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "10px 14px",
            borderBottom: "1px solid var(--line)",
            background: "var(--surface-subtle)",
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <Eye size={14} color="var(--muted)" />
              <span style={{ fontSize: "12px", fontWeight: 700, color: "var(--ink)" }}>Live Context Synthesis Preview</span>
            </div>
            <span style={{
              fontSize: "11px",
              fontWeight: 650,
              padding: "2px 8px",
              borderRadius: "999px",
              background: `color-mix(in srgb, ${activeArchetype.color} 15%, transparent)`,
              color: activeArchetype.color,
            }}>
              {activeArchetype.name}
            </span>
          </div>

          <div style={{ padding: "16px 20px", display: "grid", gap: "12px" }}>
            <div>
              <span style={{ fontSize: "10px", fontWeight: 700, letterSpacing: "0.06em", color: activeArchetype.color, textTransform: "uppercase" }}>
                FOR {synthesis.audience}
              </span>
              <h4 style={{ margin: "4px 0 6px 0", fontSize: "18px", fontWeight: 750, color: "var(--ink)", lineHeight: 1.25 }}>
                {synthesis.headline}
              </h4>
              <p style={{ margin: 0, fontSize: "12px", color: "var(--muted)", lineHeight: 1.5 }}>
                {synthesis.subheadline}
              </p>
            </div>

            {/* Scenario Playback preview strip */}
            <div style={{
              padding: "10px 14px",
              borderRadius: "8px",
              background: activeArchetype.nightColor,
              color: "#ffffff",
              display: "grid",
              gap: "6px",
            }}>
              <span style={{ fontSize: "10px", textTransform: "uppercase", letterSpacing: "0.07em", opacity: 0.7 }}>
                Scenario Journey (Film Track)
              </span>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", fontSize: "11px", fontWeight: 600 }}>
                {synthesis.narrativeStages.map((stage, idx) => (
                  <span key={stage} style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                    <i style={{ fontStyle: "normal", opacity: 0.5 }}>{idx + 1}.</i> {stage}
                  </span>
                ))}
              </div>
            </div>

            {/* Value bullets */}
            <div style={{ display: "grid", gap: "4px" }}>
              {synthesis.valuePropBullets.map((bullet, i) => (
                <div key={i} style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "11px", color: "var(--ink)" }}>
                  <Check size={12} color={activeArchetype.color} />
                  <span>{bullet}</span>
                </div>
              ))}
            </div>

            {/* Bottom Actions Bar */}
            <div style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              paddingTop: "8px",
              borderTop: "1px dashed var(--line)",
              flexWrap: "wrap",
              gap: "8px",
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <span style={{
                  padding: "4px 12px",
                  borderRadius: "999px",
                  background: activeArchetype.color,
                  color: "#ffffff",
                  fontSize: "11px",
                  fontWeight: 700,
                }}>
                  {synthesis.cta} →
                </span>
                <span style={{ fontSize: "11px", color: "var(--muted)", fontWeight: 600 }}>
                  {synthesis.pricingSignal}
                </span>
              </div>
              <div style={{ display: "flex", gap: "6px", fontSize: "10px", color: "var(--muted)" }}>
                {synthesis.trustElements.slice(0, 2).map((elem) => (
                  <span key={elem} style={{ display: "inline-flex", alignItems: "center", gap: "3px" }}>
                    <Check size={11} aria-hidden="true" /> {elem}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* 5. Modal Footer Action */}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "4px" }}>
          <Button type="button" variant="secondary" onClick={onClose} disabled={isApplying}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="primary"
            icon={<Sparkles size={14} />}
            onClick={() => void handleApply()}
            disabled={isApplying}
          >
            {isApplying ? "Applying Look…" : "Apply Look to Landing Page"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

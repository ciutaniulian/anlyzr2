import { useState, useEffect } from "react";
import { Check, Sparkles, Wand2, Type, Palette, Save, Laptop, Tablet, Smartphone } from "lucide-react";
import { Drawer } from "../../../components/ui/Drawer";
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

export interface ValidationStudioDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: "copy" | "brand";
  projectName: string;
  targetCustomer: string;
  currentHypothesis?: string;
  // Initial copy fields
  initialHeadline?: string;
  initialSubheadline?: string;
  initialAudience?: string;
  initialValueProposition?: string;
  initialValuePropBullets?: string[];
  initialCta?: ValidationLandingPage["cta"];
  initialTrustElements?: string[];
  initialPricingSignal?: string;
  // Initial brand / context fields
  initialVariant?: CampaignVariant;
  initialTone?: ContextTone;
  // Callbacks
  onSaveContent?: (content: {
    headline: string;
    subheadline: string;
    audience: string;
    valueProposition: string;
    valuePropBullets: string[];
    cta: ValidationLandingPage["cta"];
    pricingSignal: string;
    trustElements: string[];
  }) => Promise<void> | void;
  onApplySynthesis?: (customized: SynthesisResult) => Promise<void> | void;
  onLiveChange?: (draft: {
    headline: string;
    subheadline: string;
    audience: string;
    valueProposition: string;
    cta: ValidationLandingPage["cta"];
    pricingSignal: string;
  }) => void;
}

export function ValidationStudioDrawer({
  isOpen,
  onClose,
  initialTab = "copy",
  projectName,
  targetCustomer,
  currentHypothesis,
  initialHeadline = "",
  initialSubheadline = "",
  initialAudience = "",
  initialValueProposition = "",
  initialValuePropBullets = [],
  initialCta = "Join waitlist",
  initialTrustElements = [],
  initialPricingSignal = "",
  initialVariant = "b2b",
  initialTone = "executive",
  onSaveContent,
  onApplySynthesis,
  onLiveChange,
}: ValidationStudioDrawerProps) {
  const [activeTab, setActiveTab] = useState<"copy" | "brand">(initialTab);
  const [viewportWidth, setViewportWidth] = useState<"desktop" | "tablet" | "mobile">("desktop");

  // Copy Form State
  const [headline, setHeadline] = useState(initialHeadline);
  const [subheadline, setSubheadline] = useState(initialSubheadline);
  const [audience, setAudience] = useState(initialAudience);
  const [valueProp, setValueProp] = useState(initialValueProposition);
  const [bulletsText, setBulletsText] = useState(initialValuePropBullets.join("\n"));
  const [cta, setCta] = useState<ValidationLandingPage["cta"]>(initialCta);
  const [pricingSignal, setPricingSignal] = useState(initialPricingSignal);
  const [trustText, setTrustText] = useState(initialTrustElements.join(", "));
  const [isSavingCopy, setIsSavingCopy] = useState(false);

  // Brand & Aesthetics Form State
  const [contextPrompt, setContextPrompt] = useState("");
  const [variant, setVariant] = useState<CampaignVariant>(initialVariant);
  const [tone, setTone] = useState<ContextTone>(initialTone);
  const [designMood] = useState<ContextDesignMood>("cinematic_dark");
  const [isApplyingBrand, setIsApplyingBrand] = useState(false);

  // Synchronize on open or prop changes
  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setHeadline(initialHeadline);
      setSubheadline(initialSubheadline);
      setAudience(initialAudience || targetCustomer);
      setValueProp(initialValueProposition);
      setBulletsText(initialValuePropBullets.join("\n"));
      setCta(initialCta);
      setPricingSignal(initialPricingSignal);
      setTrustText(initialTrustElements.join(", "));
      setVariant(initialVariant);
      setTone(initialTone);
    }
  }, [
    isOpen,
    initialTab,
    initialHeadline,
    initialSubheadline,
    initialAudience,
    targetCustomer,
    initialValueProposition,
    initialValuePropBullets,
    initialCta,
    initialPricingSignal,
    initialTrustElements,
    initialVariant,
    initialTone,
  ]);

  // Live preview change emitter
  const emitLiveChange = (updates: Partial<{
    headline: string;
    subheadline: string;
    audience: string;
    valueProposition: string;
    cta: ValidationLandingPage["cta"];
    pricingSignal: string;
  }>) => {
    if (!onLiveChange) return;
    onLiveChange({
      headline: updates.headline ?? headline,
      subheadline: updates.subheadline ?? subheadline,
      audience: updates.audience ?? audience,
      valueProposition: updates.valueProposition ?? valueProp,
      cta: updates.cta ?? cta,
      pricingSignal: updates.pricingSignal ?? pricingSignal,
    });
  };

  // Synthesized preview computed dynamically
  const synthesis: SynthesisResult = synthesizeLandingPageFromContext({
    projectName,
    targetCustomer: audience || targetCustomer,
    currentHypothesis,
    contextPrompt,
    variant,
    tone,
    designMood,
    ctaOverride: cta,
    pricingOverride: pricingSignal.trim() ? pricingSignal : undefined,
  });

  const activeArchetype = ARCHETYPES[variant] || ARCHETYPES.b2b;

  async function handleSaveCopy(e: React.FormEvent) {
    e.preventDefault();
    if (!onSaveContent) return;
    setIsSavingCopy(true);
    try {
      await onSaveContent({
        headline,
        subheadline,
        audience,
        valueProposition: valueProp,
        valuePropBullets: bulletsText.split("\n").map((b) => b.trim()).filter(Boolean),
        cta,
        pricingSignal,
        trustElements: trustText.split(",").map((t) => t.trim()).filter(Boolean),
      });
      onClose();
    } finally {
      setIsSavingCopy(false);
    }
  }

  async function handleApplyBrand() {
    if (!onApplySynthesis) return;
    setIsApplyingBrand(true);
    try {
      await onApplySynthesis(synthesis);
      // Synchronize copy form with synthesized values
      setHeadline(synthesis.headline);
      setSubheadline(synthesis.subheadline);
      setValueProp(synthesis.valueProposition);
      setCta(synthesis.cta);
      emitLiveChange({
        headline: synthesis.headline,
        subheadline: synthesis.subheadline,
        valueProposition: synthesis.valueProposition,
        cta: synthesis.cta,
      });
      onClose();
    } finally {
      setIsApplyingBrand(false);
    }
  }

  function handleSelectChip(chipText: string) {
    setContextPrompt((prev) => (prev ? `${prev}. ${chipText}` : chipText));
  }

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title="Validation Studio"
      subtitle="Edit Landing Page Content & Brand Aesthetics"
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "16px", paddingBottom: "24px" }}>
        {/* Segmented Control Switcher */}
        <div
          role="tablist"
          aria-label="Validation Studio Sections"
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            background: "rgba(0, 0, 0, 0.04)",
            padding: "3px",
            borderRadius: "10px",
            gap: "4px",
          }}
        >
          <button
            role="tab"
            aria-selected={activeTab === "copy"}
            type="button"
            onClick={() => setActiveTab("copy")}
            style={{
              padding: "7px 12px",
              fontSize: "12.5px",
              fontWeight: 650,
              borderRadius: "8px",
              border: "none",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "6px",
              background: activeTab === "copy" ? "#ffffff" : "transparent",
              color: activeTab === "copy" ? "var(--ink)" : "var(--muted)",
              boxShadow: activeTab === "copy" ? "0 2px 8px rgba(0, 0, 0, 0.08)" : "none",
              transition: "all 150ms ease",
            }}
          >
            <Type size={13} color={activeTab === "copy" ? "var(--accent)" : "currentColor"} />
            Content Copy
          </button>
          <button
            role="tab"
            aria-selected={activeTab === "brand"}
            type="button"
            onClick={() => setActiveTab("brand")}
            style={{
              padding: "7px 12px",
              fontSize: "12.5px",
              fontWeight: 650,
              borderRadius: "8px",
              border: "none",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "6px",
              background: activeTab === "brand" ? "#ffffff" : "transparent",
              color: activeTab === "brand" ? "var(--ink)" : "var(--muted)",
              boxShadow: activeTab === "brand" ? "0 2px 8px rgba(0, 0, 0, 0.08)" : "none",
              transition: "all 150ms ease",
            }}
          >
            <Palette size={13} color={activeTab === "brand" ? "var(--accent)" : "currentColor"} />
            Brand & Aesthetics
          </button>
        </div>

        {/* Viewport Width Controls with Canonical VisionOS Frosted Glass & Tabular Numbers */}
        <div
          role="group"
          aria-label="Viewport width controls"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            background: "rgba(255, 255, 255, 0.72)",
            backdropFilter: "blur(20px)",
            WebkitBackdropFilter: "blur(20px)",
            border: "1px solid var(--line, rgba(0, 0, 0, 0.08))",
            borderRadius: "10px",
            padding: "6px 10px",
            boxShadow: "0 2px 8px rgba(0, 0, 0, 0.03), inset 0 1px 1px rgba(255, 255, 255, 0.85)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <span style={{ fontSize: "11px", fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.5px" }}>
              Viewport:
            </span>
            <span
              className="tabular"
              style={{
                fontSize: "11px",
                fontWeight: 650,
                color: "var(--accent)",
                background: "var(--accent-soft, rgba(0, 113, 227, 0.08))",
                padding: "1px 7px",
                borderRadius: "980px",
                fontVariantNumeric: "tabular-nums",
              }}
            >
              {viewportWidth === "desktop" ? "1200px" : viewportWidth === "tablet" ? "768px" : "390px"}
            </span>
          </div>

          <div style={{ display: "flex", gap: "4px" }}>
            <button
              type="button"
              onClick={() => setViewportWidth("desktop")}
              aria-pressed={viewportWidth === "desktop"}
              style={{
                border: "none",
                borderRadius: "6px",
                padding: "3px 8px",
                fontSize: "11px",
                fontWeight: 650,
                cursor: "pointer",
                background: viewportWidth === "desktop" ? "#ffffff" : "transparent",
                color: viewportWidth === "desktop" ? "var(--ink)" : "var(--muted)",
                boxShadow: viewportWidth === "desktop" ? "0 1px 4px rgba(0,0,0,0.08)" : "none",
                display: "flex",
                alignItems: "center",
                gap: "4px",
                transition: "all 120ms ease",
              }}
            >
              <Laptop size={12} />
              <span>Desktop</span>
              <span className="tabular" style={{ opacity: 0.75, fontSize: "10px", fontVariantNumeric: "tabular-nums" }}>(1200px)</span>
            </button>

            <button
              type="button"
              onClick={() => setViewportWidth("tablet")}
              aria-pressed={viewportWidth === "tablet"}
              style={{
                border: "none",
                borderRadius: "6px",
                padding: "3px 8px",
                fontSize: "11px",
                fontWeight: 650,
                cursor: "pointer",
                background: viewportWidth === "tablet" ? "#ffffff" : "transparent",
                color: viewportWidth === "tablet" ? "var(--ink)" : "var(--muted)",
                boxShadow: viewportWidth === "tablet" ? "0 1px 4px rgba(0,0,0,0.08)" : "none",
                display: "flex",
                alignItems: "center",
                gap: "4px",
                transition: "all 120ms ease",
              }}
            >
              <Tablet size={12} />
              <span>Tablet</span>
              <span className="tabular" style={{ opacity: 0.75, fontSize: "10px", fontVariantNumeric: "tabular-nums" }}>(768px)</span>
            </button>

            <button
              type="button"
              onClick={() => setViewportWidth("mobile")}
              aria-pressed={viewportWidth === "mobile"}
              style={{
                border: "none",
                borderRadius: "6px",
                padding: "3px 8px",
                fontSize: "11px",
                fontWeight: 650,
                cursor: "pointer",
                background: viewportWidth === "mobile" ? "#ffffff" : "transparent",
                color: viewportWidth === "mobile" ? "var(--ink)" : "var(--muted)",
                boxShadow: viewportWidth === "mobile" ? "0 1px 4px rgba(0,0,0,0.08)" : "none",
                display: "flex",
                alignItems: "center",
                gap: "4px",
                transition: "all 120ms ease",
              }}
            >
              <Smartphone size={12} />
              <span>Mobile</span>
              <span className="tabular" style={{ opacity: 0.75, fontSize: "10px", fontVariantNumeric: "tabular-nums" }}>(390px)</span>
            </button>
          </div>
        </div>

        {/* Tab 1: Content Copy */}
        {activeTab === "copy" && (
          <form onSubmit={handleSaveCopy} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "-4px" }}>
              <span style={{ fontSize: "11px", fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.5px" }}>
                Edit Landing Page Content
              </span>
              <span style={{ fontSize: "11px", color: "var(--accent)", fontWeight: 600 }}>
                Live synchronization active
              </span>
            </div>

            <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", fontWeight: 600 }}>
              <span style={{ color: "var(--ink)" }}>Page Headline</span>
              <input
                type="text"
                required
                value={headline}
                onChange={(e) => {
                  setHeadline(e.target.value);
                  emitLiveChange({ headline: e.target.value });
                }}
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
              <span style={{ color: "var(--ink)" }}>Subheadline / Framing</span>
              <textarea
                rows={2}
                required
                value={subheadline}
                onChange={(e) => {
                  setSubheadline(e.target.value);
                  emitLiveChange({ subheadline: e.target.value });
                }}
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

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
              <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", fontWeight: 600 }}>
                <span style={{ color: "var(--ink)" }}>Target Audience</span>
                <input
                  type="text"
                  required
                  value={audience}
                  onChange={(e) => {
                    setAudience(e.target.value);
                    emitLiveChange({ audience: e.target.value });
                  }}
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
                <span style={{ color: "var(--ink)" }}>Pricing Pitch / Signal</span>
                <input
                  type="text"
                  value={pricingSignal}
                  onChange={(e) => {
                    setPricingSignal(e.target.value);
                    emitLiveChange({ pricingSignal: e.target.value });
                  }}
                  placeholder="e.g. Free during beta"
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

            <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", fontWeight: 600 }}>
              <span style={{ color: "var(--ink)" }}>Core Value Proposition</span>
              <textarea
                rows={2}
                required
                value={valueProp}
                onChange={(e) => {
                  setValueProp(e.target.value);
                  emitLiveChange({ valueProposition: e.target.value });
                }}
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

            <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", fontWeight: 600 }}>
              <span style={{ color: "var(--ink)" }}>Key Bullets / Features (one per line)</span>
              <textarea
                rows={3}
                value={bulletsText}
                onChange={(e) => setBulletsText(e.target.value)}
                placeholder="Feature bullet 1&#10;Feature bullet 2&#10;Feature bullet 3"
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

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
              <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", fontWeight: 600 }}>
                <span style={{ color: "var(--ink)" }}>Call To Action (CTA)</span>
                <select
                  value={cta}
                  onChange={(e) => {
                    const nextCta = e.target.value as ValidationLandingPage["cta"];
                    setCta(nextCta);
                    emitLiveChange({ cta: nextCta });
                  }}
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
                  <option value="Join waitlist">Join waitlist</option>
                  <option value="Get early access">Get early access</option>
                  <option value="Request pilot">Request pilot</option>
                  <option value="Book discovery call">Book discovery call</option>
                  <option value="Reserve spot">Reserve spot</option>
                  <option value="Notify me">Notify me</option>
                </select>
              </label>

              <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", fontWeight: 600 }}>
                <span style={{ color: "var(--ink)" }}>Trust Proof (comma-separated)</span>
                <input
                  type="text"
                  value={trustText}
                  onChange={(e) => setTrustText(e.target.value)}
                  placeholder="e.g. Zero spam, Cancel anytime"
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

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "14px" }}>
              <Button type="button" variant="secondary" onClick={onClose}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                icon={<Save size={14} />}
                disabled={isSavingCopy}
                style={{ borderRadius: "980px", padding: "8px 20px" }}
              >
                {isSavingCopy ? "Saving..." : "Save Changes"}
              </Button>
            </div>
          </form>
        )}

        {/* Tab 2: Brand & Aesthetics */}
        {activeTab === "brand" && (
          <div style={{ display: "grid", gap: "18px" }}>
            {/* Natural Language Prompt */}
            <div style={{ display: "grid", gap: "8px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <label
                  htmlFor="studio-prompt-input"
                  style={{ fontSize: "12px", fontWeight: 700, color: "var(--ink)", display: "flex", alignItems: "center", gap: "6px" }}
                >
                  <Wand2 size={14} color="var(--accent)" />
                  Dictate Look & Positioning Instructions
                </label>
                <span style={{ fontSize: "11px", color: "var(--muted)" }}>
                  Natural language context
                </span>
              </div>
              <textarea
                id="studio-prompt-input"
                rows={3}
                value={contextPrompt}
                onChange={(e) => setContextPrompt(e.target.value)}
                placeholder="e.g. Make it feel like an authoritative executive advisory practice. Emphasize SOC2 compliance and board-level risk reduction."
                style={{
                  padding: "10px 12px",
                  borderRadius: "8px",
                  border: "1px solid var(--line)",
                  background: "#ffffff",
                  fontSize: "13px",
                  lineHeight: 1.5,
                  resize: "vertical",
                }}
              />
              {/* Quick Chips */}
              <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", alignItems: "center" }}>
                <span style={{ fontSize: "11px", color: "var(--muted)", fontWeight: 600 }}>Quick prompts:</span>
                {activeArchetype.promptChips.map((chip: string, idx: number) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSelectChip(chip)}
                    style={{
                      fontSize: "11px",
                      padding: "3px 8px",
                      borderRadius: "6px",
                      background: "rgba(0, 113, 227, 0.07)",
                      color: "var(--accent)",
                      border: "1px solid rgba(0, 113, 227, 0.15)",
                      cursor: "pointer",
                      textAlign: "left",
                    }}
                  >
                    + {chip.slice(0, 36)}...
                  </button>
                ))}
              </div>
            </div>

            {/* Archetype Selector */}
            <div style={{ display: "grid", gap: "8px" }}>
              <span style={{ fontSize: "12px", fontWeight: 700, color: "var(--ink)" }}>
                Visual Archetype & Mood
              </span>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
                {(Object.entries(ARCHETYPES) as [CampaignVariant, typeof ARCHETYPES.b2b][]).map(([key, arch]) => {
                  const isSelected = variant === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setVariant(key)}
                      style={{
                        padding: "10px",
                        borderRadius: "10px",
                        textAlign: "left",
                        background: isSelected ? "rgba(0, 113, 227, 0.06)" : "var(--surface)",
                        border: isSelected ? "1px solid var(--accent)" : "1px solid var(--line)",
                        cursor: "pointer",
                        transition: "all 120ms ease",
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" }}>
                        <span style={{ fontSize: "12px", fontWeight: 700, color: isSelected ? "var(--accent)" : "var(--ink)" }}>
                          {arch.name}
                        </span>
                        {isSelected && <Check size={13} color="var(--accent)" />}
                      </div>
                      <p style={{ margin: 0, fontSize: "11px", color: "var(--muted)", lineHeight: 1.35 }}>
                        {arch.summary}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Tone Selector */}
            <div style={{ display: "grid", gap: "8px" }}>
              <span style={{ fontSize: "12px", fontWeight: 700, color: "var(--ink)" }}>
                Brand Voice & Tone
              </span>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "6px" }}>
                {(["executive", "urgent", "consultative", "visionary"] as ContextTone[]).map((t) => {
                  const isSelected = tone === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTone(t)}
                      style={{
                        padding: "6px 8px",
                        borderRadius: "8px",
                        fontSize: "11.5px",
                        fontWeight: 600,
                        textTransform: "capitalize",
                        background: isSelected ? "var(--ink)" : "var(--surface-subtle)",
                        color: isSelected ? "#ffffff" : "var(--ink)",
                        border: "1px solid var(--line)",
                        cursor: "pointer",
                        textAlign: "center",
                      }}
                    >
                      {t}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Live Context Synthesis Preview Card with VisionOS Frosted Glass */}
            <div
              style={{
                borderRadius: "14px",
                border: "1px solid var(--line, rgba(0, 0, 0, 0.08))",
                background: "rgba(255, 255, 255, 0.72)",
                backdropFilter: "blur(20px)",
                WebkitBackdropFilter: "blur(20px)",
                padding: "16px",
                display: "grid",
                gap: "10px",
                boxShadow: "0 4px 20px rgba(0, 0, 0, 0.03), inset 0 1px 1px rgba(255, 255, 255, 0.85)",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <span style={{ fontSize: "11px", fontWeight: 700, color: "var(--accent)", textTransform: "uppercase", letterSpacing: "0.5px" }}>
                  Live Synthesis Preview
                </span>
                <span style={{ fontSize: "10.5px", color: "var(--muted)" }}>
                  {activeArchetype.name} · {tone}
                </span>
              </div>
              <div>
                <strong style={{ fontSize: "13px", color: "var(--ink)", display: "block" }}>
                  &ldquo;{synthesis.headline}&rdquo;
                </strong>
                <p style={{ fontSize: "12px", color: "var(--muted)", margin: "4px 0 0 0", lineHeight: 1.4 }}>
                  {synthesis.valueProposition}
                </p>
              </div>
              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", paddingTop: "4px" }}>
                {synthesis.narrativeStages.map((stage, idx) => (
                  <span
                    key={idx}
                    style={{
                      fontSize: "10.5px",
                      padding: "2px 7px",
                      borderRadius: "6px",
                      background: "rgba(0, 0, 0, 0.05)",
                      color: "var(--ink)",
                      fontWeight: 600,
                    }}
                  >
                    {idx + 1}. {stage}
                  </span>
                ))}
              </div>
            </div>

            {/* Actions */}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "8px" }}>
              <Button type="button" variant="secondary" onClick={onClose}>
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                icon={<Sparkles size={14} />}
                disabled={isApplyingBrand}
                onClick={() => void handleApplyBrand()}
                style={{ borderRadius: "980px", padding: "8px 20px" }}
              >
                {isApplyingBrand ? "Applying..." : "Apply Look to Landing Page"}
              </Button>
            </div>
          </div>
        )}
      </div>
    </Drawer>
  );
}

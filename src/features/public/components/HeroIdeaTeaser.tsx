import {
  ArrowRight,
  CheckCircle2,
  Gauge,
  Lightbulb,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { useEffect, useState } from "react";
import type { BusinessProject, ProjectDraft } from "../../../domain/project";
import { createMockProject } from "../../../mocks/mockProjects";
import { ProductProofFilm } from "./ProductProofFilm";

interface HeroIdeaTeaserProps {
  initialDraft?: ProjectDraft | null;
  onDraftSubmit?: (draft: ProjectDraft) => void;
  onContinue: (project: BusinessProject, draft: ProjectDraft) => void;
}

const PRESET_IDEAS = [
  {
    label: "AI freight invoice reconciliation",
    idea: "AI-powered invoice reconciliation and lien waiver tracking for commercial construction teams.",
    target: "AP Directors at commercial subcontractors",
    category: "b2b_saas",
  },
  {
    label: "Adaptive fitness for parents",
    idea: "A strength plan that reshapes itself when parents get interrupted.",
    target: "Parents of children under seven",
    category: "consumer_app",
  },
  {
    label: "Campus roommate matching",
    idea: "Match university roommates using sleep, study, and cleanliness preferences.",
    target: "Incoming university students",
    category: "consumer_app",
  },
] as const;

function inferCategoryFromIdea(text: string): "b2b_saas" | "consumer_app" | "marketplace" | "agency_service" {
  const lower = text.toLowerCase();
  if (/\b(marketplace|two-sided|connects?\s+buyers|directory|booking\s+platform|freelancers|vendors)\b/.test(lower)) {
    return "marketplace";
  }
  if (/\b(agency|consulting|done-for-you|service|fractional|retainer|concierge)\b/.test(lower)) {
    return "agency_service";
  }
  if (/\b(parents|students|roommate|fitness|habit|dating|personal|consumers?|families|gamers|travelers)\b/.test(lower)) {
    return "consumer_app";
  }
  return "b2b_saas";
}

function inferCustomerFromIdea(text: string): string {
  const forMatch = text.trim().match(/\bfor\s+([^.,;]+?)(?:[.,;]|$|\s+that\b|\s+who\b|\s+to\b)/i);
  if (forMatch?.[1]?.trim()) {
    const candidate = forMatch[1].trim();
    return candidate.charAt(0).toUpperCase() + candidate.slice(1);
  }
  return "Target market / early adopters";
}

export function HeroIdeaTeaser({ initialDraft, onDraftSubmit, onContinue }: HeroIdeaTeaserProps) {
  const [ideaText, setIdeaText] = useState(() => {
    if (initialDraft?.idea) return initialDraft.idea;
    if (typeof window !== "undefined") {
      try {
        const stored = localStorage.getItem("anlyzr_pending_draft") || sessionStorage.getItem("anlyzr_pending_draft");
        if (stored) {
          const parsed = JSON.parse(stored) as ProjectDraft;
          return parsed.idea || "";
        }
      } catch {
        // ignore
      }
    }
    return "";
  });
  const [targetCustomer, setTargetCustomer] = useState(() => {
    if (initialDraft?.targetCustomer) return initialDraft.targetCustomer;
    if (typeof window !== "undefined") {
      try {
        const stored = localStorage.getItem("anlyzr_pending_draft") || sessionStorage.getItem("anlyzr_pending_draft");
        if (stored) {
          const parsed = JSON.parse(stored) as ProjectDraft;
          return parsed.targetCustomer || "";
        }
      } catch {
        // ignore
      }
    }
    return "";
  });
  const [category, setCategory] = useState(() => {
    if (initialDraft?.categoryHint) return initialDraft.categoryHint;
    if (typeof window !== "undefined") {
      try {
        const stored = localStorage.getItem("anlyzr_pending_draft") || sessionStorage.getItem("anlyzr_pending_draft");
        if (stored) {
          const parsed = JSON.parse(stored) as ProjectDraft;
          return parsed.categoryHint || "b2b_saas";
        }
      } catch {
        // ignore
      }
    }
    return "b2b_saas";
  });
  const [analyzedProject, setAnalyzedProject] = useState<BusinessProject | null>(() => {
    if (initialDraft?.idea) return createMockProject(initialDraft);
    if (typeof window !== "undefined") {
      try {
        const stored = localStorage.getItem("anlyzr_pending_draft") || sessionStorage.getItem("anlyzr_pending_draft");
        if (stored) {
          const parsed = JSON.parse(stored) as ProjectDraft;
          if (parsed.idea) return createMockProject(parsed);
        }
      } catch {
        // ignore
      }
    }
    return null;
  });

  useEffect(() => {
    if (!ideaText.trim() && !targetCustomer.trim()) return;
    const timer = setTimeout(() => {
      const draft: ProjectDraft = {
        idea: ideaText.trim(),
        targetCustomer: targetCustomer.trim() || inferCustomerFromIdea(ideaText),
        categoryHint: category,
      };
      if (typeof window !== "undefined") {
        try {
          localStorage.setItem("anlyzr_pending_draft", JSON.stringify(draft));
          sessionStorage.setItem("anlyzr_pending_draft", JSON.stringify(draft));
        } catch {
          // ignore
        }
      }
      if (draft.idea) {
        setAnalyzedProject(createMockProject(draft));
      }
      onDraftSubmit?.(draft);
    }, 400);
    return () => clearTimeout(timer);
  }, [ideaText, targetCustomer, category, onDraftSubmit]);

  function scrollTo(id: string, block?: ScrollLogicalPosition) {
    const reducedMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.getElementById(id)?.scrollIntoView({
      behavior: reducedMotion ? "auto" : "smooth",
      block,
    });
  }

  function analyze(draftOverride?: ProjectDraft) {
    const draft: ProjectDraft = draftOverride || {
      idea: ideaText.trim(),
      targetCustomer: targetCustomer.trim() || inferCustomerFromIdea(ideaText),
      categoryHint: category,
    };
    if (!draft.idea) return;
    onDraftSubmit?.(draft);
    setAnalyzedProject(createMockProject(draft));
  }

  function choosePreset(preset: (typeof PRESET_IDEAS)[number]) {
    const draft = {
      idea: preset.idea,
      targetCustomer: preset.target,
      categoryHint: preset.category,
    } satisfies ProjectDraft;
    setIdeaText(draft.idea);
    setTargetCustomer(draft.targetCustomer);
    setCategory(draft.categoryHint);
    analyze(draft);
  }

  function continueWithIdea() {
    if (!analyzedProject) return;
    onContinue(analyzedProject, {
      idea: ideaText.trim(),
      targetCustomer: targetCustomer.trim() || inferCustomerFromIdea(ideaText),
      categoryHint: category,
    });
  }

  return (
    <section className="marketing-hero" aria-labelledby="hero-heading">
      <div className="marketing-hero-haze" aria-hidden="true" />
      <div className="marketing-shell marketing-hero-grid">
        <div className="marketing-hero-copy">
          <h1 id="hero-heading">
            Stop building in the dark.
            <span>Validate before you build.</span>
          </h1>
          <p>
            Turn unverified founder intuition into a disciplined, audit-grade evidence ledger.
            Test real demand, expose fatal assumptions, and earn a Build, Pivot, or Stop decision.
          </p>
          <div className="marketing-hero-actions">
            <button
              type="button"
              className="cinematic-button cinematic-button--primary"
              onClick={() => scrollTo("idea-composer", "center")}
            >
              Test your idea <ArrowRight size={17} />
            </button>
            <button
              type="button"
              className="cinematic-button cinematic-button--quiet"
              onClick={() => scrollTo("operating-loop")}
            >
              See the evidence loop
            </button>
          </div>
          <p className="marketing-hero-trust">
            <CheckCircle2 size={16} /> No credit card · synthetic insights are always labeled · your verdict stays yours
          </p>
        </div>

        <ProductProofFilm
          project={analyzedProject}
          draft={{
            idea: ideaText.trim(),
            targetCustomer: targetCustomer.trim() || inferCustomerFromIdea(ideaText),
            categoryHint: category,
          }}
        />
      </div>

      <div className="marketing-shell">
        <div className="idea-composer" id="idea-composer">
          <div className="idea-composer-intro">
            <span>Try the mechanism</span>
            <h2>What business idea do you want to validate?</h2>
            <p>We’ll turn it into a falsifiable hypothesis and the first demand test. The preview is illustrative until you add real evidence.</p>
          </div>

          <form
            className="idea-composer-form"
            onSubmit={(event) => {
              event.preventDefault();
              analyze();
            }}
          >
            <label htmlFor="hero-idea-input">Describe the business idea</label>
            <textarea
              id="hero-idea-input"
              aria-label="Describe the business idea"
              required
              rows={3}
              value={ideaText}
              onChange={(event) => {
                const nextIdea = event.target.value;
                setIdeaText(nextIdea);
                if (nextIdea.trim()) {
                  setCategory(inferCategoryFromIdea(nextIdea));
                }
              }}
              placeholder="For example: reconcile construction invoices, purchase orders, and lien waivers automatically…"
            />
            <details open style={{ marginTop: "8px", marginBottom: "8px" }}>
              <summary style={{ cursor: "pointer", fontSize: "12.5px", fontWeight: 600, color: "var(--accent, #0071e3)" }}>
                + Customize target customer &amp; category (auto-detected)
              </summary>
              <div className="idea-composer-fields" style={{ marginTop: "10px" }}>
                <label htmlFor="hero-target-input">
                  Target Customer
                  <input
                    id="hero-target-input"
                    aria-label="Target Customer"
                    type="text"
                    value={targetCustomer}
                    onChange={(event) => setTargetCustomer(event.target.value)}
                    placeholder={inferCustomerFromIdea(ideaText)}
                  />
                </label>
                <label htmlFor="hero-category-select">
                  Business model
                  <select id="hero-category-select" value={category} onChange={(event) => setCategory(event.target.value)}>
                    <option value="b2b_saas">B2B SaaS</option>
                    <option value="consumer_app">Consumer app</option>
                    <option value="marketplace">Marketplace</option>
                    <option value="agency_service">Agency / service</option>
                  </select>
                </label>
              </div>
            </details>
            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "6px" }}>
              <button type="submit" className="cinematic-button cinematic-button--primary" disabled={!ideaText.trim()}>
                Start validation <ArrowRight size={16} />
              </button>
            </div>
          </form>

          <div className="idea-presets" aria-label="Example business concepts">
            <span><Lightbulb size={15} /> Or try one:</span>
            {PRESET_IDEAS.map((preset) => (
              <button type="button" key={preset.label} onClick={() => choosePreset(preset)}>{preset.label}</button>
            ))}
          </div>
        </div>

        {analyzedProject && (
          <div className="hypothesis-reveal" aria-live="polite">
            <div className="hypothesis-reveal-heading">
              <div>
                <span><Sparkles size={15} /> Instant Hypothesis Synthesis · Inferred / Synthetic Analysis</span>
                <h2>{analyzedProject.name}</h2>
                <p>Illustrative structure · no market claims added</p>
              </div>
              <div className="hypothesis-baseline">
                <Gauge size={18} />
                <span>Baseline confidence</span>
                <strong className="num-tabular" style={{ fontVariantNumeric: "tabular-nums" }}>{analyzedProject.confidence}%</strong>
              </div>
            </div>
            <div className="hypothesis-reveal-grid">
              <article>
                <span><CheckCircle2 size={14} /> Primary Falsifiable Hypothesis · Primary Hypothesis</span>
                <p>{analyzedProject.currentHypothesis.statement}</p>
              </article>
              <article className="is-risk">
                <span><ShieldAlert size={14} /> Fatal / Riskiest Assumption</span>
                <p>{analyzedProject.risks[0]?.title || "Willingness to commit remains unverified."}</p>
              </article>
              <article>
                <span><Sparkles size={14} /> First honest experiment</span>
                <p>{analyzedProject.validationRoute.recommendedTests[0] || "Interview buyers and test a specific commitment."}</p>
              </article>
            </div>
            <div className="hypothesis-reveal-action">
              <p>Take this structure into a workspace, then replace assumptions with sourced market signals.</p>
              <button type="button" className="cinematic-button cinematic-button--primary" onClick={continueWithIdea}>
                Continue validation — Launch Free Workspace With This Idea <ArrowRight size={16} />
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

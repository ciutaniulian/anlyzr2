import { ArrowRight, Check, FileWarning, Pause, Play, Workflow } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ValidationLandingPage } from "../../../domain/experiment";

interface CampaignOutcomeFilmProps {
  page: ValidationLandingPage;
  variant: "b2b" | "consumer" | "marketplace" | "service";
}

function resolveStages(page: ValidationLandingPage, variant: CampaignOutcomeFilmProps["variant"]) {
  if (variant === "service") {
    return [
      {
        label: "Costly Bottleneck",
        icon: FileWarning,
        headline: page.hypothesis,
        detail: `A high-stakes challenge evaluated with ${page.audience}.`,
      },
      {
        label: "Hands-On Transformation",
        icon: Workflow,
        headline: "Done-for-you delivery with zero drag.",
        detail: page.valueProposition || "Hands-on execution that replaces internal trial-and-error with accountable results.",
      },
      {
        label: "Reserved Capacity",
        icon: Check,
        headline: "A committed discovery booking.",
        detail: page.successCriteria || "Qualified discovery session bookings against limited cohort capacity.",
      },
    ];
  }

  if (variant === "marketplace") {
    return [
      {
        label: "Fragmented Market",
        icon: FileWarning,
        headline: page.hypothesis,
        detail: `Testing liquidity friction with ${page.audience}.`,
      },
      {
        label: "Liquidity & Trust",
        icon: Workflow,
        headline: "Direct matchmaking with built-in trust.",
        detail: page.valueProposition || "Connecting both sides of the market with transparent standards.",
      },
      {
        label: "Dual-Sided Intent",
        icon: Check,
        headline: "Measure real market participation.",
        detail: page.successCriteria || "Commitments logged across both sides of the exchange.",
      },
    ];
  }

  if (variant === "consumer") {
    return [
      {
        label: "Daily Friction",
        icon: FileWarning,
        headline: page.hypothesis,
        detail: `Understanding real life barriers for ${page.audience}.`,
      },
      {
        label: "Effortless Routine",
        icon: Workflow,
        headline: "Fits the way everyday life actually happens.",
        detail: page.valueProposition || "Delivers the intended outcome without impossible discipline.",
      },
      {
        label: "Genuine Delight",
        icon: Check,
        headline: "Early enthusiasm and eager signups.",
        detail: page.successCriteria || "Verified waitlist interest from real prospective users.",
      },
    ];
  }

  return [
    {
      label: "Operational Bottleneck",
      icon: FileWarning,
      headline: page.hypothesis,
      detail: `A belief being tested with ${page.audience}.`,
    },
    {
      label: "Automated Workflow",
      icon: Workflow,
      headline: "Replace manual chaos with clear automation.",
      detail: page.valueProposition || "The experience turns stated value into a focused workflow the audience can evaluate.",
    },
    {
      label: "Measurable Proof of ROI",
      icon: Check,
      headline: "Ask for a commitment that means something.",
      detail: page.successCriteria || "Measure qualified pilot responses against the pricing signal on the page.",
    },
  ];
}

export function CampaignOutcomeFilm({ page, variant }: CampaignOutcomeFilmProps) {
  const [activeScene, setActiveScene] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [isVisible, setIsVisible] = useState(true);
  const [documentVisible, setDocumentVisible] = useState(() => typeof document === "undefined" || !document.hidden);
  const panelRef = useRef<HTMLDivElement>(null);
  const stages = resolveStages(page, variant);

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const syncPreference = () => {
      setReducedMotion(media.matches);
      setPlaying(!media.matches);
    };
    syncPreference();
    media.addEventListener("change", syncPreference);
    return () => media.removeEventListener("change", syncPreference);
  }, []);

  useEffect(() => {
    const node = panelRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setIsVisible(entry.isIntersecting), { threshold: 0.12 });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const syncVisibility = () => setDocumentVisible(!document.hidden);
    document.addEventListener("visibilitychange", syncVisibility);
    return () => document.removeEventListener("visibilitychange", syncVisibility);
  }, []);

  useEffect(() => {
    if (!playing || reducedMotion || !isVisible || !documentVisible) return;
    const timer = window.setInterval(() => setActiveScene((current) => (current + 1) % stages.length), 3600);
    return () => window.clearInterval(timer);
  }, [documentVisible, isVisible, playing, reducedMotion, stages.length]);

  const stage = stages[activeScene];
  const StageIcon = stage.icon;

  return (
    <div className={`campaign-film campaign-film--${variant}`} ref={panelRef} data-playing={playing}>
      <div className="campaign-film-topbar">
        <span><i /> Scenario playback</span>
        <button type="button" onClick={() => setPlaying((current) => !current)} aria-label={playing ? "Pause scenario" : "Play scenario"}>
          {playing ? <Pause size={15} /> : <Play size={15} />}
        </button>
      </div>
      <div className="campaign-film-screen" key={stage.label}>
        <StageIcon size={24} />
        <span>{stage.label}</span>
        <strong>{stage.headline}</strong>
        <p>{stage.detail}</p>
        {activeScene === 2 && <div className="campaign-film-action">Record the signal <ArrowRight size={14} /></div>}
      </div>
      <div className="campaign-film-timeline" role="tablist" aria-label="Concept walkthrough">
        {stages.map((item, index) => (
          <button
            key={item.label}
            type="button"
            role="tab"
            aria-selected={activeScene === index}
            onClick={() => {
              setActiveScene(index);
              setPlaying(false);
            }}
          >
            <i>{playing && activeScene === index ? <span /> : null}</i>
            {item.label}
          </button>
        ))}
      </div>
    </div>
  );
}

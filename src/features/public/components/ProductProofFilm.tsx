import { useEffect, useRef, useState } from "react";
import {
  Check,
  CirclePause,
  CirclePlay,
  FileCheck2,
  FlaskConical,
  Quote,
  Radar,
  ShieldAlert,
} from "lucide-react";
import type { BusinessProject, ProjectDraft } from "../../../domain/project";

export interface ProductProofFilmProps {
  project?: BusinessProject | null;
  draft?: ProjectDraft | null;
}

export function ProductProofFilm({ project, draft }: ProductProofFilmProps) {
  const [activeScene, setActiveScene] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [isVisible, setIsVisible] = useState(true);
  const [documentVisible, setDocumentVisible] = useState(() => typeof document === "undefined" || !document.hidden);
  const filmRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const syncPreference = () => {
      setReducedMotion(media.matches);
      setIsPlaying(!media.matches);
    };
    syncPreference();
    media.addEventListener("change", syncPreference);
    return () => media.removeEventListener("change", syncPreference);
  }, []);

  useEffect(() => {
    const node = filmRef.current;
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
    if (!isPlaying || reducedMotion || !isVisible || !documentVisible) return;
    const timer = window.setInterval(() => {
      setActiveScene((current) => (current + 1) % 4);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [documentVisible, isPlaying, isVisible, reducedMotion]);

  const hypothesisText =
    project?.currentHypothesis?.statement ||
    (draft?.idea
      ? `Target customers will adopt ${draft.idea} if integration friction is minimal.`
      : "AP directors will commit to a paid pilot before a full integration exists.");

  const targetCustomerText =
    project?.targetCustomer || draft?.targetCustomer || "Target buyers / Commercial subcontractors";

  const riskText =
    project?.risks?.[0]?.title ||
    "Integration urgency: Buyers may delay commitment without native ERP sync.";

  const confidenceScore = project?.confidence ?? 74;
  const decisionText = (project?.decision || "test_demand").replaceAll("_", " ").toUpperCase();

  const scenes = [
    {
      id: "hypothesis",
      label: "Hypothesis",
      step: "01",
      title: "Name the assumption that can kill the idea.",
      detail: hypothesisText,
    },
    {
      id: "evidence",
      label: "Evidence",
      step: "02",
      title: "Only verified buyer behavior moves the score.",
      detail: "Direct customer discovery, verified letters of intent, and logged commercial frictions.",
    },
    {
      id: "experiment",
      label: "Demand Test",
      step: "03",
      title: "Run the smallest honest willingness-to-pay test.",
      detail: `An isolated pilot offer and landing experiment deployed to ${targetCustomerText}.`,
    },
    {
      id: "decision",
      label: "Verdict",
      step: "04",
      title: "Reach an audit-grade verdict you can defend.",
      detail: "The evidence ledger shows what is proven, what remains risky, and the definitive next step.",
    },
  ] as const;

  const currentScene = scenes[activeScene];

  return (
    <div className="proof-film" aria-label="Interactive product walkthrough" data-playing={isPlaying} ref={filmRef}>
      {/* Top Specular Chrome Bar */}
      <div className="proof-film-chrome">
        <div className="proof-film-status-pill">
          <i aria-hidden="true" />
          <span>Interactive Evidence Ledger</span>
        </div>

        <span className="proof-film-brand">
          {project?.name ? project.name : "Anlyzr / Live Simulation"}
        </span>

        <button
          type="button"
          className="proof-film-play"
          onClick={() => setIsPlaying((current) => !current)}
          aria-label={isPlaying ? "Pause walkthrough animation" : "Play walkthrough animation"}
          title={isPlaying ? "Pause autoplay" : "Play autoplay"}
        >
          {isPlaying ? <CirclePause size={15} /> : <CirclePlay size={15} />}
        </button>
      </div>

      {/* Main Interactive Stage */}
      <div className="proof-film-stage">
        <div className="proof-film-scene" key={currentScene.id}>
          <div className="proof-film-scene-copy">
            <span>Stage {currentScene.step} · {currentScene.label}</span>
            <h2>{currentScene.title}</h2>
            <p>{currentScene.detail}</p>
          </div>

          {activeScene === 0 && (
            <div className="proof-film-hypothesis">
              <div className="proof-film-node proof-film-node--primary">
                <span>Core Falsifiable Hypothesis</span>
                <strong>{hypothesisText}</strong>
              </div>
              <div className="proof-film-node proof-film-node--risk">
                <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                  <ShieldAlert size={14} />
                  <span>Fatal Assumption Under Test</span>
                </div>
                <strong>{riskText}</strong>
              </div>
              <div className="proof-film-node proof-film-node--threshold">
                <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                  <Radar size={14} />
                  <span>Pass Threshold Criteria</span>
                </div>
                <strong>3 Signed Pilot LOIs ($24k ARR commitment) before code</strong>
              </div>
            </div>
          )}

          {activeScene === 1 && (
            <div className="proof-film-evidence-stream">
              <article>
                <FileCheck2 size={16} />
                <div>
                  <strong>Signed Pilot Agreement / LOI</strong>
                  <span>{targetCustomerText} · Contract signed with deposit terms</span>
                </div>
                <b>+28%</b>
              </article>
              <article>
                <Quote size={16} />
                <div>
                  <strong>Target Customer Interview</strong>
                  <span>“Manual reconciliation costs our team 2 full days every billing cycle.”</span>
                </div>
                <b>+16%</b>
              </article>
              <article className="is-contradiction">
                <ShieldAlert size={16} />
                <div>
                  <strong>Identified Friction / Risk</strong>
                  <span>ERP access policy requires security review for cloud webhooks</span>
                </div>
                <b>−12%</b>
              </article>
            </div>
          )}

          {activeScene === 2 && (
            <div className="proof-film-experiment">
              <div className="proof-film-page">
                <div className="proof-film-page-nav">
                  <span>Demand Test Cohort · {targetCustomerText}</span>
                  <div className="proof-film-live-tag">
                    <i aria-hidden="true" /> Live Test
                  </div>
                </div>
                <div className="proof-film-page-copy">
                  <strong>{project?.name || "Pilot Validation Offer"}</strong>
                  <small>
                    Pre-launch reservation test measuring customer willingness to commit before development begins.
                  </small>
                  <b>Reserve Pilot Seat · $1,000 Deposit</b>
                </div>
              </div>
            </div>
          )}

          {activeScene === 3 && (
            <div className="proof-film-decision">
              <div className="proof-film-score">
                <span>Calculated Confidence</span>
                <strong className="num-tabular">{confidenceScore}%</strong>
                <div>
                  <i style={{ width: `${Math.min(confidenceScore, 100)}%` }} />
                </div>
              </div>

              <div className="proof-film-verdict">
                <span>
                  <Check size={14} /> Recommended Decision
                </span>
                <strong>{decisionText}</strong>
                <small>One security friction point requires confirmation before full Build.</small>
              </div>

              <div className="proof-film-audit">
                <FlaskConical size={14} />
                <span>8 customer signals · 3 verified sources · full decision audit trail</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Segmented Control Bar */}
      <div className="proof-film-controls" role="tablist" aria-label="Product walkthrough stages">
        {scenes.map((item, index) => (
          <button
            type="button"
            role="tab"
            aria-selected={activeScene === index}
            key={item.id}
            onClick={() => {
              setActiveScene(index);
              setIsPlaying(false);
            }}
          >
            <span>{item.step} {item.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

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

const FILM_SCENES = [
  {
    id: "hypothesis",
    label: "Hypothesis",
    title: "Name the assumption that can kill the idea.",
    detail: "AP directors will commit to a paid pilot before a full integration exists.",
  },
  {
    id: "evidence",
    label: "Evidence",
    title: "Only buyer behavior moves the score.",
    detail: "Three buyer interviews, one signed LOI, and a pricing objection—linked to source.",
  },
  {
    id: "experiment",
    label: "Experiment",
    title: "Run the smallest honest demand test.",
    detail: "A focused landing page and pilot offer go live for one isolated ICP cohort.",
  },
  {
    id: "decision",
    label: "Decision",
    title: "Reach a verdict you can defend.",
    detail: "The audit trail explains what changed, what remains risky, and what happens next.",
  },
] as const;

function SceneVisual({ sceneId }: { sceneId: (typeof FILM_SCENES)[number]["id"] }) {
  if (sceneId === "hypothesis") {
    return (
      <div className="proof-film-hypothesis">
        <div className="proof-film-node proof-film-node--primary">
          <span>Core belief</span>
          <strong>Will buyers commit before the build?</strong>
        </div>
        <div className="proof-film-branch" aria-hidden="true" />
        <div className="proof-film-node proof-film-node--risk">
          <ShieldAlert size={15} />
          <span>Fatal assumption</span>
          <strong>Integration urgency</strong>
        </div>
        <div className="proof-film-node proof-film-node--threshold">
          <Radar size={15} />
          <span>Pass threshold</span>
          <strong>3 paid pilots</strong>
        </div>
      </div>
    );
  }

  if (sceneId === "evidence") {
    return (
      <div className="proof-film-evidence-stream">
        <article>
          <Quote size={16} />
          <div><strong>Buyer interview</strong><span>“Reconciliation costs us two days.”</span></div>
          <b>+12</b>
        </article>
        <article>
          <FileCheck2 size={16} />
          <div><strong>Signed pilot LOI</strong><span>Commercial contractor · verified</span></div>
          <b>+22</b>
        </article>
        <article className="is-contradiction">
          <ShieldAlert size={16} />
          <div><strong>Contradiction</strong><span>ERP access may delay deployment</span></div>
          <b>−9</b>
        </article>
      </div>
    );
  }

  if (sceneId === "experiment") {
    return (
      <div className="proof-film-experiment">
        <div className="proof-film-page">
          <div className="proof-film-page-nav"><i /><i /></div>
          <div className="proof-film-page-copy">
            <span>Pilot cohort · Construction finance</span>
            <strong>Close the month without invoice archaeology.</strong>
            <small>Reconcile invoices, POs, and lien waivers in one auditable workflow.</small>
            <b>Request a pilot</b>
          </div>
        </div>
        <div className="proof-film-live-tag"><i /> Demand test live</div>
      </div>
    );
  }

  return (
    <div className="proof-film-decision">
      <div className="proof-film-score">
        <span>Evidence confidence</span>
        <strong>71%</strong>
        <div><i /></div>
      </div>
      <div className="proof-film-verdict">
        <span><Check size={15} /> Recommended decision</span>
        <strong>TEST DEMAND</strong>
        <small>One risk remains unresolved before Build.</small>
      </div>
      <div className="proof-film-audit"><FlaskConical size={15} /> 8 signals · 3 sources · complete provenance</div>
    </div>
  );
}

export function ProductProofFilm() {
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
      setActiveScene((current) => (current + 1) % FILM_SCENES.length);
    }, 3200);
    return () => window.clearInterval(timer);
  }, [documentVisible, isPlaying, isVisible, reducedMotion]);

  const scene = FILM_SCENES[activeScene];

  return (
    <div className="proof-film" aria-label="Interactive product walkthrough" data-playing={isPlaying} ref={filmRef}>
      <div className="proof-film-stream-canvas" aria-hidden="true">
        <svg className="proof-film-stream-svg" viewBox="0 0 600 400" fill="none" preserveAspectRatio="none">
          <defs>
            <linearGradient id="flowGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#1769e8" stopOpacity="0.3" />
              <stop offset="50%" stopColor="#7ce7ff" stopOpacity="0.2" />
              <stop offset="100%" stopColor="#58dc8d" stopOpacity="0.25" />
            </linearGradient>
            <radialGradient id="glowPoint" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#7ce7ff" stopOpacity="0.6" />
              <stop offset="100%" stopColor="#7ce7ff" stopOpacity="0" />
            </radialGradient>
          </defs>
          <path d="M-20 80 C 140 120, 220 40, 360 160 S 520 280, 620 220" className="proof-film-flow-path" stroke="url(#flowGrad)" strokeWidth="1.5" />
          <path d="M-20 240 C 120 180, 260 320, 420 200 S 540 80, 620 140" className="proof-film-flow-path" stroke="url(#flowGrad)" strokeWidth="1.5" style={{ animationDelay: "-7s" }} />
          <circle cx={activeScene === 0 ? "140" : activeScene === 1 ? "260" : activeScene === 2 ? "380" : "500"} cy={activeScene === 0 ? "110" : activeScene === 1 ? "240" : activeScene === 2 ? "190" : "210"} r="32" fill="url(#glowPoint)" className="proof-film-glow-node" />
        </svg>
      </div>

      <div className="proof-film-chrome">
        <div className="proof-film-window-dots" aria-hidden="true"><i /><i /><i /></div>
        <span className="proof-film-brand">Anlyzr / evidence room</span>
        <button
          type="button"
          className="proof-film-play"
          onClick={() => setIsPlaying((current) => !current)}
          aria-label={isPlaying ? "Pause product walkthrough" : "Play product walkthrough"}
        >
          {isPlaying ? <CirclePause size={17} /> : <CirclePlay size={17} />}
        </button>
      </div>

      <div className="proof-film-stage">
        <div className="proof-film-scene" key={scene.id}>
          <div className="proof-film-scene-copy">
            <span>{scene.label}</span>
            <h2>{scene.title}</h2>
            <p>{scene.detail}</p>
          </div>
          <SceneVisual sceneId={scene.id} />
        </div>
      </div>

      <div className="proof-film-controls" role="tablist" aria-label="Product walkthrough stages">
        {FILM_SCENES.map((item, index) => (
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
            <i>{isPlaying && activeScene === index ? <span /> : null}</i>
            <span>{item.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

import {
  ArrowDownRight,
  CheckCircle2,
  FileSearch,
  FlaskConical,
  GitBranch,
  ShieldCheck,
  Target,
  Users,
} from "lucide-react";
import { useState } from "react";

const LOOP_STAGES = [
  {
    title: "Frame the belief",
    description: "Separate what you know from what the business merely needs to be true.",
    proof: "A clear core hypothesis, its audience, and the cost of being wrong.",
    icon: GitBranch,
  },
  {
    title: "Define falsification",
    description: "Turn assumptions into testable, high-stakes claims.",
    proof: "A threshold declared before results arrive—so optimism cannot move the goalposts.",
    icon: Target,
  },
  {
    title: "Gather evidence",
    description: "Attach interviews, market sources, and buyer behavior to the exact claim they test.",
    proof: "Every signal carries source, cohort, strength, and contradiction status.",
    icon: FileSearch,
  },
  {
    title: "Run the experiment",
    description: "Launch the smallest demand test that asks your market for a meaningful commitment.",
    proof: "A live page, outreach sequence, pricing test, interview, or pilot—measured against target.",
    icon: FlaskConical,
  },
  {
    title: "Record the decision",
    description: "Choose Build, Test More, Pivot, Pause, or Stop with the reasoning intact.",
    proof: "A durable decision trail that preserves evidence and branches the next hypothesis.",
    icon: ShieldCheck,
  },
] as const;

const METHODOLOGY = [
  ["Evidence Scoring Ledger", "Behavioral proof carries more weight than opinions."],
  ["Hypothesis Falsification", "Failure thresholds are declared before the test."],
  ["Strict ICP Cohort Isolation", "Signals stay tied to the audience they represent."],
  ["Decision Provenance Audit", "Every verdict points back to its evidence."],
] as const;

export function EvidenceJourneySection() {
  const [activeStage, setActiveStage] = useState(0);
  const ActiveIcon = LOOP_STAGES[activeStage].icon;

  return (
    <section className="evidence-journey" id="problem-framing" aria-labelledby="evidence-journey-heading">
      <div className="marketing-shell">
        <div className="evidence-contrast">
          <div className="evidence-contrast-copy">
            <h2 id="evidence-journey-heading">The Builder&apos;s Trap is treating confidence like evidence.</h2>
            <p>
              An idea can sound inevitable and still fail on urgency, access, willingness to pay, or implementation reality.
              Anlyzr makes each belief survive contact with the market.
            </p>
          </div>
          <div className="evidence-contrast-signal">
            <span>48–72 Hours</span>
            <strong>to replace the first dangerous assumption with an observable signal.</strong>
            <ArrowDownRight size={28} aria-hidden="true" />
          </div>
          <div className="evidence-contrast-outcome">
            <CheckCircle2 size={28} />
            <div>
              <span>Evidence-Driven Validation</span>
              <strong>Know what changed your mind—and what should change it next.</strong>
            </div>
          </div>
        </div>

        <div className="evidence-loop" id="operating-loop">
          <div className="evidence-loop-heading">
            <h2>The 5-Step Operating Loop</h2>
            <p>One continuous system from uncertain belief to an explicit, reversible decision.</p>
          </div>

          <div className="evidence-loop-tabs" role="tablist" aria-label="The five validation stages">
            {LOOP_STAGES.map((stage, index) => (
              <button
                key={stage.title}
                type="button"
                role="tab"
                aria-selected={activeStage === index}
                aria-controls="evidence-loop-panel"
                onClick={() => setActiveStage(index)}
              >
                <span>STEP {String(index + 1).padStart(2, "0")}</span>
                <strong>{stage.title}</strong>
              </button>
            ))}
          </div>

          <div className="evidence-loop-panel" id="evidence-loop-panel" role="tabpanel" key={activeStage}>
            <div className="evidence-loop-stage-icon"><ActiveIcon size={30} /></div>
            <div>
              <span>Operating Stage {String(activeStage + 1).padStart(2, "0")} of 05</span>
              <h3>{LOOP_STAGES[activeStage].description}</h3>
            </div>
            <p>{LOOP_STAGES[activeStage].proof}</p>
          </div>
        </div>

        <div className="methodology-strip" aria-label="Validation Methodology Foundations">
          <div className="methodology-strip-intro">
            <Users size={22} />
            <strong>Ground rules for honest validation</strong>
          </div>
          {METHODOLOGY.map(([title, detail]) => (
            <div key={title}>
              <strong>{title}</strong>
              <span>{detail}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

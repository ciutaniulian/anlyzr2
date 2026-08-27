import { Check, Circle } from "lucide-react";
import { pipelineSteps } from "../../data/mockAnalyses";

export function LoadingPipeline({ activeIndex }: { activeIndex: number }) {
  return (
    <section className="pipeline" aria-label="Analysis progress">
      {pipelineSteps.map((step, index) => {
        const complete = index < activeIndex;
        const active = index === activeIndex;
        return (
          <div className={`pipeline-step ${complete ? "is-complete" : ""} ${active ? "is-active" : ""}`} key={step.id}>
            <div className="pipeline-icon">{complete ? <Check size={14} /> : <Circle size={14} />}</div>
            <div>
              <strong>{step.label}</strong>
              <p>{step.detail}</p>
            </div>
          </div>
        );
      })}
    </section>
  );
}

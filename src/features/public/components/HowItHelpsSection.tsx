import { ArrowDownRight, Gauge, Layers3 } from "lucide-react";

interface HowItHelpsSectionProps {
  valueProposition?: string;
  bullets?: string[];
  audience?: string;
  variant?: "b2b" | "consumer" | "marketplace" | "service";
}

export function HowItHelpsSection({ valueProposition, bullets = [], audience, variant = "b2b" }: HowItHelpsSectionProps) {
  const groundedBenefits = [
    bullets[0] || valueProposition || "A focused path from the current problem to a usable outcome.",
    bullets[1] || "One clear workflow designed around the audience named on this page.",
    bullets[2] || "A concrete result that can be evaluated during early access or a pilot.",
  ];
  const titles = variant === "b2b"
    ? ["Eliminate the Friction", "Automate & Streamline", "Accelerate Measurable ROI"]
    : variant === "marketplace"
      ? ["Make the Match Clear", "Build Trust Into Each Step", "Create a Useful Signal"]
      : variant === "service"
        ? ["Direct Transformation", "Done-For-You Delivery", "Guaranteed Outcome & Accountability"]
        : ["Remove the Daily Friction", "Fit the Way Life Happens", "Feel the Outcome Sooner"];

  return (
    <section className="campaign-benefits" aria-labelledby="how-it-helps-heading">
      <div className="campaign-benefits-heading">
        <h2 id="how-it-helps-heading">How it helps you {audience ? `as ${audience}` : "succeed"}</h2>
        <p>{valueProposition}</p>
      </div>

      <div className="campaign-benefits-list">
        <article>
          <ArrowDownRight size={26} />
          <div>
            <h3>{titles[0]}</h3>
            <p>{groundedBenefits[0]}</p>
          </div>
        </article>
        <article>
          <Layers3 size={26} />
          <div>
            <h3>{titles[1]}</h3>
            <p>{groundedBenefits[1]}</p>
          </div>
        </article>
        <article>
          <Gauge size={26} />
          <div>
            <h3>{titles[2]}</h3>
            <p>{groundedBenefits[2]}</p>
          </div>
        </article>
      </div>
    </section>
  );
}

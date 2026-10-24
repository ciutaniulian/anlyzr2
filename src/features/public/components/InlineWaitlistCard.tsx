import { ArrowRight, Check, Loader2, PartyPopper, Share2, ShieldCheck, Sparkles } from "lucide-react";
import { useState } from "react";
import { CelebrationBurst } from "./CelebrationBurst";

interface InlineWaitlistCardProps {
  ctaText?: string;
  action?: string;
  signupCount?: number;
  isSubmitting: boolean;
  submitted: boolean;
  submitError?: string | null;
  onSubmit: (email: string, name?: string) => void;
  projectName?: string;
  onReset?: () => void;
  variant?: "b2b" | "consumer" | "marketplace" | "service";
}

function isWaitlistAction(action: string) {
  return /waitlist|early access|notify|reserve/i.test(action);
}

export function InlineWaitlistCard({
  ctaText,
  action = "Join waitlist",
  signupCount = 0,
  isSubmitting,
  submitted,
  submitError,
  onSubmit,
  projectName,
  onReset,
  variant = "b2b",
}: InlineWaitlistCardProps) {
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [showName, setShowName] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);

  const isWaitlist = isWaitlistAction(action);
  const isService = variant === "service";
  const isMarketplace = variant === "marketplace";
  const resolvedCta = ctaText || (
    isService
      ? "Request Discovery Call"
      : isMarketplace
        ? "Join Network Waitlist"
        : isWaitlist
          ? "Reserve My Spot"
          : "Check the fit"
  );

  const priorityPosition = Math.max(1, (signupCount || 0) + 1);

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!email.trim() || isSubmitting) return;
    onSubmit(email.trim(), name.trim() || undefined);
  }

  function handleShare() {
    if (typeof window !== "undefined") {
      const url = window.location.href;
      if (navigator.clipboard) {
        navigator.clipboard.writeText(url).catch(() => {});
        setCopiedInvite(true);
        setTimeout(() => setCopiedInvite(false), 2200);
      }
    }
  }

  if (submitted) {
    return (
      <div className="campaign-signup campaign-signup--success" role="status" style={{ position: "relative", overflow: "hidden" }}>
        <CelebrationBurst durationMs={4000} />
        <div className="campaign-signup-success-icon"><Check size={28} /></div>
        
        <div className="success-priority-pill">
          <PartyPopper size={14} />
          <span>Priority Spot #{priorityPosition} Secured</span>
        </div>
        <span>Anlyzr Early Priority</span>

        <h3>{isService ? "Your discovery request is booked." : isWaitlist ? "You're on the waitlist!" : "Your request is in."}</h3>
        <p>
          Thank you for backing <strong>{projectName || "this concept"}</strong>. We’ve reserved your priority position and will reach out with early cohort access.
        </p>

        <div className="success-action-row">
          <button type="button" className="success-share-btn" onClick={handleShare}>
            {copiedInvite ? <><Check size={14} /> Link Copied!</> : <><Share2 size={14} /> Share Early Access</>}
          </button>
          {onReset && (
            <button type="button" className="success-reset-btn" onClick={onReset}>
              Use another email
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="campaign-signup" id="campaign-signup">
      <div className="campaign-signup-copy">
        <span className="campaign-signup-badge">
          <Sparkles size={13} />
          {signupCount > 0 ? `${signupCount} recorded signups` : isService ? "Private cohort booking open" : "Early validation is open"}
        </span>
        <h3>
          {isService
            ? "Reserve a Private Discovery Slot"
            : isMarketplace
              ? "Claim Early Access on the Network"
              : isWaitlist
                ? "Join the Early Access Waitlist"
                : "See if the fit is right"}
        </h3>
        <p>
          {isService
            ? "Direct consultation to evaluate if this engagement matches your business outcome."
            : isMarketplace
              ? "Join early supply and demand cohorts to receive priority placement upon rollout."
              : isWaitlist
                ? "Get product updates and an invitation when early access opens."
                : "Share a work email so the team can qualify the fit and arrange the next step."}
        </p>
      </div>

      <form onSubmit={handleSubmit} noValidate>
        {showName && (
          <label>
            Your name <span>(optional)</span>
            <input
              type="text"
              autoComplete="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Your name"
            />
          </label>
        )}
        <div className="campaign-signup-row">
          <label>
            Work email
            <input
              required
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@company.com"
              aria-label="Your work email address"
              aria-describedby={submitError ? "campaign-submit-error" : undefined}
            />
          </label>
          <button type="submit" disabled={isSubmitting || !email.trim()}>
            {isSubmitting ? <><Loader2 size={16} className="spin" /> Sending…</> : <>{resolvedCta} <ArrowRight size={16} /></>}
          </button>
        </div>
        <div className="campaign-signup-meta">
          <span><ShieldCheck size={14} /> Used only to respond to this request. Zero spam.</span>
          {!showName && <button type="button" onClick={() => setShowName(true)}>Add your name</button>}
        </div>
        {submitError && <p className="campaign-submit-error" id="campaign-submit-error" role="alert">{submitError}</p>}
      </form>
    </div>
  );
}

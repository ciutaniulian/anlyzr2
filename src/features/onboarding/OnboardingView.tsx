import { ArrowLeft, ArrowRight, Lightbulb, Loader2, Target } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import type { ProjectDraft } from "../../domain/project";

interface OnboardingViewProps {
  initialDraft?: ProjectDraft | null;
  isWorking?: boolean;
  onCreateProject: (draft: ProjectDraft) => Promise<void>;
  onNavigate: (path: string) => void;
}

const ONBOARDING_EXAMPLES = [
  {
    label: "AI invoice reconciliation",
    idea: "Automated invoice and lien waiver reconciliation for commercial construction teams",
    buyer: "Finance leads at 20–100 person construction firms",
  },
  {
    label: "SOC2 evidence automation",
    idea: "Continuous compliance evidence collection for B2B SaaS engineering teams",
    buyer: "CTOs and VPs of Engineering at Series A SaaS startups",
  },
  {
    label: "Freight audit copilot",
    idea: "Automated freight bill auditing and carrier dispute recovery for 3PL operators",
    buyer: "Operations directors at mid-market logistics companies",
  },
] as const;

function inferTargetBuyer(ideaText: string): string {
  const cleaned = ideaText.trim();
  if (!cleaned) return "Target buyers & decision makers";
  const forMatch = cleaned.match(/\bfor\s+([^.,;]+?)(?:[.,;]|$|\s+that\b|\s+who\b|\s+to\b)/i);
  if (forMatch?.[1]?.trim()) {
    const candidate = forMatch[1].trim();
    return candidate.charAt(0).toUpperCase() + candidate.slice(1);
  }
  const helpsMatch = cleaned.match(/\bhelps?\s+([^.,;]+?)\s+(?:reconcile|manage|automate|track|reduce|solve|find|build|run|audit|close|verify)/i);
  if (helpsMatch?.[1]?.trim()) {
    const candidate = helpsMatch[1].trim();
    return candidate.charAt(0).toUpperCase() + candidate.slice(1);
  }
  return "Target buyers & decision makers";
}

export function OnboardingView({ initialDraft, isWorking = false, onCreateProject, onNavigate }: OnboardingViewProps) {
  const [idea, setIdea] = useState(() => {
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
  const [buyer, setBuyer] = useState(() => {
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
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const resolvedBuyer = buyer.trim() || inferTargetBuyer(idea);

  useEffect(() => {
    if (!idea.trim() && !buyer.trim()) return;
    const timer = setTimeout(() => {
      const draft: ProjectDraft = {
        idea: idea.trim(),
        targetCustomer: buyer.trim() || inferTargetBuyer(idea),
        categoryHint: "b2b_saas",
        subjectType: "IDEA",
        primaryGoal: "VALIDATE_DEMAND",
      };
      if (typeof window !== "undefined") {
        try {
          localStorage.setItem("anlyzr_pending_draft", JSON.stringify(draft));
          sessionStorage.setItem("anlyzr_pending_draft", JSON.stringify(draft));
        } catch {
          // ignore
        }
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [idea, buyer]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!idea.trim()) {
      setError("Describe your B2B SaaS idea to start validation.");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await onCreateProject({
        idea: idea.trim(),
        targetCustomer: resolvedBuyer,
        categoryHint: "b2b_saas",
        subjectType: "IDEA",
        primaryGoal: "VALIDATE_DEMAND",
      });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not create the project.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        padding: "24px 16px",
        background:
          "radial-gradient(at 10% 12%, rgba(0, 122, 255, 0.16) 0px, transparent 48%), radial-gradient(at 90% 14%, rgba(175, 82, 222, 0.14) 0px, transparent 46%), radial-gradient(at 50% 92%, rgba(48, 209, 88, 0.12) 0px, transparent 48%), var(--bg, #eef2f9)",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 540,
          padding: "36px 32px",
          border: "1px solid var(--line, rgba(0, 0, 0, 0.08))",
          borderRadius: 20,
          background: "rgba(255, 255, 255, 0.82)",
          backdropFilter: "blur(24px) saturate(180%)",
          WebkitBackdropFilter: "blur(24px) saturate(180%)",
          boxShadow: "0 20px 48px rgba(0, 0, 0, 0.06), inset 0 1px 1px rgba(255, 255, 255, 0.85)",
        }}
      >
        <div style={{ marginBottom: 16 }}>
          <button
            type="button"
            onClick={() => onNavigate("/")}
            style={{
              background: "none",
              border: 0,
              color: "var(--muted, #86868b)",
              fontSize: 13,
              cursor: "pointer",
              padding: 0,
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <ArrowLeft size={14} /> Back to Anlyzr
          </button>
        </div>

        <div style={{ textAlign: "center", marginBottom: 28 }}>
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: 12,
              background: "var(--accent-soft, rgba(0, 113, 227, 0.1))",
              display: "grid",
              placeItems: "center",
              margin: "0 auto 14px",
              color: "var(--accent, #0071e3)",
            }}
          >
            <Lightbulb size={24} />
          </div>
          <h1
            style={{
              fontSize: 26,
              fontWeight: 700,
              letterSpacing: "-0.025em",
              color: "var(--ink, #1d1d1f)",
              margin: "0 0 8px",
            }}
          >
            Validate your B2B SaaS idea before building
          </h1>
          <p style={{ color: "var(--muted, #6e6e73)", lineHeight: 1.5, margin: 0, fontSize: 14.5 }}>
            Anlyzr shows what supports your startup belief, what is only an assumption, and the smallest test that can change your decision.
          </p>
        </div>
        <form onSubmit={submit} className="form-grid">
          <label>
            <span>What would the software help a business do?</span>
            <textarea
              required
              rows={3}
              value={idea}
              onChange={(event) => setIdea(event.target.value)}
              placeholder="A tool that helps finance teams reconcile invoices..."
            />
          </label>

          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center" }}>
            <span style={{ fontSize: 11.5, color: "var(--muted, #6e6e73)" }}>Examples:</span>
            {ONBOARDING_EXAMPLES.map((example) => (
              <button
                key={example.label}
                type="button"
                onClick={() => {
                  setIdea(example.idea);
                  setBuyer(example.buyer);
                }}
                style={{
                  fontSize: 11.5,
                  padding: "4px 10px",
                  borderRadius: 980,
                  border: "1px solid var(--line, rgba(0, 0, 0, 0.1))",
                  background: "rgba(255, 255, 255, 0.7)",
                  color: "var(--ink, #1d1d1f)",
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 4,
                }}
              >
                <Lightbulb size={11} style={{ color: "var(--accent, #0071e3)" }} /> {example.label}
              </button>
            ))}
          </div>

          <details open={Boolean(buyer)} style={{ border: "1px solid var(--line, rgba(0, 0, 0, 0.08))", borderRadius: 12, padding: "10px 12px", background: "rgba(255, 255, 255, 0.5)" }}>
            <summary style={{ cursor: "pointer", fontSize: 12.5, fontWeight: 600, color: "var(--accent, #0071e3)", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <span>+ Specify target buyer (auto-detected)</span>
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  padding: "2px 8px",
                  borderRadius: 980,
                  background: "var(--accent-soft, rgba(0, 113, 227, 0.1))",
                  color: "var(--accent, #0071e3)",
                }}
              >
                Buyer: {resolvedBuyer}
              </span>
            </summary>
            <label style={{ display: "grid", gap: 6, marginTop: 10 }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <Target size={15} /> Which buyer would you ask first?
              </span>
              <input
                value={buyer}
                onChange={(event) => setBuyer(event.target.value)}
                placeholder="Finance leads at 20–100 person logistics companies (optional)"
              />
            </label>
          </details>
          <p style={{ color: "var(--muted, #6e6e73)", fontSize: 12.5, margin: 0 }}>
            Next: review one riskiest hypothesis and a small buyer test. Suggestions start as assumptions, never as proof.
          </p>
          {error && <p role="alert" style={{ color: "var(--bad, #ff3b30)", margin: 0 }}>{error}</p>}
          <button
            className="primary-action apple-btn-primary"
            type="submit"
            disabled={isWorking || submitting}
            style={{
              justifyContent: "center",
              borderRadius: 980,
              minHeight: 44,
              padding: "0 24px",
              background: "#0071e3",
              color: "#ffffff",
              border: 0,
              boxShadow: "0 4px 14px rgba(0, 113, 227, 0.22)",
              fontWeight: 600,
              fontSize: 15,
            }}
          >
            {isWorking || submitting ? <Loader2 className="spin" size={16} /> : <ArrowRight size={16} />} Review the riskiest hypothesis
          </button>
          <button
            type="button"
            onClick={() => onNavigate("/")}
            style={{
              background: "none",
              border: 0,
              color: "var(--muted, #86868b)",
              cursor: "pointer",
              fontSize: 13.5,
              padding: "8px 0",
            }}
          >
            Open existing projects
          </button>
        </form>
      </div>
    </div>
  );
}

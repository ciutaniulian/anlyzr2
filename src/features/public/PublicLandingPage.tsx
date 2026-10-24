import React, { useState } from "react";
import { ArrowRight, Sparkles } from "lucide-react";
import type { BusinessProject, ProjectDraft } from "../../domain/project";
import "./components/publicStyles.css";
import "./components/landingCinematic.css";
import { PublicNav } from "./components/PublicNav";
import { HeroIdeaTeaser } from "./components/HeroIdeaTeaser";
import { EvidenceJourneySection } from "./components/EvidenceJourneySection";
import { InteractiveWorkspaceSimulator } from "./components/InteractiveWorkspaceSimulator";
import { EvidenceVsAiSection } from "./components/EvidenceVsAiSection";
import { ValidationMethodsSection } from "./components/ValidationMethodsSection";
import { PricingSection } from "./components/PricingSection";
import { PublicFooter } from "./components/PublicFooter";

export interface PublicLandingPageProps {
  isAuthenticated: boolean;
  onNavigate: (path: string) => void;
  pendingDraft?: ProjectDraft | null;
  onPendingDraftSubmit?: (draft: ProjectDraft) => void;
  onCreateProject?: (draft: ProjectDraft) => Promise<unknown>;
  onBeginCheckout?: (tier: import("../../domain/subscription").SubscriptionTier, interval?: "monthly" | "yearly") => Promise<unknown>;
}

export const PublicLandingPage: React.FC<PublicLandingPageProps> = ({
  isAuthenticated,
  onNavigate,
  pendingDraft,
  onPendingDraftSubmit,
  onCreateProject,
  onBeginCheckout,
}) => {
  const [createError, setCreateError] = useState<string | null>(null);

  async function handleContinueFromHero(_project: BusinessProject, draft: ProjectDraft) {
    if (isAuthenticated) {
      try {
        setCreateError(null);
        if (!onCreateProject) throw new Error("Project creation is unavailable.");
        await onCreateProject(draft);
      } catch (error) {
        setCreateError(error instanceof Error ? error.message : "Could not create project.");
      }
    } else {
      onPendingDraftSubmit?.(draft);
      onNavigate("/register");
    }
  }

  function handleStartFreeCTA() {
    if (isAuthenticated) {
      onNavigate("/projects");
    } else {
      onNavigate(pendingDraft ? "/register" : "/onboarding");
    }
  }

  function handleSelectPricingPlan(tier: import("../../domain/subscription").SubscriptionTier) {
    if (tier === "free") {
      if (isAuthenticated) {
        onNavigate("/projects");
      } else {
        onNavigate("/register");
      }
      return;
    }

    if (isAuthenticated) {
      if (onBeginCheckout) {
        void onBeginCheckout(tier).then((res) => {
          const checkoutRes = res as { checkoutUrl?: string } | undefined;
          if (
            checkoutRes?.checkoutUrl &&
            (checkoutRes.checkoutUrl.startsWith("https://checkout.stripe.com") ||
              (checkoutRes.checkoutUrl.startsWith("http") && !checkoutRes.checkoutUrl.includes("mock")))
          ) {
            if (typeof window !== "undefined") {
              window.location.assign(checkoutRes.checkoutUrl);
              return;
            }
          }
          onNavigate(`/settings?upgrade=${tier}`);
        }).catch(() => {
          onNavigate(`/settings?upgrade=${tier}`);
        });
      } else {
        onNavigate(`/settings?upgrade=${tier}`);
      }
    } else {
      if (typeof window !== "undefined") {
        try {
          sessionStorage.setItem("anlyzr_intended_plan", tier);
        } catch {
          // ignore
        }
      }
      onNavigate(`/register?plan=${tier}&returnTo=/settings?upgrade=${tier}`);
    }
  }

  return (
    <div className="public-landing-container">
      {/* Top Floating Glass Header */}
      <PublicNav
        isAuthenticated={isAuthenticated}
        onNavigate={onNavigate}
        onCtaClick={handleStartFreeCTA}
      />

      {/* Main Landmark */}
      <main id="main-content">
        {/* Section (a): Hero with Value Prop & Interactive Idea Input Teaser */}
        <HeroIdeaTeaser
          initialDraft={pendingDraft}
          onDraftSubmit={onPendingDraftSubmit}
          onContinue={handleContinueFromHero}
        />
        {createError && <p role="alert" className="marketing-shell">{createError}</p>}

        {/* The product mechanism: problem contrast, five-step loop, and methodology */}
        <EvidenceJourneySection />

        {/* Section (e): Live Interactive Project Workspace Simulator */}
        <InteractiveWorkspaceSimulator onLaunchWorkspace={handleStartFreeCTA} />

        {/* Validation Channels & Integrated Tooling */}
        <ValidationMethodsSection />

        {/* Section (f): Evidence vs. AI Opinions Distinction */}
        <EvidenceVsAiSection />

        {/* Clear, honest pricing */}
        <PricingSection onSelectPlan={handleSelectPricingPlan} />

        {/* Final High-Conversion Action Banner */}
        <section
          style={{
            padding: "88px 24px",
            textAlign: "center",
            maxWidth: "800px",
            margin: "0 auto",
          }}
          aria-labelledby="final-cta-heading"
        >
          <div
            className="apple-glass-card"
            style={{
              padding: "48px 32px",
              background: "rgba(255, 255, 255, 0.92)",
              boxShadow: "0 20px 56px rgba(0, 113, 227, 0.12), 0 0 0 1px rgba(0, 113, 227, 0.15)",
              border: "1px solid rgba(0, 113, 227, 0.25)",
            }}
          >
            <span className="apple-pill-badge apple-pill-blue" style={{ marginBottom: "16px" }}>
              <Sparkles size={13} /> Zero Risk Early Access
            </span>
            <h2
              id="final-cta-heading"
              style={{
                fontSize: "clamp(28px, 4vw, 42px)",
                fontWeight: 800,
                color: "#1d1d1f",
                letterSpacing: "-0.025em",
                margin: "0 0 16px 0",
              }}
            >
              Have an idea you're not sure is worth building?
            </h2>
            <p
              style={{
                fontSize: "16.5px",
                color: "#6e6e73",
                maxWidth: "600px",
                margin: "0 auto 32px auto",
                lineHeight: 1.5,
              }}
            >
              Turn assumptions into logged customer evidence. Get an objective, mathematical
              validation verdict before spending months writing code.
            </p>

            <div style={{ display: "flex", justifyContent: "center", gap: "12px", flexWrap: "wrap" }}>
              <button
                type="button"
                onClick={handleStartFreeCTA}
                className="apple-btn-primary"
                style={{
                  minHeight: "48px",
                  padding: "0 32px",
                  fontSize: "16px",
                  boxShadow: "0 6px 24px rgba(0, 113, 227, 0.32)",
                }}
              >
                <span>Launch Your Free Workspace</span>
                <ArrowRight size={18} />
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <PublicFooter onNavigate={onNavigate} />
    </div>
  );
};

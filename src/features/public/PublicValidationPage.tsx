import { ArrowRight, Check, Loader2, RefreshCw, ShieldCheck, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Modal } from "../../components/ui/Modal";
import type {
  IPublicValidationService,
  PublicCtaSubmissionPayload,
  PublicValidationPageDto,
} from "../../services/contracts";
import { activePublicValidationService } from "../../services/serviceFactory";
import { resolveAudienceLabel } from "../../domain/audience";
import { AnlyzrSignatureBadge } from "./components/AnlyzrSignatureBadge";
import { CampaignOutcomeFilm } from "./components/CampaignOutcomeFilm";
import { HowItHelpsSection } from "./components/HowItHelpsSection";
import { InlineWaitlistCard } from "./components/InlineWaitlistCard";
import { InteractiveProductMockup } from "./components/InteractiveProductMockup";
import { LandingPageContextModal } from "../validation/components/LandingPageContextModal";
import "./components/publicStyles.css";
import "./components/landingCinematic.css";

interface PublicValidationPageProps {
  slug?: string;
  domain?: string;
  service?: IPublicValidationService;
  isPreview?: boolean;
  onNavigate: (path: string) => void;
}

export type CampaignVariant = "b2b" | "consumer" | "marketplace" | "service";

function resolveCampaignVariant(data: PublicValidationPageDto): CampaignVariant {
  const category = data.category;
  const audienceText = `${data.page.audience ?? ""} ${data.targetCustomer ?? ""}`.toLowerCase();
  const ctaText = (data.page.cta || "").toLowerCase();
  const copyText = `${data.page.headline ?? ""} ${data.page.valueProposition ?? ""} ${data.page.hypothesis ?? ""}`.toLowerCase();

  // 1. Service: outcome, transformation, booking/waitlist
  if (category === "b2b_service" || category === "local_business") return "service";
  if (/book discovery|discovery call|consult|retainer|advisory|agency|done-for-you|coaching|clinical/i.test(ctaText)) {
    return "service";
  }
  if (/agency|consultant|practice|studio|counsel|accountant|advisory/i.test(audienceText) &&
      /retainer|audit|done-for-you|service|transformation|deliverable/i.test(copyText)) {
    return "service";
  }

  // 2. Marketplace: supply/demand, local trust
  if (category === "marketplace") return "marketplace";
  if (/marketplace|network|directory|two-sided|buyers and sellers|supply and demand/i.test(copyText)) {
    return "marketplace";
  }

  // 3. B2B: product workflow, ROI, proof
  if (category?.startsWith("b2b_") || category === "developer_tool") return "b2b";
  if (/request pilot|pilot|soc2|workflow|integration|enterprise|saas|api/i.test(ctaText)) return "b2b";
  if (/director|manager|controller|engineer|contractor|enterprise|company|companies|operations|finance|developer|firm/i.test(audienceText)) {
    return "b2b";
  }

  // 4. Consumer: lifestyle/use-case, social proof
  return "consumer";
}

function LoadingPage() {
  return (
    <div className="public-validation-container campaign-state-page">
      <Loader2 className="spin" size={28} />
      <p>Loading validation page…</p>
    </div>
  );
}

export function PublicValidationPage({
  slug,
  domain,
  service = activePublicValidationService,
  isPreview,
  onNavigate,
}: PublicValidationPageProps) {
  const [data, setData] = useState<PublicValidationPageDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [submittedVia, setSubmittedVia] = useState<"modal" | "inline" | null>(null);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitErrorSource, setSubmitErrorSource] = useState<"modal" | "inline" | null>(null);
  const [isContextModalOpen, setIsContextModalOpen] = useState(false);
  const trackedTargetRef = useRef<string | null>(null);

  const effectiveKey = domain ? `domain:${domain}` : (slug ? `slug:${slug}` : "");

  const isPreviewMode =
    isPreview ?? (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("preview") === "true");

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    setLoadFailed(false);
    setData(null);
    setSubmittedVia(null);
    setSubmitError(null);
    setSubmitErrorSource(null);
    trackedTargetRef.current = null;

    const requestPromise = domain
      ? service.resolveCustomDomain(domain)
      : (slug ? service.getPage(slug) : Promise.resolve(null));

    requestPromise
      .then((result) => {
        if (!cancelled) {
          setData(result);
          setIsLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setData(null);
          setLoadFailed(true);
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [domain, service, slug]);

  useEffect(() => {
    if (!data || isPreviewMode || trackedTargetRef.current === effectiveKey) return;
    trackedTargetRef.current = effectiveKey;
    if (domain) {
      void service.recordCustomDomainPageView(domain);
    } else if (slug) {
      void service.recordPageView(slug);
    }
  }, [data, domain, effectiveKey, isPreviewMode, service, slug]);

  if (isLoading) return <LoadingPage />;

  if (!data) {
    return (
      <div className="public-validation-container campaign-state-page">
        <div className="campaign-state-card">
          {loadFailed ? <RefreshCw size={28} /> : <ShieldCheck size={28} />}
          <h1>{loadFailed ? "This page could not be loaded" : "Validation page not found"}</h1>
          <p>
            {loadFailed
              ? "The connection failed before the page was available. Refresh to try again."
              : (domain ? (
                  <>The domain <code>{domain}</code> is not connected to an active Anlyzr landing page.</>
                ) : (
                  <>The validation URL <code>/v/{slug}</code> is not currently published.</>
                ))}
          </p>
          {loadFailed ? (
            <button type="button" onClick={() => window.location.reload()}>Try again</button>
          ) : (
            <button type="button" onClick={() => onNavigate("/landing")}>Visit Anlyzr</button>
          )}
        </div>
      </div>
    );
  }

  const page = data.page;
  const variant = resolveCampaignVariant(data);

  function scrollToTop() {
    const reducedMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" });
  }

  async function submit(payload: PublicCtaSubmissionPayload, source: "modal" | "inline") {
    if (!payload.email?.trim() || isSubmitting) return;
    setIsSubmitting(true);
    setSubmitError(null);
    setSubmitErrorSource(null);
    try {
      if (domain) {
        await service.submitCustomDomainCta(domain, payload);
      } else if (slug) {
        await service.submitCta(slug, payload);
      }
      setSubmittedVia(source);
    } catch {
      setSubmitError("We couldn’t send your request. Check your connection and try again.");
      setSubmitErrorSource(source);
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleModalSubmit(event: React.FormEvent) {
    event.preventDefault();
    await submit({
      email: email.trim(),
      name: name.trim() || undefined,
      action: page.cta,
    }, "modal");
  }

  return (
    <div className={`public-validation-container campaign-page campaign-page--${variant}`}>
      {/* Ambient glowing spotlight background layer */}
      <div className="campaign-ambient-spotlight" aria-hidden="true" />

      {isPreviewMode && (
        <aside className="campaign-preview-bar" aria-label="Owner preview notice">
          <span><i /> <strong>Anlyzr Public Validation Preview</strong> · visitor tracking is paused</span>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
            <span>{page.visitorCount || 0} visitors · {page.signupCount || 0} responses</span>
            <button
              type="button"
              onClick={() => setIsContextModalOpen(true)}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "5px",
                background: "linear-gradient(135deg, #1769e8 0%, #16a34a 100%)",
                color: "#ffffff",
                border: "none",
                fontWeight: 700,
                padding: "4px 10px",
                borderRadius: "6px",
                cursor: "pointer",
                fontSize: "11px",
              }}
            >
              <Sparkles size={12} />
              Dictate Look (Context Window)
            </button>
            <button type="button" onClick={() => onNavigate("/projects")}>Open workspace <ArrowRight size={14} /></button>
          </div>
        </aside>
      )}

      {data.synthetic && (
        <div className="campaign-synthetic-notice" role="note">
          Demonstration content · market claims on this page have not been independently verified.
        </div>
      )}

      <header className="campaign-nav">
        <button type="button" className="campaign-brand" onClick={scrollToTop}>
          <span>{data.projectName.slice(0, 1).toUpperCase()}</span>
          <strong>{data.projectName}</strong>
        </button>
        <div className="campaign-nav-actions">
          <button type="button" onClick={() => { setSubmitError(null); setSubmitErrorSource(null); setIsModalOpen(true); }}>Get started</button>
        </div>
      </header>

      <main>
        <section className="campaign-hero" aria-labelledby="campaign-heading">
          <div className="campaign-shell campaign-hero-grid">
            <div className="campaign-hero-copy">
              <div className="campaign-audience">For {resolveAudienceLabel({ audience: page.audience, targetCustomer: data.targetCustomer })}</div>
              <h1 id="campaign-heading">{page.headline}</h1>
              <p>{page.subheadline}</p>
              <div className="campaign-hero-actions">
                <button type="button" className="campaign-primary-action" onClick={() => { setSubmitError(null); setSubmitErrorSource(null); setIsModalOpen(true); }}>
                  {page.cta} <ArrowRight size={17} />
                </button>
                {page.pricingSignal && <span className="campaign-pricing-pill">{page.pricingSignal}</span>}
              </div>
              <div className="campaign-signature-row">
                <AnlyzrSignatureBadge projectName={data.projectName} />
                <span>A validation page designed to measure real interest.</span>
              </div>
            </div>
            <CampaignOutcomeFilm page={page} variant={variant} />
          </div>
        </section>

        {page.trustElements.length > 0 && (
          <section className="campaign-trust-rail" aria-label="Product commitments">
            <div className="campaign-shell">
              {page.trustElements.map((item) => <span key={item}><Check size={15} /> {item}</span>)}
            </div>
          </section>
        )}

        <div className="campaign-shell">
          {/* Interactive Category-Specific Product Showcase */}
          <section className="campaign-interactive-showcase" aria-label="Interactive Product Preview">
            <InteractiveProductMockup
              variant={variant}
              projectName={data.projectName}
              headline={page.headline}
              valueProposition={page.valueProposition}
              pricingSignal={page.pricingSignal}
              category={data.category}
            />
          </section>

          <HowItHelpsSection
            valueProposition={page.valueProposition}
            bullets={page.valuePropBullets}
            audience={resolveAudienceLabel({ audience: page.audience, targetCustomer: data.targetCustomer })}
            variant={variant}
          />

          <section className="campaign-proof-question" aria-labelledby="campaign-proof-heading">
            <div>
              <h2 id="campaign-proof-heading">This page is testing one thing.</h2>
              <p>{page.hypothesis}</p>
            </div>
            <div>
              <span>What counts as a signal</span>
              <strong>{page.successCriteria || `A qualified response from ${resolveAudienceLabel({ audience: page.audience, targetCustomer: data.targetCustomer })}.`}</strong>
              {page.trustDisclaimerText && <p>{page.trustDisclaimerText}</p>}
            </div>
          </section>

          <InlineWaitlistCard
            action={page.cta}
            signupCount={page.signupCount || 0}
            isSubmitting={isSubmitting}
            submitted={submittedVia === "inline"}
            submitError={!isModalOpen && submitErrorSource === "inline" ? submitError : null}
            onSubmit={(submittedEmail, submittedName) => submit({
              email: submittedEmail,
              name: submittedName,
              action: page.cta,
            }, "inline")}
            projectName={data.projectName}
            onReset={() => {
              setSubmittedVia(null);
              setSubmitError(null);
              setSubmitErrorSource(null);
            }}
            variant={variant}
          />
        </div>
      </main>

      <footer className="campaign-footer">
        <span>{data.projectName}</span>
        <span>Validation infrastructure by Anlyzr · evidence over instinct</span>
      </footer>

      <Modal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setSubmittedVia(null);
          setSubmitError(null);
          setSubmitErrorSource(null);
        }}
        maxWidth="460px"
        hideHeader
        ariaLabel={`${page.cta} form`}
      >
        {submittedVia === "modal" ? (
          <div className="campaign-modal-success" role="status">
            <div><Check size={27} /></div>
            <h2>You&apos;re on the list!</h2>
            <p>Thanks for your interest in <strong>{data.projectName}</strong>. The team can now follow up with the next step.</p>
            <button type="button" onClick={() => setIsModalOpen(false)}>Done</button>
          </div>
        ) : (
          <div className="campaign-modal-form">
            <h2>{page.cta}</h2>
            <p>Tell the team where to send the next step. No account is required.</p>
            <form onSubmit={handleModalSubmit}>
              <label>
                Name <span>(optional)</span>
                <input type="text" autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Jane Doe" />
              </label>
              <label>
                Work email
                <input
                  required
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="jane@company.com"
                  aria-label="Your work email address"
                  aria-describedby={submitError ? "campaign-modal-error" : undefined}
                />
              </label>
              <div className="campaign-modal-actions">
                <button type="button" onClick={() => setIsModalOpen(false)}>Cancel</button>
                <button type="submit" disabled={isSubmitting || !email.trim()}>
                  {isSubmitting ? <><Loader2 size={15} className="spin" /> Sending…</> : "Confirm"}
                </button>
              </div>
              {submitError && submitErrorSource === "modal" && (
                <p className="campaign-submit-error" id="campaign-modal-error" role="alert">{submitError}</p>
              )}
            </form>
          </div>
        )}
      </Modal>

      {/* Dynamic Visual Archetype Customization Modal */}
      {isPreviewMode && data && (
        <LandingPageContextModal
          isOpen={isContextModalOpen}
          onClose={() => setIsContextModalOpen(false)}
          projectName={data.projectName}
          targetCustomer={data.targetCustomer}
          currentHypothesis={page.hypothesis}
          initialHeadline={page.headline}
          initialSubheadline={page.subheadline}
          initialAudience={page.audience}
          initialValueProposition={page.valueProposition}
          initialValuePropBullets={page.valuePropBullets}
          initialCta={page.cta}
          initialPricingSignal={page.pricingSignal}
          initialVariant={variant}
          onApply={(customized) => {
            setData((prev) => {
              if (!prev) return prev;
              return {
                ...prev,
                page: {
                  ...prev.page,
                  headline: customized.headline,
                  subheadline: customized.subheadline,
                  audience: customized.audience,
                  valueProposition: customized.valueProposition,
                  valuePropBullets: customized.valuePropBullets,
                  cta: customized.cta,
                  trustElements: customized.trustElements,
                  pricingSignal: customized.pricingSignal,
                },
              };
            });
            setIsContextModalOpen(false);
          }}
        />
      )}
    </div>
  );
}

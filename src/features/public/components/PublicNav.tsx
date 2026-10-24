import { ArrowRight, Menu, X } from "lucide-react";
import { useEffect, useState } from "react";

interface PublicNavProps {
  isAuthenticated: boolean;
  onNavigate: (path: string) => void;
  onCtaClick?: () => void;
}

const NAV_ITEMS = [
  ["Method", "operating-loop"],
  ["Live product", "product-preview"],
  ["Evidence firewall", "evidence-vs-ai"],
  ["Pricing", "pricing"],
] as const;

export function PublicNav({ isAuthenticated, onNavigate, onCtaClick }: PublicNavProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [mobileMenuOpen]);

  function scrollToSection(id: string) {
    setMobileMenuOpen(false);
    const reducedMotion = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.getElementById(id)?.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth" });
  }

  function scrollToTop() {
    const reducedMotion = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" });
  }

  function start() {
    setMobileMenuOpen(false);
    if (isAuthenticated) onNavigate("/projects");
    else if (onCtaClick) onCtaClick();
    else onNavigate("/onboarding");
  }

  return (
    <>
      <a href="#main-content" className="skip-nav-link">Skip to main content</a>
      <header className="marketing-nav" role="banner">
        <div className="marketing-shell marketing-nav-inner">
          <button type="button" className="marketing-brand" onClick={scrollToTop} aria-label="Back to the top of the Anlyzr landing page">
            <span>A</span>
            <div><strong>Anlyzr</strong><small>Validation OS</small></div>
          </button>

          <nav className="marketing-nav-links" aria-label="Primary navigation">
            {NAV_ITEMS.map(([label, id]) => <button type="button" key={id} onClick={() => scrollToSection(id)}>{label}</button>)}
          </nav>

          <div className="marketing-nav-actions">
            {isAuthenticated ? (
              <button type="button" className="marketing-nav-primary" onClick={() => onNavigate("/projects")}>Open Workspace <ArrowRight size={15} /></button>
            ) : (
              <>
                <button type="button" className="marketing-sign-in" onClick={() => onNavigate("/login")}>Sign in</button>
                <button type="button" className="marketing-nav-primary" onClick={start}>
                  <span className="marketing-nav-full-label">Start Validating Free</span>
                  <span className="marketing-nav-short-label">Start Free</span>
                  <ArrowRight size={15} />
                </button>
              </>
            )}
            <button
              type="button"
              className="marketing-menu-toggle"
              onClick={() => setMobileMenuOpen((open) => !open)}
              aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
              aria-expanded={mobileMenuOpen}
              aria-controls="marketing-mobile-menu"
            >
              {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <nav className="marketing-mobile-menu" id="marketing-mobile-menu" aria-label="Mobile navigation">
            {NAV_ITEMS.map(([label, id]) => <button type="button" key={id} onClick={() => scrollToSection(id)}>{label}</button>)}
            {!isAuthenticated && <button type="button" onClick={() => onNavigate("/login")}>Sign in</button>}
            <button type="button" className="marketing-mobile-start" onClick={start}>{isAuthenticated ? "Open Workspace" : "Start Validating Free"}</button>
          </nav>
        )}
      </header>
    </>
  );
}

import {
  ArrowRight,
  CheckCircle2,
  FileCheck2,
  Flame,
  Layers,
  Lightbulb,
  MessageSquareText,
  MousePointerClick,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
  Users,
  Zap,
  Loader2,
} from "lucide-react";
import React, { useState } from "react";
import type { BusinessProject, ProjectDraft } from "../../domain/project";
import { createMockProject } from "../../mocks/mockProjects";

export interface PublicLandingPageProps {
  isAuthenticated: boolean;
  onNavigate: (path: string) => void;
  pendingDraft?: ProjectDraft | null;
  onPendingDraftSubmit?: (draft: ProjectDraft) => void;
}

export function PublicLandingPage({
  isAuthenticated,
  onNavigate,
  pendingDraft,
  onPendingDraftSubmit,
}: PublicLandingPageProps) {
  const [ideaText, setIdeaText] = useState(pendingDraft?.idea || "");
  const [targetCustomer, setTargetCustomer] = useState(pendingDraft?.targetCustomer || "");
  const [category, setCategory] = useState(pendingDraft?.categoryHint || "b2b_saas");
  const [previewProject, setPreviewProject] = useState<BusinessProject | null>(() => {
    if (pendingDraft?.idea) {
      return createMockProject(pendingDraft);
    }
    return null;
  });
  const [isGenerating, setIsGenerating] = useState(false);

  function handleStartValidating(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (!ideaText.trim()) return;

    setIsGenerating(true);
    const draft: ProjectDraft = {
      idea: ideaText.trim(),
      targetCustomer: targetCustomer.trim() || "Target Market / Early Adopters",
      categoryHint: category,
    };

    onPendingDraftSubmit?.(draft);
    const mockProj = createMockProject(draft);
    setPreviewProject(mockProj);
    setIsGenerating(false);
  }

  function handleContinueValidation() {
    if (isAuthenticated) {
      onNavigate("/projects");
    } else {
      onNavigate("/register");
    }
  }

  function handleSignIn() {
    onNavigate("/login");
  }

  function handleOpenWorkspace() {
    onNavigate("/projects");
  }

  function scrollToSection(id: string) {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth" });
    }
  }

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "var(--bg, #f5f5f7)",
        color: "var(--ink, #1d1d1f)",
        fontFamily:
          "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'SF Pro Text', 'Segoe UI', Roboto, sans-serif",
        display: "flex",
        flexDirection: "column",
        overflowX: "hidden",
      }}
    >
      {/* Top Header / Navigation */}
      <header
        style={{
          position: "sticky",
          top: 0,
          zIndex: 100,
          background: "rgba(255, 255, 255, 0.82)",
          backdropFilter: "blur(20px)",
          WebkitBackdropFilter: "blur(20px)",
          borderBottom: "1px solid var(--line, rgba(0,0,0,0.08))",
        }}
      >
        <div
          style={{
            maxWidth: "1140px",
            margin: "0 auto",
            padding: "0 24px",
            height: "64px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          {/* Logo */}
          <button
            type="button"
            onClick={() => onNavigate("/")}
            style={{
              background: "none",
              border: "none",
              display: "flex",
              alignItems: "center",
              gap: "10px",
              cursor: "pointer",
              padding: 0,
            }}
          >
            <div
              style={{
                width: "32px",
                height: "32px",
                borderRadius: "9px",
                background: "var(--accent, #0071e3)",
                color: "#ffffff",
                display: "grid",
                placeItems: "center",
                fontWeight: 800,
                fontSize: "16px",
              }}
            >
              A
            </div>
            <span style={{ fontSize: "19px", fontWeight: 800, letterSpacing: "-0.4px", color: "var(--ink)" }}>
              Analyzr
            </span>
          </button>

          {/* Navigation Links */}
          <nav
            style={{
              display: "flex",
              alignItems: "center",
              gap: "28px",
              fontSize: "13.5px",
              fontWeight: 500,
              color: "var(--muted, #6e6e73)",
            }}
            aria-label="Main navigation"
          >
            <button
              type="button"
              onClick={() => scrollToSection("workflow")}
              style={{ background: "none", border: "none", color: "inherit", cursor: "pointer", fontSize: "inherit", padding: 0 }}
            >
              How it works
            </button>
            <button
              type="button"
              onClick={() => scrollToSection("preview")}
              style={{ background: "none", border: "none", color: "inherit", cursor: "pointer", fontSize: "inherit", padding: 0 }}
            >
              Validation Loop
            </button>
            <button
              type="button"
              onClick={() => scrollToSection("methods")}
              style={{ background: "none", border: "none", color: "inherit", cursor: "pointer", fontSize: "inherit", padding: 0 }}
            >
              Validation Methods
            </button>
            <button
              type="button"
              onClick={() => scrollToSection("pricing")}
              style={{ background: "none", border: "none", color: "inherit", cursor: "pointer", fontSize: "inherit", padding: 0 }}
            >
              Pricing
            </button>
          </nav>

          {/* Header Action Buttons */}
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            {isAuthenticated ? (
              <button
                type="button"
                onClick={handleOpenWorkspace}
                className="primary-action"
                style={{
                  padding: "8px 18px",
                  borderRadius: "980px",
                  fontSize: "13px",
                  fontWeight: 600,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                }}
              >
                Open workspace <ArrowRight size={14} />
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleSignIn}
                  style={{
                    background: "none",
                    border: "none",
                    color: "var(--ink, #1d1d1f)",
                    fontSize: "13.5px",
                    fontWeight: 600,
                    cursor: "pointer",
                    padding: "8px 14px",
                  }}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  onClick={handleStartValidating}
                  className="primary-action"
                  style={{
                    padding: "8px 18px",
                    borderRadius: "980px",
                    fontSize: "13px",
                    fontWeight: 600,
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                  }}
                >
                  Start validating <ArrowRight size={14} />
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main style={{ flex: 1 }}>
        {/* HERO SECTION */}
        <section
          style={{
            padding: "80px 24px 72px 24px",
            textAlign: "center",
            maxWidth: "920px",
            margin: "0 auto",
          }}
        >
          {/* Eyebrow Pill */}
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              padding: "6px 16px",
              borderRadius: "980px",
              background: "var(--accent-soft, rgba(0, 113, 227, 0.08))",
              color: "var(--accent, #0071e3)",
              fontSize: "13px",
              fontWeight: 600,
              marginBottom: "24px",
              border: "1px solid rgba(0, 113, 227, 0.15)",
            }}
          >
            <ShieldCheck size={14} />
            <span>Structured Business Idea Validation OS</span>
          </div>

          {/* Main Headline */}
          <h1
            style={{
              fontSize: "clamp(32px, 5vw, 52px)",
              fontWeight: 800,
              lineHeight: 1.12,
              letterSpacing: "-1.2px",
              margin: "0 0 16px 0",
              color: "var(--ink, #1d1d1f)",
            }}
          >
            What business idea do you want to validate?
          </h1>

          <p
            style={{
              fontSize: "clamp(16px, 2vw, 19px)",
              lineHeight: 1.45,
              color: "var(--muted, #6e6e73)",
              margin: "0 auto 32px auto",
              maxWidth: "700px",
              fontWeight: 400,
            }}
          >
            Describe your business concept below. Analyzr will immediately synthesize your primary hypothesis, riskiest assumption, and recommended validation path.
          </p>

          {/* Central Context Window / Input Box (Lovable / Amboras Entrance) */}
          <form
            onSubmit={handleStartValidating}
            style={{
              width: "100%",
              maxWidth: "680px",
              margin: "0 auto",
              background: "rgba(255, 255, 255, 0.95)",
              backdropFilter: "blur(20px)",
              WebkitBackdropFilter: "blur(20px)",
              border: "1px solid rgba(255, 255, 255, 0.8)",
              borderRadius: "16px",
              padding: "18px 20px",
              boxShadow: "0 20px 40px rgba(31, 94, 255, 0.08), 0 1px 3px rgba(0,0,0,0.05)",
              display: "flex",
              flexDirection: "column",
              gap: "12px",
              textAlign: "left",
            }}
          >
            <label style={{ display: "flex", flexDirection: "column", gap: "6px", width: "100%" }}>
              <span style={{ fontSize: "12px", fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.5px" }}>
                Describe the business idea
              </span>
              <textarea
                required
                rows={2}
                value={ideaText}
                onChange={(e) => setIdeaText(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                    e.preventDefault();
                    handleStartValidating();
                  }
                }}
                placeholder="e.g. AI-powered automated invoice reconciliation for mid-market logistics companies..."
                style={{
                  width: "100%",
                  background: "transparent",
                  border: "none",
                  outline: "none",
                  fontSize: "15px",
                  color: "var(--ink)",
                  resize: "none",
                  lineHeight: 1.5,
                  fontFamily: "inherit",
                }}
              />
            </label>

            {/* Context Window Bottom Toolbar */}
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                paddingTop: "10px",
                borderTop: "1px solid var(--line, rgba(0,0,0,0.06))",
                flexWrap: "wrap",
                gap: "10px",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                <label style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12.5px", color: "var(--muted)", fontWeight: 600 }}>
                  <span>Target:</span>
                  <input
                    type="text"
                    value={targetCustomer}
                    onChange={(e) => setTargetCustomer(e.target.value)}
                    placeholder="Optional target customer..."
                    style={{
                      border: "none",
                      background: "var(--surface-subtle, rgba(0,0,0,0.04))",
                      borderRadius: "6px",
                      padding: "4px 8px",
                      fontSize: "12.5px",
                      color: "var(--ink)",
                      outline: "none",
                    }}
                  />
                </label>

                <label style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12.5px", color: "var(--muted)", fontWeight: 600 }}>
                  <span>Category:</span>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    style={{
                      border: "none",
                      background: "var(--surface-subtle, rgba(0,0,0,0.04))",
                      borderRadius: "6px",
                      padding: "4px 8px",
                      fontSize: "12.5px",
                      fontWeight: 600,
                      color: "var(--ink)",
                      outline: "none",
                    }}
                  >
                    <option value="b2b_saas">B2B SaaS</option>
                    <option value="consumer_app">Consumer App</option>
                    <option value="marketplace">Marketplace</option>
                    <option value="agency_service">Agency / Service</option>
                  </select>
                </label>
              </div>

              <button
                type="submit"
                className="primary-action"
                style={{ height: "34px", padding: "0 18px", fontSize: "13px", borderRadius: "980px", gap: "6px" }}
                disabled={!ideaText.trim() || isGenerating}
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="spin" size={14} /> Analyzing...
                  </>
                ) : (
                  <>
                    Start validation <ArrowRight size={14} />
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Quick Suggestion Pills */}
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", justifyContent: "center", maxWidth: "680px", margin: "20px auto 36px auto" }}>
            {[
              { label: "AI invoice reconciliation", target: "Construction sub-contractors" },
              { label: "Campus roommate finder", target: "University students" },
              { label: "Local handyman marketplace", target: "Suburban homeowners" },
              { label: "Home fitness for busy parents", target: "Parents with young children" },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                style={{
                  background: "rgba(255, 255, 255, 0.75)",
                  backdropFilter: "blur(8px)",
                  border: "1px solid var(--line, rgba(0,0,0,0.1))",
                  borderRadius: "999px",
                  padding: "6px 14px",
                  fontSize: "12px",
                  color: "var(--ink)",
                  cursor: "pointer",
                  transition: "all 0.15s ease",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                }}
                onClick={() => {
                  setIdeaText(item.label);
                  setTargetCustomer(item.target);
                  const draft: ProjectDraft = {
                    idea: item.label,
                    targetCustomer: item.target,
                    categoryHint: category,
                  };
                  onPendingDraftSubmit?.(draft);
                  setPreviewProject(createMockProject(draft));
                }}
              >
                <Lightbulb size={13} color="var(--accent)" /> {item.label}
              </button>
            ))}
          </div>

          {/* TEMPORARY INITIAL VALIDATION PREVIEW CARD */}
          {previewProject && (
            <div
              style={{
                maxWidth: "760px",
                margin: "0 auto 40px auto",
                background: "var(--surface, #ffffff)",
                border: "2px solid var(--accent, #0071e3)",
                borderRadius: "20px",
                padding: "28px",
                boxShadow: "0 20px 48px rgba(0, 113, 227, 0.12)",
                textAlign: "left",
                display: "flex",
                flexDirection: "column",
                gap: "20px",
              }}
            >
              {/* Header Badges */}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
                <span
                  style={{
                    fontSize: "11px",
                    fontWeight: 800,
                    textTransform: "uppercase",
                    letterSpacing: "0.5px",
                    background: "rgba(255, 149, 0, 0.12)",
                    color: "#d97706",
                    padding: "4px 12px",
                    borderRadius: "980px",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                  }}
                >
                  <Sparkles size={13} /> Inferred / Synthetic Analysis
                </span>

                <span style={{ fontSize: "12px", color: "var(--muted)", fontWeight: 600 }}>
                  Initial Confidence: <strong style={{ color: "var(--accent)" }}>{previewProject.confidence}%</strong>
                </span>
              </div>

              {/* Title & Idea */}
              <div>
                <h3 style={{ fontSize: "20px", fontWeight: 800, margin: "0 0 6px 0", color: "var(--ink)" }}>
                  {previewProject.name}
                </h3>
                <p style={{ fontSize: "14px", color: "var(--muted)", margin: 0, lineHeight: 1.45 }}>
                  <strong>Target Customer:</strong> {previewProject.targetCustomer}
                </p>
              </div>

              {/* 6 Core Inferred Product Concepts Grid */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
                  gap: "14px",
                }}
              >
                {/* 1. Primary Hypothesis */}
                <div style={{ background: "var(--bg, #f5f5f7)", padding: "14px 16px", borderRadius: "12px", border: "1px solid var(--line)" }}>
                  <div style={{ fontSize: "11px", fontWeight: 700, textTransform: "uppercase", color: "var(--accent)", marginBottom: "4px" }}>
                    Primary Hypothesis
                  </div>
                  <p style={{ fontSize: "13px", fontWeight: 600, color: "var(--ink)", margin: 0, lineHeight: 1.4 }}>
                    "{previewProject.currentHypothesis.statement}"
                  </p>
                </div>

                {/* 2. Riskiest Assumption */}
                <div style={{ background: "var(--bg, #f5f5f7)", padding: "14px 16px", borderRadius: "12px", border: "1px solid var(--line)" }}>
                  <div style={{ fontSize: "11px", fontWeight: 700, textTransform: "uppercase", color: "#ff3b30", marginBottom: "4px" }}>
                    Riskiest Assumption
                  </div>
                  <p style={{ fontSize: "13px", fontWeight: 600, color: "var(--ink)", margin: 0, lineHeight: 1.4 }}>
                    {previewProject.risks[0]?.title || "Urgency and willingness to pay require early validation."}
                  </p>
                </div>

                {/* 3. Weakest Evidence Dimension */}
                <div style={{ background: "var(--bg, #f5f5f7)", padding: "14px 16px", borderRadius: "12px", border: "1px solid var(--line)" }}>
                  <div style={{ fontSize: "11px", fontWeight: 700, textTransform: "uppercase", color: "#d97706", marginBottom: "4px" }}>
                    Weakest Evidence Dimension
                  </div>
                  <p style={{ fontSize: "13px", fontWeight: 600, color: "var(--ink)", margin: 0, lineHeight: 1.4 }}>
                    {previewProject.evidenceStrength[0]?.dimension.replaceAll("_", " ")} — {previewProject.evidenceStrength[0]?.unresolvedQuestion || "No direct market signals collected yet."}
                  </p>
                </div>

                {/* 4. Recommended Validation Method */}
                <div style={{ background: "var(--bg, #f5f5f7)", padding: "14px 16px", borderRadius: "12px", border: "1px solid var(--line)" }}>
                  <div style={{ fontSize: "11px", fontWeight: 700, textTransform: "uppercase", color: "#34c759", marginBottom: "4px" }}>
                    Recommended First Method
                  </div>
                  <p style={{ fontSize: "13px", fontWeight: 600, color: "var(--ink)", margin: 0, lineHeight: 1.4 }}>
                    {previewProject.validationRoute.recommendedTests[0] || "Targeted validation outreach & problem interview sprint"}
                  </p>
                </div>
              </div>

              {/* Action Banner to Continue Validation */}
              <div
                style={{
                  background: "var(--accent-soft, rgba(0, 113, 227, 0.08))",
                  border: "1px solid rgba(0, 113, 227, 0.2)",
                  borderRadius: "14px",
                  padding: "18px 20px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "16px",
                  flexWrap: "wrap",
                }}
              >
                <div>
                  <h4 style={{ fontSize: "15px", fontWeight: 700, margin: "0 0 4px 0", color: "var(--ink)" }}>
                    Ready to start validating this idea?
                  </h4>
                  <p style={{ fontSize: "13px", color: "var(--muted)", margin: 0 }}>
                    Create a workspace to save this validation and start collecting evidence.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleContinueValidation}
                  className="primary-action"
                  style={{
                    padding: "12px 24px",
                    borderRadius: "980px",
                    fontSize: "14.5px",
                    fontWeight: 700,
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "8px",
                  }}
                >
                  Continue validation <ArrowRight size={16} />
                </button>
              </div>
            </div>
          )}
        </section>

        {/* WORKFLOW SECTION */}
        <section
          id="workflow"
          style={{
            padding: "64px 24px",
            background: "var(--surface, #ffffff)",
            borderTop: "1px solid var(--line, rgba(0,0,0,0.06))",
            borderBottom: "1px solid var(--line, rgba(0,0,0,0.06))",
          }}
        >
          <div style={{ maxWidth: "1140px", margin: "0 auto" }}>
            <div style={{ textAlign: "center", marginBottom: "48px" }}>
              <span
                style={{
                  fontSize: "12px",
                  fontWeight: 700,
                  letterSpacing: "1px",
                  textTransform: "uppercase",
                  color: "var(--accent, #0071e3)",
                  display: "block",
                  marginBottom: "8px",
                }}
              >
                Validation Lifecycle
              </span>
              <h2 style={{ fontSize: "32px", fontWeight: 800, margin: "0 0 12px 0", letterSpacing: "-0.6px" }}>
                The 6-Step Validation Loop
              </h2>
              <p style={{ fontSize: "16px", color: "var(--muted)", margin: 0, maxWidth: "600px", marginInline: "auto" }}>
                Every business project moves through a disciplined loop from assumption to verifiable decision.
              </p>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
                gap: "16px",
              }}
            >
              {[
                { step: "01", title: "Idea", desc: "Formulate problem & audience assumption", icon: Lightbulb },
                { step: "02", title: "Hypothesis", desc: "Define measurable, testable claims", icon: Target },
                { step: "03", title: "Evidence", desc: "Gather qualitative & market signals", icon: FileCheck2 },
                { step: "04", title: "Experiment", desc: "Deploy B2B outreach & landing tests", icon: Zap },
                { step: "05", title: "Result", desc: "Measure conversion & pricing signals", icon: TrendingUp },
                { step: "06", title: "Decision", desc: "Confirm Build, Pivot, or Stop verdict", icon: ShieldCheck },
              ].map((item) => {
                const IconComponent = item.icon;
                return (
                  <div
                    key={item.step}
                    style={{
                      background: "var(--bg, #f5f5f7)",
                      border: "1px solid var(--line, rgba(0,0,0,0.06))",
                      borderRadius: "14px",
                      padding: "20px 16px",
                      position: "relative",
                      display: "flex",
                      flexDirection: "column",
                      gap: "10px",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span style={{ fontSize: "12px", fontWeight: 800, color: "var(--accent)" }}>
                        {item.step}
                      </span>
                      <IconComponent size={18} color="var(--accent)" />
                    </div>
                    <h3 style={{ fontSize: "16px", fontWeight: 700, margin: 0 }}>{item.title}</h3>
                    <p style={{ fontSize: "12.5px", color: "var(--muted)", margin: 0, lineHeight: 1.4 }}>
                      {item.desc}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* PRODUCT PREVIEW SECTION */}
        <section
          id="preview"
          style={{
            padding: "80px 24px",
            maxWidth: "1140px",
            margin: "0 auto",
          }}
        >
          <div style={{ textAlign: "center", marginBottom: "48px" }}>
            <span
              style={{
                fontSize: "12px",
                fontWeight: 700,
                letterSpacing: "1px",
                textTransform: "uppercase",
                color: "var(--accent, #0071e3)",
                display: "block",
                marginBottom: "8px",
              }}
            >
              Interactive Model
            </span>
            <h2 style={{ fontSize: "32px", fontWeight: 800, margin: "0 0 12px 0", letterSpacing: "-0.6px" }}>
              See a Real Validation Record
            </h2>
            <p style={{ fontSize: "16px", color: "var(--muted)", margin: 0, maxWidth: "640px", marginInline: "auto" }}>
              Analyzr replaces open-ended AI chat with structured decision provenance. Here is how active evidence looks inside a project.
            </p>
          </div>

          {/* Interactive UI Showcase Card */}
          <div
            style={{
              background: "var(--surface, #ffffff)",
              border: "1px solid var(--line, rgba(0,0,0,0.1))",
              borderRadius: "20px",
              padding: "32px",
              boxShadow: "0 16px 48px rgba(0,0,0,0.06)",
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
              gap: "24px",
            }}
          >
            {/* Left Box: Active Hypothesis & Verdict */}
            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              <div
                style={{
                  background: "var(--bg, #f5f5f7)",
                  padding: "16px",
                  borderRadius: "12px",
                  border: "1px solid var(--line)",
                }}
              >
                <div style={{ fontSize: "11px", fontWeight: 700, textTransform: "uppercase", color: "var(--muted)", marginBottom: "6px" }}>
                  Active Hypothesis
                </div>
                <p style={{ fontSize: "14.5px", fontWeight: 600, margin: 0, lineHeight: 1.45 }}>
                  "Finance teams in mid-market logistics will pay $150/mo to automate invoice exception handling."
                </p>
              </div>

              <div
                style={{
                  background: "rgba(52, 199, 89, 0.08)",
                  border: "1px solid rgba(52, 199, 89, 0.2)",
                  borderRadius: "12px",
                  padding: "16px",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                  <span style={{ fontSize: "11px", fontWeight: 700, textTransform: "uppercase", color: "#248a3d" }}>
                    System Verdict
                  </span>
                  <span style={{ fontSize: "12px", fontWeight: 700, background: "#34c759", color: "#ffffff", padding: "2px 8px", borderRadius: "980px" }}>
                    TEST DEMAND (78% Confidence)
                  </span>
                </div>
                <p style={{ fontSize: "13px", color: "#1d1d1f", margin: 0, lineHeight: 1.4 }}>
                  Logged evidence supports demand validation. Recommended action: launch target landing experiment.
                </p>
              </div>
            </div>

            {/* Right Box: Evidence & Experiment Metrics */}
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <div
                style={{
                  background: "var(--bg, #f5f5f7)",
                  padding: "14px 16px",
                  borderRadius: "12px",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <div>
                  <div style={{ fontSize: "11.5px", color: "var(--muted)", fontWeight: 600 }}>Logged Evidence Ledger</div>
                  <div style={{ fontSize: "13.5px", fontWeight: 700, marginTop: "2px" }}>
                    3 Supporting · 1 Contradictory
                  </div>
                </div>
                <CheckCircle2 size={20} color="#34c759" />
              </div>

              <div
                style={{
                  background: "var(--bg, #f5f5f7)",
                  padding: "14px 16px",
                  borderRadius: "12px",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <div>
                  <div style={{ fontSize: "11.5px", color: "var(--muted)", fontWeight: 600 }}>Active Experiment</div>
                  <div style={{ fontSize: "13.5px", fontWeight: 700, marginTop: "2px" }}>
                    20 Targeted B2B Outreach Messages
                  </div>
                </div>
                <Zap size={20} color="var(--accent)" />
              </div>

              <div
                style={{
                  background: "var(--bg, #f5f5f7)",
                  padding: "14px 16px",
                  borderRadius: "12px",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <div>
                  <div style={{ fontSize: "11.5px", color: "var(--muted)", fontWeight: 600 }}>Measured Outcomes</div>
                  <div style={{ fontSize: "13.5px", fontWeight: 700, marginTop: "2px" }}>
                    6 Replies · 3 User Interviews · 1 Pilot Intent
                  </div>
                </div>
                <TrendingUp size={20} color="var(--accent)" />
              </div>
            </div>
          </div>
        </section>

        {/* WHY ANALYZR SECTION */}
        <section
          style={{
            padding: "80px 24px",
            background: "var(--surface, #ffffff)",
            borderTop: "1px solid var(--line, rgba(0,0,0,0.06))",
            borderBottom: "1px solid var(--line, rgba(0,0,0,0.06))",
          }}
        >
          <div style={{ maxWidth: "1000px", margin: "0 auto", textAlign: "center" }}>
            <span
              style={{
                fontSize: "12px",
                fontWeight: 700,
                letterSpacing: "1px",
                textTransform: "uppercase",
                color: "var(--accent, #0071e3)",
                display: "block",
                marginBottom: "8px",
              }}
            >
              Core Differentiator
            </span>
            <h2 style={{ fontSize: "32px", fontWeight: 800, margin: "0 0 16px 0", letterSpacing: "-0.6px" }}>
              AI Opinion vs. Real Validation Evidence
            </h2>
            <p style={{ fontSize: "16.5px", color: "var(--muted)", margin: "0 0 40px 0", lineHeight: 1.5 }}>
              Generic chatbots generate plausible answers. Analyzr builds a structured validation trail grounded in real-world evidence.
            </p>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
                gap: "24px",
                textAlign: "left",
              }}
            >
              {/* Card 1: Chatbot approach */}
              <div
                style={{
                  background: "var(--bg, #f5f5f7)",
                  borderRadius: "16px",
                  padding: "28px 24px",
                  border: "1px solid var(--line)",
                }}
              >
                <div style={{ fontSize: "12px", fontWeight: 700, textTransform: "uppercase", color: "var(--muted)", marginBottom: "12px" }}>
                  Generic Chatbot Prompting
                </div>
                <h3 style={{ fontSize: "18px", fontWeight: 700, margin: "0 0 8px 0", color: "#ff3b30" }}>
                  Unverified Opinions
                </h3>
                <ul style={{ margin: 0, paddingLeft: "18px", fontSize: "13.5px", color: "var(--muted)", lineHeight: 1.6 }}>
                  <li>Asks "Is my idea good?" and receives generic validation.</li>
                  <li>No history of past interviews or prospect responses.</li>
                  <li>Leaves decision making to gut feeling and open-ended text.</li>
                </ul>
              </div>

              {/* Card 2: Analyzr approach */}
              <div
                style={{
                  background: "var(--accent-soft, rgba(0, 113, 227, 0.06))",
                  borderRadius: "16px",
                  padding: "28px 24px",
                  border: "1px solid rgba(0, 113, 227, 0.2)",
                }}
              >
                <div style={{ fontSize: "12px", fontWeight: 700, textTransform: "uppercase", color: "var(--accent)", marginBottom: "12px" }}>
                  Analyzr Operating System
                </div>
                <h3 style={{ fontSize: "18px", fontWeight: 700, margin: "0 0 8px 0", color: "var(--accent)" }}>
                  Structured Decision Trail
                </h3>
                <div style={{ fontSize: "13.5px", color: "var(--ink)", lineHeight: 1.6 }}>
                  <div style={{ fontWeight: 700, marginBottom: "6px" }}>
                    Source &rarr; Claim &rarr; Evidence &rarr; Verdict
                  </div>
                  <ul style={{ margin: 0, paddingLeft: "18px", color: "var(--muted)" }}>
                    <li>Tracks exact evidence provenance and confidence scores.</li>
                    <li>Saves interview notes, outreach metrics, and pricing signals.</li>
                    <li>Generates clear verdicts: Build, Pivot, or Stop.</li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* VALIDATION METHODS SECTION */}
        <section
          id="methods"
          style={{
            padding: "80px 24px",
            maxWidth: "1140px",
            margin: "0 auto",
          }}
        >
          <div style={{ textAlign: "center", marginBottom: "48px" }}>
            <span
              style={{
                fontSize: "12px",
                fontWeight: 700,
                letterSpacing: "1px",
                textTransform: "uppercase",
                color: "var(--accent, #0071e3)",
                display: "block",
                marginBottom: "8px",
              }}
            >
              Supported Workflows
            </span>
            <h2 style={{ fontSize: "32px", fontWeight: 800, margin: "0 0 12px 0", letterSpacing: "-0.6px" }}>
              Validation Methods Built-In
            </h2>
            <p style={{ fontSize: "16px", color: "var(--muted)", margin: 0 }}>
              Analyzr supports every core validation channel directly out of the box.
            </p>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
              gap: "20px",
            }}
          >
            {[
              { title: "Customer Interviews", desc: "Record transcript notes, problem severity ratings, and willingness-to-pay quotes.", icon: MessageSquareText },
              { title: "B2B Prospect Outreach", desc: "Craft targeted outreach messages, track reply rates, and qualify prospects.", icon: Users },
              { title: "Landing Page Testing", desc: "Publish standalone validation pages (`/v/:slug`) and capture real waitlist conversion.", icon: MousePointerClick },
              { title: "Pricing Signal Tests", desc: "Test pricing thresholds and commitment indicators before building payment flows.", icon: Flame },
              { title: "Market & Competitor Evidence", desc: "Log verified industry reports, competitor gaps, and search demand evidence.", icon: Layers },
              { title: "Controlled Experiments", desc: "Run hypothesis-driven experiments with clear sample sizes and pass/fail thresholds.", icon: Zap },
            ].map((method) => {
              const IconComp = method.icon;
              return (
                <div
                  key={method.title}
                  style={{
                    background: "var(--surface, #ffffff)",
                    border: "1px solid var(--line, rgba(0,0,0,0.08))",
                    borderRadius: "14px",
                    padding: "24px 20px",
                  }}
                >
                  <div
                    style={{
                      width: "36px",
                      height: "36px",
                      borderRadius: "10px",
                      background: "var(--accent-soft, rgba(0, 113, 227, 0.1))",
                      color: "var(--accent)",
                      display: "grid",
                      placeItems: "center",
                      marginBottom: "14px",
                    }}
                  >
                    <IconComp size={18} />
                  </div>
                  <h3 style={{ fontSize: "16px", fontWeight: 700, margin: "0 0 6px 0" }}>{method.title}</h3>
                  <p style={{ fontSize: "13px", color: "var(--muted)", margin: 0, lineHeight: 1.45 }}>{method.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* PRICING SECTION */}
        <section
          id="pricing"
          style={{
            padding: "80px 24px",
            background: "var(--surface, #ffffff)",
            borderTop: "1px solid var(--line, rgba(0,0,0,0.06))",
            borderBottom: "1px solid var(--line, rgba(0,0,0,0.06))",
          }}
        >
          <div style={{ maxWidth: "1000px", margin: "0 auto" }}>
            <div style={{ textAlign: "center", marginBottom: "48px" }}>
              <span
                style={{
                  fontSize: "12px",
                  fontWeight: 700,
                  letterSpacing: "1px",
                  textTransform: "uppercase",
                  color: "var(--accent, #0071e3)",
                  display: "block",
                  marginBottom: "8px",
                }}
              >
                Clear Pricing
              </span>
              <h2 style={{ fontSize: "32px", fontWeight: 800, margin: "0 0 12px 0", letterSpacing: "-0.6px" }}>
                Start Free, Scale Validation
              </h2>
              <p style={{ fontSize: "16px", color: "var(--muted)", margin: 0 }}>
                Transparent plans designed for solo founders, startup teams, and innovation studios.
              </p>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
                gap: "24px",
              }}
            >
              {/* Free Tier */}
              <div
                style={{
                  background: "var(--bg, #f5f5f7)",
                  border: "1px solid var(--line)",
                  borderRadius: "16px",
                  padding: "32px 24px",
                  display: "flex",
                  flexDirection: "column",
                }}
              >
                <h3 style={{ fontSize: "20px", fontWeight: 700, margin: "0 0 4px 0" }}>Free Tier</h3>
                <p style={{ fontSize: "13px", color: "var(--muted)", margin: "0 0 20px 0" }}>
                  For solo founders testing initial concepts.
                </p>
                <div style={{ fontSize: "32px", fontWeight: 800, marginBottom: "20px" }}>
                  $0 <span style={{ fontSize: "14px", fontWeight: 500, color: "var(--muted)" }}>/ month</span>
                </div>
                <ul style={{ margin: "0 0 28px 0", paddingLeft: "18px", fontSize: "13.5px", color: "var(--ink)", lineHeight: 1.7, flex: 1 }}>
                  <li>Up to 2 Active Projects</li>
                  <li>Hypothesis & Evidence Ledger</li>
                  <li>Manual Experiment Tracking</li>
                  <li>Basic Public Validation Page</li>
                </ul>
                <button
                  type="button"
                  onClick={handleStartValidating}
                  style={{
                    width: "100%",
                    padding: "12px",
                    borderRadius: "10px",
                    background: "var(--surface)",
                    color: "var(--ink)",
                    border: "1px solid var(--line)",
                    fontSize: "14px",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  Start Free
                </button>
              </div>

              {/* Pro Tier */}
              <div
                style={{
                  background: "var(--bg, #f5f5f7)",
                  border: "2px solid var(--accent, #0071e3)",
                  borderRadius: "16px",
                  padding: "32px 24px",
                  display: "flex",
                  flexDirection: "column",
                  position: "relative",
                }}
              >
                <span
                  style={{
                    position: "absolute",
                    top: "-12px",
                    right: "24px",
                    background: "var(--accent)",
                    color: "#ffffff",
                    fontSize: "11px",
                    fontWeight: 700,
                    padding: "3px 10px",
                    borderRadius: "980px",
                  }}
                >
                  MOST POPULAR
                </span>
                <h3 style={{ fontSize: "20px", fontWeight: 700, margin: "0 0 4px 0" }}>Pro Tier</h3>
                <p style={{ fontSize: "13px", color: "var(--muted)", margin: "0 0 20px 0" }}>
                  For active builders validating multiple business ideas.
                </p>
                <div style={{ fontSize: "32px", fontWeight: 800, marginBottom: "20px" }}>
                  $49 <span style={{ fontSize: "14px", fontWeight: 500, color: "var(--muted)" }}>/ month</span>
                </div>
                <ul style={{ margin: "0 0 28px 0", paddingLeft: "18px", fontSize: "13.5px", color: "var(--ink)", lineHeight: 1.7, flex: 1 }}>
                  <li>Unlimited Active Projects</li>
                  <li>Automated B2B Outreach Campaigns</li>
                  <li>Custom Hosted Validation Slugs</li>
                  <li>Full Decision Provenance History</li>
                  <li>Exportable Evidence Reports</li>
                </ul>
                <button
                  type="button"
                  onClick={handleStartValidating}
                  className="primary-action"
                  style={{
                    width: "100%",
                    padding: "12px",
                    borderRadius: "10px",
                    fontSize: "14px",
                    fontWeight: 600,
                    justifyContent: "center",
                  }}
                >
                  Start Pro Trial
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* FINAL CTA SECTION */}
        <section
          style={{
            padding: "88px 24px",
            textAlign: "center",
            maxWidth: "760px",
            margin: "0 auto",
          }}
        >
          <h2 style={{ fontSize: "36px", fontWeight: 800, margin: "0 0 16px 0", letterSpacing: "-0.8px" }}>
            Have an idea you're not sure is worth building?
          </h2>
          <p style={{ fontSize: "17px", color: "var(--muted)", margin: "0 0 32px 0", lineHeight: 1.5 }}>
            Turn assumptions into logged evidence and get an explicit validation verdict before writing code.
          </p>
          <button
            type="button"
            onClick={handleStartValidating}
            className="primary-action"
            style={{
              padding: "16px 36px",
              borderRadius: "980px",
              fontSize: "17px",
              fontWeight: 700,
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              boxShadow: "0 6px 24px rgba(0, 113, 227, 0.3)",
            }}
          >
            Start validating your idea <ArrowRight size={18} />
          </button>
        </section>
      </main>

      {/* Footer */}
      <footer
        style={{
          borderTop: "1px solid var(--line, rgba(0,0,0,0.08))",
          background: "var(--surface, #ffffff)",
          padding: "32px 24px",
          textAlign: "center",
          fontSize: "13px",
          color: "var(--muted, #86868b)",
        }}
      >
        <div style={{ maxWidth: "1140px", margin: "0 auto", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "16px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 600, color: "var(--ink)" }}>
            <Sparkles size={16} color="var(--accent)" /> Analyzr Business Validation Operating System
          </div>
          <div>© {new Date().getFullYear()} Analyzr. All rights reserved.</div>
        </div>
      </footer>
    </div>
  );
}

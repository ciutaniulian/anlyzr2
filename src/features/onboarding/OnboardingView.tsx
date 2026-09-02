import { ArrowRight, Lightbulb, Loader2, Target } from "lucide-react";
import React, { useState } from "react";
import type { ProjectDraft } from "../../domain/project";

interface OnboardingViewProps {
  isWorking?: boolean;
  onCreateProject: (draft: ProjectDraft) => Promise<void>;
  onNavigate: (path: string) => void;
}

export function OnboardingView({
  isWorking = false,
  onCreateProject,
  onNavigate,
}: OnboardingViewProps) {
  const [ideaText, setIdeaText] = useState("");
  const [targetCustomer, setTargetCustomer] = useState("");
  const [category, setCategory] = useState("b2b_saas");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!ideaText.trim()) {
      setError("Please describe the business idea you want to validate.");
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const draft: ProjectDraft = {
        idea: ideaText.trim(),
        targetCustomer: targetCustomer.trim() || "Target Market / Early Adopters",
        categoryHint: category || "b2b_saas",
      };
      await onCreateProject(draft);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Failed to create initial validation project.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "24px",
        background: "var(--bg, #f5f5f7)",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "560px",
          background: "var(--surface, #ffffff)",
          border: "1px solid var(--line, rgba(0,0,0,0.08))",
          borderRadius: "20px",
          padding: "40px 36px",
          boxShadow: "0 16px 48px rgba(0,0,0,0.06)",
        }}
      >
        {/* Header */}
        <div style={{ textAlign: "center", marginBottom: "28px" }}>
          <div
            style={{
              width: "48px",
              height: "48px",
              margin: "0 auto 16px auto",
              borderRadius: "14px",
              background: "var(--accent-soft, rgba(0, 113, 227, 0.12))",
              color: "var(--accent, #0071e3)",
              display: "grid",
              placeItems: "center",
            }}
          >
            <Lightbulb size={24} />
          </div>
          <h1 style={{ fontSize: "24px", fontWeight: 800, margin: "0 0 8px 0", letterSpacing: "-0.5px" }}>
            What are you thinking about building?
          </h1>
          <p style={{ fontSize: "14px", color: "var(--muted, #6e6e73)", margin: 0, lineHeight: 1.45 }}>
            Describe your idea to launch your first hypothesis-driven validation workspace.
          </p>
        </div>

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          {/* Question 1: Business Idea */}
          <label style={{ display: "flex", flexDirection: "column", gap: "6px", fontSize: "13px", fontWeight: 600 }}>
            <span>Describe the business idea</span>
            <textarea
              required
              rows={3}
              value={ideaText}
              onChange={(e) => setIdeaText(e.target.value)}
              placeholder="e.g. AI-powered automated invoice reconciliation for mid-market logistics companies..."
              style={{
                width: "100%",
                padding: "12px 14px",
                borderRadius: "12px",
                border: "1px solid var(--line, rgba(0,0,0,0.12))",
                fontSize: "14px",
                background: "var(--surface)",
                color: "var(--ink)",
                fontFamily: "inherit",
                lineHeight: 1.45,
                resize: "vertical",
              }}
            />
          </label>

          {/* Question 2: Target Customer */}
          <label style={{ display: "flex", flexDirection: "column", gap: "6px", fontSize: "13px", fontWeight: 600 }}>
            <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <Target size={15} color="var(--accent)" />
              <span>Who do you think needs it? (Target Customer)</span>
            </div>
            <input
              type="text"
              value={targetCustomer}
              onChange={(e) => setTargetCustomer(e.target.value)}
              placeholder="e.g. Finance directors, AP managers, freelance agency owners..."
              style={{
                width: "100%",
                padding: "11px 14px",
                borderRadius: "10px",
                border: "1px solid var(--line, rgba(0,0,0,0.12))",
                fontSize: "13.5px",
                background: "var(--surface)",
                color: "var(--ink)",
              }}
            />
          </label>

          {/* Question 3: Category */}
          <label style={{ display: "flex", flexDirection: "column", gap: "6px", fontSize: "13px", fontWeight: 600 }}>
            <span>Business Category</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              style={{
                width: "100%",
                padding: "11px 14px",
                borderRadius: "10px",
                border: "1px solid var(--line, rgba(0,0,0,0.12))",
                fontSize: "13.5px",
                background: "var(--surface)",
                color: "var(--ink)",
              }}
            >
              <option value="b2b_saas">B2B SaaS / Software</option>
              <option value="consumer_app">Consumer Application</option>
              <option value="marketplace">Marketplace / Platform</option>
              <option value="agency_service">Productized Agency / Service</option>
              <option value="hardware_iot">Hardware / Physical Product</option>
            </select>
          </label>

          {error && (
            <p style={{ margin: 0, color: "var(--bad, #ff3b30)", fontSize: "12.5px", fontWeight: 600 }}>
              {error}
            </p>
          )}

          {/* Action Buttons */}
          <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginTop: "8px" }}>
            <button
              type="submit"
              className="primary-action"
              disabled={isWorking || submitting || !ideaText.trim()}
              style={{
                width: "100%",
                padding: "13px",
                borderRadius: "980px",
                fontSize: "15px",
                fontWeight: 700,
                justifyContent: "center",
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
              }}
            >
              {submitting || isWorking ? (
                <>
                  <Loader2 className="spin" size={18} /> Initializing workspace...
                </>
              ) : (
                <>
                  Start validation <ArrowRight size={17} />
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => onNavigate("/projects")}
              style={{
                background: "none",
                border: "none",
                color: "var(--muted, #86868b)",
                fontSize: "13px",
                fontWeight: 500,
                cursor: "pointer",
                padding: "6px",
              }}
            >
              Skip for now and open workspace
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

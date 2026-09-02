import {
  ArrowRight,
  ChevronRight,
  Lightbulb,
  Plus,
  Sparkles,
} from "lucide-react";
import { useState } from "react";
import type { BusinessProject, ProjectDraft } from "../../domain/project";
import { Tooltip } from "../../components/ui/Tooltip";
import { EmptyState } from "../../components/ui/EmptyState";

interface WorkspaceHomeViewProps {
  projects: BusinessProject[];
  strongestProject?: BusinessProject;
  attentionCount?: number;
  onNavigate: (path: string) => void;
  onRunResearch?: (projectId: string) => Promise<BusinessProject>;
  onCreateProject?: (draft: ProjectDraft, destinationTabPath?: string) => Promise<void>;
}

type ActionMode = "research" | "validate" | "explore";

export function WorkspaceHomeView({
  projects,
  onNavigate,
  onCreateProject,
}: WorkspaceHomeViewProps) {
  const [promptText, setPromptText] = useState("");
  const [actionMode, setActionMode] = useState<ActionMode>("validate");
  const [isContextExpanded, setIsContextExpanded] = useState(false);
  const [targetAudience, setTargetAudience] = useState("");
  const [marketGeography, setMarketGeography] = useState("");
  const [activeTab, setActiveTab] = useState<"all" | "active" | "recent">("all");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const suggestions = [
    { label: "AI invoice reconciliation", target: "Construction sub-contractors", geo: "US regional firms", mode: "validate" as const },
    { label: "Campus roommate finder", target: "University students", geo: "North America campuses", mode: "research" as const },
    { label: "Local handyman marketplace", target: "Suburban homeowners", geo: "Suburban metros", mode: "explore" as const },
    { label: "Home fitness for busy parents", target: "Parents with young children", geo: "Global remote", mode: "validate" as const },
  ];

  const filteredProjects = projects.filter((p) => {
    if (activeTab === "active") return p.stage === "validation" || p.stage === "building" || p.stage === "demand_testing";
    if (activeTab === "recent") return true;
    return true;
  }).slice(0, activeTab === "recent" ? 4 : projects.length);

  async function handleAnalyzePrompt() {
    const ideaToSubmit = promptText.trim();
    if (!ideaToSubmit || isSubmitting) return;

    setErrorMessage(null);
    setIsSubmitting(true);

    const destinationPath =
      actionMode === "validate"
        ? "/validate"
        : actionMode === "research"
        ? "/research"
        : "/branches";

    const combinedTarget = [targetAudience.trim(), marketGeography.trim()].filter(Boolean).join(" · ") || "Target audience";

    try {
      if (onCreateProject) {
        await onCreateProject({ idea: ideaToSubmit, targetCustomer: combinedTarget }, destinationPath);
      } else {
        onNavigate("/projects");
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to analyze idea. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="workspace-home" style={{ display: "flex", flexDirection: "column", minHeight: "100%", gap: "24px" }}>
      {/* 1. HERO COMPOSER LAUNCHPAD */}
      <section
        className="workspace-home-hero"
        style={{
          padding: "36px 20px 24px 20px",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          textAlign: "center",
          position: "relative",
        }}
      >
        {/* Subtle Tagline */}
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "8px",
            padding: "4px 12px",
            borderRadius: "999px",
            background: "var(--surface)",
            border: "1px solid var(--line)",
            fontSize: "12px",
            fontWeight: 600,
            color: "var(--muted)",
            marginBottom: "16px",
          }}
        >
          <Sparkles size={13} style={{ color: "var(--accent)" }} />
          <span>Decision workspace for founders & product teams</span>
        </div>

        {/* Hero Title */}
        <h1
          style={{
            fontSize: "32px",
            fontWeight: 800,
            letterSpacing: "-0.02em",
            margin: "0 0 8px 0",
            color: "var(--ink)",
            lineHeight: 1.25,
          }}
        >
          What business idea are we validating?
        </h1>

        <p style={{ fontSize: "14.5px", color: "var(--muted)", margin: "0 0 24px 0", maxWidth: "560px", lineHeight: 1.5 }}>
          What do you want to understand? Test market demand, unpick customer pain, challenge assumptions, and decide whether to Build, Pivot, or Stop.
        </p>

        {/* Central Context Window / Composer Box */}
        <div
          style={{
            width: "100%",
            maxWidth: "700px",
            background: "var(--surface-solid, #ffffff)",
            border: "1.5px solid var(--line-strong, rgba(0,0,0,0.14))",
            borderRadius: "16px",
            padding: "16px 20px",
            boxShadow: "0 16px 40px rgba(0, 0, 0, 0.06), 0 2px 4px rgba(0, 0, 0, 0.04)",
            display: "flex",
            flexDirection: "column",
            gap: "12px",
            textAlign: "left",
            transition: "box-shadow 0.2s ease, border-color 0.2s ease",
          }}
        >
          <textarea
            aria-label="Ask Analyzr prompt input"
            rows={3}
            value={promptText}
            onChange={(e) => setPromptText(e.target.value)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                e.preventDefault();
                void handleAnalyzePrompt();
              }
            }}
            placeholder="Describe an idea, audience, or signal to test..."
            style={{
              width: "100%",
              background: "transparent",
              border: "none",
              outline: "none",
              fontSize: "15px",
              color: "var(--ink)",
              resize: "none",
              lineHeight: 1.5,
              padding: 0,
            }}
          />

          {/* Progressive Context Drawer */}
          {isContextExpanded && (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: "12px",
                paddingTop: "12px",
                borderTop: "1px dashed var(--line)",
              }}
            >
              <div>
                <label style={{ fontSize: "11px", fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", display: "block", marginBottom: "4px" }}>
                  <span>Target Audience / ICP</span>
                  <input
                    type="text"
                    value={targetAudience}
                    onChange={(e) => setTargetAudience(e.target.value)}
                    placeholder="e.g. Construction project controllers"
                    style={{
                      fontSize: "13px",
                      padding: "6px 10px",
                      borderRadius: "8px",
                      border: "1px solid var(--line)",
                      background: "var(--surface)",
                      width: "100%",
                      marginTop: "4px",
                    }}
                  />
                </label>
              </div>

              <div>
                <label style={{ fontSize: "11px", fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", display: "block", marginBottom: "4px" }}>
                  <span>Geography / Market Context</span>
                  <input
                    type="text"
                    value={marketGeography}
                    onChange={(e) => setMarketGeography(e.target.value)}
                    placeholder="e.g. US regional subcontractors"
                    style={{
                      fontSize: "13px",
                      padding: "6px 10px",
                      borderRadius: "8px",
                      border: "1px solid var(--line)",
                      background: "var(--surface)",
                      width: "100%",
                      marginTop: "4px",
                    }}
                  />
                </label>
              </div>
            </div>
          )}

          {/* Bottom Toolbar: Context Toggle + Action Selector + Analyze CTA */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              paddingTop: "10px",
              borderTop: "1px solid var(--line)",
              flexWrap: "wrap",
              gap: "10px",
            }}
          >
            <button
              type="button"
              onClick={() => setIsContextExpanded((prev) => !prev)}
              style={{
                background: "none",
                border: "none",
                padding: "4px 8px",
                fontSize: "12.5px",
                fontWeight: 600,
                color: "var(--muted)",
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: "4px",
              }}
            >
              <Plus size={14} style={{ transform: isContextExpanded ? "rotate(45deg)" : "none", transition: "transform 0.2s ease" }} />
              <span>{isContextExpanded ? "Hide extra context" : "Add target customer context"}</span>
            </button>

            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              {/* Action Mode Pills */}
              <div
                style={{
                  display: "flex",
                  gap: "2px",
                  background: "var(--surface-subtle)",
                  padding: "3px",
                  borderRadius: "8px",
                }}
              >
                <Tooltip
                  title="Market Research"
                  content="Understand the market size, competitors, customer pains, and existing alternatives."
                >
                  <button
                    type="button"
                    onClick={() => setActionMode("research")}
                    style={{
                      padding: "4px 10px",
                      borderRadius: "6px",
                      border: "none",
                      fontSize: "12px",
                      fontWeight: 600,
                      background: actionMode === "research" ? "var(--surface-solid, #ffffff)" : "transparent",
                      color: actionMode === "research" ? "var(--accent, #0071e3)" : "var(--muted)",
                      boxShadow: actionMode === "research" ? "0 1px 3px rgba(0,0,0,0.06)" : "none",
                      cursor: "pointer",
                    }}
                  >
                    Research
                  </button>
                </Tooltip>

                <Tooltip
                  title="Validate Assumptions"
                  content="Test whether an assumption is supported by evidence, customer interviews, and outreach."
                >
                  <button
                    type="button"
                    onClick={() => setActionMode("validate")}
                    style={{
                      padding: "4px 10px",
                      borderRadius: "6px",
                      border: "none",
                      fontSize: "12px",
                      fontWeight: 600,
                      background: actionMode === "validate" ? "var(--surface-solid, #ffffff)" : "transparent",
                      color: actionMode === "validate" ? "var(--accent, #0071e3)" : "var(--muted)",
                      boxShadow: actionMode === "validate" ? "0 1px 3px rgba(0,0,0,0.06)" : "none",
                      cursor: "pointer",
                    }}
                  >
                    Validate
                  </button>
                </Tooltip>

                <Tooltip
                  title="Explore Alternatives"
                  content="Find stronger positioning, higher-urgency customer segments, or business model pivots."
                >
                  <button
                    type="button"
                    onClick={() => setActionMode("explore")}
                    style={{
                      padding: "4px 10px",
                      borderRadius: "6px",
                      border: "none",
                      fontSize: "12px",
                      fontWeight: 600,
                      background: actionMode === "explore" ? "var(--surface-solid, #ffffff)" : "transparent",
                      color: actionMode === "explore" ? "var(--accent, #0071e3)" : "var(--muted)",
                      boxShadow: actionMode === "explore" ? "0 1px 3px rgba(0,0,0,0.06)" : "none",
                      cursor: "pointer",
                    }}
                  >
                    Alternatives
                  </button>
                </Tooltip>
              </div>

              <button
                type="button"
                className="primary-action"
                style={{ height: "36px", padding: "0 16px", fontSize: "13px", gap: "6px" }}
                disabled={!promptText.trim() || isSubmitting}
                onClick={() => void handleAnalyzePrompt()}
              >
                {isSubmitting ? "Analyzing..." : "Analyze"} <ArrowRight size={14} />
              </button>
            </div>
          </div>
        </div>

        {/* Error message */}
        {errorMessage && (
          <div
            role="alert"
            style={{
              marginTop: "12px",
              padding: "10px 16px",
              borderRadius: "10px",
              background: "var(--bad-soft, rgba(255, 59, 48, 0.12))",
              color: "var(--bad, #ff3b30)",
              fontSize: "13px",
              fontWeight: 500,
              maxWidth: "700px",
              textAlign: "left",
            }}
          >
            {errorMessage}
          </div>
        )}

        {/* Suggestion Chips — DO NOT IMMEDIATELY EXECUTE! Populates prompt for inspection */}
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", justifyContent: "center", maxWidth: "700px", marginTop: "16px" }}>
          <span style={{ fontSize: "12px", color: "var(--muted)", alignSelf: "center", marginRight: "2px" }}>
            Try an idea:
          </span>
          {suggestions.map((item) => (
            <button
              key={item.label}
              type="button"
              disabled={isSubmitting}
              style={{
                background: "var(--surface)",
                border: "1px solid var(--line)",
                borderRadius: "999px",
                padding: "5px 12px",
                fontSize: "12px",
                color: "var(--ink)",
                cursor: isSubmitting ? "not-allowed" : "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: "5px",
                transition: "all 0.15s ease",
              }}
              onClick={() => {
                setPromptText(item.label);
                setTargetAudience(item.target);
                setMarketGeography(item.geo);
                setActionMode(item.mode);
                setIsContextExpanded(true);
                setErrorMessage(null);
              }}
            >
              <Lightbulb size={12} style={{ color: "var(--accent)" }} /> {item.label}
            </button>
          ))}
        </div>
      </section>

      {/* 2. RECENT SCENARIOS / PROJECT LIBRARY OVERVIEW */}
      <section
        className="panel"
        style={{
          borderRadius: "16px",
          padding: "24px",
          background: "var(--surface)",
          border: "1px solid var(--line)",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", flexWrap: "wrap", gap: "12px" }}>
          <div>
            <h2 style={{ fontSize: "17px", margin: 0, fontWeight: 700 }}>Your Business Scenarios</h2>
            <span style={{ fontSize: "12px", color: "var(--muted)" }}>{projects.length} tracked projects</span>
          </div>

          <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
            <div style={{ display: "flex", gap: "2px", background: "var(--surface-subtle)", padding: "3px", borderRadius: "8px" }}>
              <button
                type="button"
                onClick={() => setActiveTab("all")}
                style={{
                  padding: "4px 12px",
                  borderRadius: "6px",
                  border: "none",
                  fontSize: "12px",
                  fontWeight: 600,
                  background: activeTab === "all" ? "var(--surface-solid, #ffffff)" : "transparent",
                  color: activeTab === "all" ? "var(--ink)" : "var(--muted)",
                  cursor: "pointer",
                }}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("active")}
                style={{
                  padding: "4px 12px",
                  borderRadius: "6px",
                  border: "none",
                  fontSize: "12px",
                  fontWeight: 600,
                  background: activeTab === "active" ? "var(--surface-solid, #ffffff)" : "transparent",
                  color: activeTab === "active" ? "var(--ink)" : "var(--muted)",
                  cursor: "pointer",
                }}
              >
                Active
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("recent")}
                style={{
                  padding: "4px 12px",
                  borderRadius: "6px",
                  border: "none",
                  fontSize: "12px",
                  fontWeight: 600,
                  background: activeTab === "recent" ? "var(--surface-solid, #ffffff)" : "transparent",
                  color: activeTab === "recent" ? "var(--ink)" : "var(--muted)",
                  cursor: "pointer",
                }}
              >
                Recent
              </button>
            </div>

            <button
              type="button"
              onClick={() => onNavigate("/projects")}
              style={{
                background: "none",
                border: "none",
                color: "var(--accent)",
                fontSize: "12.5px",
                fontWeight: 600,
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: "3px",
                marginLeft: "8px",
              }}
            >
              Browse all <ChevronRight size={14} />
            </button>
          </div>
        </div>

        {filteredProjects.length === 0 ? (
          <EmptyState
            title="No business scenarios yet"
            description="Describe an idea above or create a project to start gathering evidence and testing customer willingness to pay."
            actionLabel="Start a new scenario"
            onAction={() => onNavigate("/onboarding")}
          />
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: "16px" }}>
            {filteredProjects.map((project) => (
              <button
                key={project.id}
                type="button"
                onClick={() => onNavigate(`/projects/${project.id}`)}
                style={{
                  border: "1px solid var(--line)",
                  borderRadius: "12px",
                  background: "var(--surface)",
                  padding: "16px",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  minHeight: "160px",
                  cursor: "pointer",
                  textAlign: "left",
                  transition: "all 0.16s ease",
                  boxShadow: "0 2px 6px rgba(0, 0, 0, 0.02)",
                  width: "100%",
                }}
              >
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                    <span className={`status status-${project.health}`} style={{ fontSize: "11px", padding: "2px 8px" }}>
                      {project.stage.replaceAll("_", " ")}
                    </span>
                    <strong style={{ fontSize: "12.5px", color: "var(--accent)" }}>{project.confidence}% conf.</strong>
                  </div>
                  <h3 style={{ fontSize: "15px", fontWeight: 700, margin: "0 0 4px 0", color: "var(--ink)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {project.name}
                  </h3>
                  <p style={{ fontSize: "12.5px", color: "var(--muted)", margin: 0, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", lineHeight: 1.45 }}>
                    {project.currentHypothesis.statement}
                  </p>
                </div>

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingTop: "10px", borderTop: "1px solid var(--line-subtle, rgba(0,0,0,0.06))" }}>
                  <span style={{ fontSize: "11.5px", color: "var(--muted)" }}>
                    Verdict: <strong style={{ color: "var(--ink)" }}>{project.decision.replaceAll("_", " ").toUpperCase()}</strong>
                  </span>
                  <span style={{ fontSize: "12px", color: "var(--accent)", fontWeight: 600, display: "inline-flex", alignItems: "center", gap: "2px" }}>
                    Open <ChevronRight size={12} />
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

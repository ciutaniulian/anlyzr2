import { ArrowRight, ChevronRight, Lightbulb, Plus, Sparkles } from "lucide-react";
import { useState } from "react";
import type { BusinessProject, ProjectDraft } from "../../domain/project";
import { Tooltip } from "../../components/ui/Tooltip";

interface WorkspaceHomeViewProps {
  projects: BusinessProject[];
  strongestProject?: BusinessProject;
  attentionCount?: number;
  onNavigate: (path: string) => void;
  onRunResearch?: (projectId: string) => Promise<BusinessProject>;
  onCreateProject?: (draft: ProjectDraft, destinationTabPath?: string) => Promise<void>;
}

export function WorkspaceHomeView({
  projects,
  onNavigate,
  onCreateProject,
}: WorkspaceHomeViewProps) {
  const [promptText, setPromptText] = useState("");
  const [selectedAction, setSelectedAction] = useState<"validate" | "research" | "pivot">("validate");
  const [activeTab, setActiveTab] = useState<"all" | "my" | "recent" | "templates">("all");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const suggestions = [
    { label: "AI invoice reconciliation", target: "Construction sub-contractors" },
    { label: "Campus roommate finder", target: "University students" },
    { label: "Local handyman marketplace", target: "Suburban homeowners" },
    { label: "Home fitness for busy parents", target: "Parents with young children" },
  ];

  const filteredProjects = projects.filter((p) => {
    if (activeTab === "my") return p.stage === "validation" || p.stage === "building" || p.stage === "demand_testing";
    if (activeTab === "recent") return true;
    return true;
  }).slice(0, activeTab === "recent" ? 3 : projects.length);

  async function handleAnalyzePrompt(customIdea?: string, customTarget?: string) {
    const ideaToSubmit = (customIdea || promptText).trim();
    if (!ideaToSubmit || isSubmitting) return;

    let targetProjectId = "";

    const ideaLower = ideaToSubmit.toLowerCase();
    if (ideaLower.includes("invoice reconciliation")) {
      const b2b = projects.find((p) => p.id === "proj-b2b");
      if (b2b) {
        targetProjectId = b2b.id;
      }
    }

    if (!targetProjectId) {
      const existingMatch = projects.find(
        (p) =>
          p.name.toLowerCase().includes(ideaLower) ||
          ideaLower.includes(p.name.toLowerCase())
      );
      if (existingMatch) {
        targetProjectId = existingMatch.id;
      }
    }

    const destinationPath = selectedAction === "validate" ? "/validate" : selectedAction === "research" ? "/research" : "/branches";

    if (targetProjectId) {
      onNavigate(`/projects/${targetProjectId}${destinationPath}`);
      return;
    }

    setIsSubmitting(true);
    try {
      if (onCreateProject) {
        await onCreateProject({ idea: ideaToSubmit, targetCustomer: customTarget || "Target audience" }, destinationPath);
      } else {
        onNavigate("/projects");
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  function stageLabel(stage: string) {
    return stage.replaceAll("_", " ");
  }

  return (
    <div className="workspace-home" style={{ display: "flex", flexDirection: "column", minHeight: "100%", margin: "-18px 0 -20px 0" }}>
      {/* Hero Section with Vibrant Gradient & Central Context Window */}
      <section
        className="workspace-home-hero"
        style={{
          padding: "48px 24px 60px 24px",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          textAlign: "center",
          position: "relative",
        }}
      >
        {/* Top Connector Badge */}
        <button
          type="button"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "8px",
            padding: "6px 16px",
            borderRadius: "999px",
            background: "rgba(255, 255, 255, 0.85)",
            backdropFilter: "blur(12px)",
            border: "1px solid rgba(255, 255, 255, 0.6)",
            fontSize: "12px",
            fontWeight: 600,
            color: "var(--ink)",
            marginBottom: "28px",
            cursor: "pointer",
            boxShadow: "0 4px 12px rgba(0, 0, 0, 0.04)",
          }}
          onClick={() => onNavigate("/settings")}
        >
          <Sparkles size={14} style={{ color: "var(--accent)" }} />
          <span>Demo integrations</span>
          <ArrowRight size={12} style={{ opacity: 0.6 }} />
        </button>

        {/* Hero Title */}
        <h1
          style={{
            fontSize: "36px",
            fontWeight: 800,
            letterSpacing: 0,
            margin: "0 0 28px 0",
            color: "var(--ink)",
            lineHeight: 1.2,
          }}
        >
          What business idea are we validating?
        </h1>

        {/* Central Context Window / Input Box */}
        <div
          style={{
            width: "100%",
            maxWidth: "680px",
            background: "rgba(255, 255, 255, 0.95)",
            backdropFilter: "blur(20px)",
            border: "1px solid rgba(255, 255, 255, 0.8)",
            borderRadius: "16px",
            padding: "16px 20px",
            boxShadow: "0 20px 40px rgba(31, 94, 255, 0.08), 0 1px 3px rgba(0,0,0,0.05)",
            display: "flex",
            flexDirection: "column",
            gap: "12px",
            transition: "box-shadow 0.2s ease, border-color 0.2s ease",
          }}
        >
          <textarea
            aria-label="Ask Analyzr prompt input"
            rows={2}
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
            }}
          />

          {/* Context Window Bottom Toolbar */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingTop: "8px", borderTop: "1px solid var(--surface-subtle)" }}>
            <button
              type="button"
              style={{
                background: "var(--surface-subtle)",
                border: "none",
                width: "32px",
                height: "32px",
                borderRadius: "8px",
                display: "grid",
                placeItems: "center",
                color: "var(--muted)",
                cursor: "pointer",
              }}
              title="Create new business scenario"
              aria-label="Create new business scenario"
              onClick={() => onNavigate("/projects")}
            >
              <Plus size={18} />
            </button>

            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <select
                aria-label="Select validation action"
                value={selectedAction}
                onChange={(e) => setSelectedAction(e.target.value as "validate" | "research" | "pivot")}
                style={{
                  background: "var(--surface-subtle)",
                  border: "none",
                  borderRadius: "8px",
                  padding: "6px 12px",
                  fontSize: "13px",
                  fontWeight: 600,
                  color: "var(--ink)",
                  cursor: "pointer",
                }}
              >
                <option value="validate">Validate</option>
                <option value="research">Research</option>
                <option value="pivot">Pivot</option>
              </select>

              <button
                type="button"
                className="primary-action"
                style={{ height: "34px", padding: "0 14px", fontSize: "13px", borderRadius: "8px", gap: "6px" }}
                disabled={!promptText.trim() || isSubmitting}
                onClick={() => void handleAnalyzePrompt()}
              >
                {isSubmitting ? "Analyzing..." : "Analyze"} <ArrowRight size={14} />
              </button>
            </div>
          </div>
        </div>

        {/* Text Suggestion Pills */}
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", justifyContent: "center", maxWidth: "680px", marginTop: "20px" }}>
          {suggestions.map((item) => (
            <button
              key={item.label}
              type="button"
              style={{
                background: "rgba(255, 255, 255, 0.75)",
                backdropFilter: "blur(8px)",
                border: "1px solid var(--line)",
                borderRadius: "999px",
                padding: "6px 14px",
                fontSize: "12px",
                color: "var(--ink)",
                cursor: "pointer",
                transition: "all 0.15s ease",
              }}
              onClick={() => {
                setPromptText(item.label);
                void handleAnalyzePrompt(item.label, item.target);
              }}
            >
              <Lightbulb size={13} /> {item.label}
            </button>
          ))}
        </div>
      </section>

      {/* Bottom Curved Surface Panel (Rising Panel Layout) */}
      <section
        style={{
          marginTop: "auto",
          background: "var(--surface)",
          borderTopLeftRadius: "24px",
          borderTopRightRadius: "24px",
          borderTop: "1px solid var(--line)",
          padding: "24px 28px 40px 28px",
          boxShadow: "0 -10px 30px rgba(0, 0, 0, 0.03)",
        }}
      >
        {/* Navigation & Filter Bar */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px", flexWrap: "wrap", gap: "12px" }}>
          <h2 className="section-heading">Validation projects</h2>
          <div style={{ display: "flex", gap: "6px", background: "var(--surface-subtle)", padding: "4px", borderRadius: "10px" }}>
            <button
              type="button"
              style={{
                padding: "6px 14px",
                borderRadius: "7px",
                border: "none",
                fontSize: "13px",
                fontWeight: 600,
                background: activeTab === "all" ? "var(--surface)" : "transparent",
                color: activeTab === "all" ? "var(--ink)" : "var(--muted)",
                boxShadow: activeTab === "all" ? "0 1px 3px rgba(0,0,0,0.06)" : "none",
                cursor: "pointer",
              }}
              onClick={() => setActiveTab("all")}
            >
              All
            </button>
            <button
              type="button"
              style={{
                padding: "6px 14px",
                borderRadius: "7px",
                border: "none",
                fontSize: "13px",
                fontWeight: 600,
                background: activeTab === "my" ? "var(--surface)" : "transparent",
                color: activeTab === "my" ? "var(--ink)" : "var(--muted)",
                boxShadow: activeTab === "my" ? "0 1px 3px rgba(0,0,0,0.06)" : "none",
                cursor: "pointer",
              }}
              onClick={() => setActiveTab("my")}
            >
              Active
            </button>
            <button
              type="button"
              style={{
                padding: "6px 14px",
                borderRadius: "7px",
                border: "none",
                fontSize: "13px",
                fontWeight: 600,
                background: activeTab === "recent" ? "var(--surface)" : "transparent",
                color: activeTab === "recent" ? "var(--ink)" : "var(--muted)",
                boxShadow: activeTab === "recent" ? "0 1px 3px rgba(0,0,0,0.06)" : "none",
                cursor: "pointer",
              }}
              onClick={() => setActiveTab("recent")}
            >
              Recent
            </button>
          </div>

          <button
            type="button"
            style={{
              background: "none",
              border: "none",
              color: "var(--accent)",
              fontSize: "13px",
              fontWeight: 600,
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: "4px",
            }}
            onClick={() => onNavigate("/projects")}
          >
            Browse all <ChevronRight size={14} />
          </button>
        </div>

        {/* Project Cards Grid */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: "16px" }}>
          {filteredProjects.map((project) => (
            <button
              key={project.id}
              type="button"
              style={{
                border: "1px solid var(--line)",
                borderRadius: "12px",
                background: "var(--surface)",
                padding: "16px",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                height: "160px",
                cursor: "pointer",
                transition: "all 0.18s ease",
                boxShadow: "0 2px 6px rgba(0, 0, 0, 0.02)",
                textAlign: "left",
                width: "100%",
              }}
              onClick={() => onNavigate(`/projects/${project.id}`)}
            >
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "8px" }}>
                  <span className={`status status-${project.health}`} style={{ fontSize: "11px", padding: "2px 8px" }}>
                    {stageLabel(project.stage)}
                  </span>
                  <Tooltip content="Confidence score (0-100%) represents validated evidence strength against customer & market risk.">
                    <strong style={{ fontSize: "12px", color: "var(--accent)" }}>{project.confidence}% conf.</strong>
                  </Tooltip>
                </div>
                <h3 style={{ fontSize: "15px", fontWeight: 700, margin: "0 0 4px 0", color: "var(--ink)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {project.name}
                </h3>
                <p style={{ fontSize: "13px", color: "var(--muted)", margin: 0, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", lineHeight: 1.4 }}>
                  {project.currentHypothesis.statement}
                </p>
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingTop: "10px", borderTop: "1px solid var(--surface-subtle)" }}>
                <Tooltip content="Structured decision verdict: Build (proceed), Test More (collect data), Pivot (change hypothesis), or Stop.">
                  <span style={{ fontSize: "12px", color: "var(--muted)" }}><strong>{project.decision.replaceAll("_", " ").toUpperCase()}</strong></span>
                </Tooltip>
                <span style={{ fontSize: "12px", color: "var(--accent)", fontWeight: 600, display: "inline-flex", alignItems: "center", gap: "2px" }}>
                  Inspect <ChevronRight size={12} />
                </span>
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

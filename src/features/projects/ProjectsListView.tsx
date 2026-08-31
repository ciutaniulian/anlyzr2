import { AlertCircle, ArrowRight, Boxes, Lightbulb, Loader2, Plus, Search } from "lucide-react";
import { useState } from "react";
import type { BusinessProject, ProjectDraft } from "../../domain/project";

interface ProjectsListViewProps {
  projects: BusinessProject[];
  onCreate: (draft: ProjectDraft) => Promise<void>;
  onOpen: (id: string) => void;
  error: string | null;
}

type VerdictFilter = "all" | "build" | "test_demand" | "pivot" | "research_more" | "pause" | "stop";

export function ProjectsListView({ projects, onCreate, onOpen, error }: ProjectsListViewProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [verdictFilter, setVerdictFilter] = useState<VerdictFilter>("all");
  const [isFormOpen, setIsFormOpen] = useState(false);

  // Compute summary stats
  const totalScenarios = projects.length;
  const inValidationCount = projects.filter((p) => p.stage === "validation" || p.stage === "demand_testing").length;
  const buildVerdictCount = projects.filter((p) => p.decision === "build").length;
  const avgConfidence = projects.length > 0 ? Math.round(projects.reduce((acc, p) => acc + p.confidence, 0) / projects.length) : 0;

  // Filter projects
  const filteredProjects = projects.filter((project) => {
    const matchesSearch =
      searchQuery.trim() === "" ||
      project.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      project.targetCustomer.toLowerCase().includes(searchQuery.toLowerCase()) ||
      project.currentHypothesis.statement.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesVerdict = verdictFilter === "all" || project.decision === verdictFilter;
    return matchesSearch && matchesVerdict;
  });

  return (
    <div className="project-stack" style={{ gap: "20px" }}>
      {/* Top Header & Overview Cards */}
      <section className="project-list-header" style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "16px" }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "6px" }}>
              <span className="chip" style={{ background: "var(--accent-soft)", color: "var(--accent)", fontWeight: 700 }}>
                <Boxes size={13} /> SCENARIOS
              </span>
            </div>
            <h1 style={{ fontSize: "24px", fontWeight: 800, margin: 0, letterSpacing: 0 }}>
              Business scenarios
            </h1>
            <p style={{ fontSize: "14px", color: "var(--muted)", margin: "4px 0 0 0" }}>
              Scan status, confidence, and the next decision.
            </p>
          </div>
          <button
            type="button"
            className="primary-action"
            onClick={() => setIsFormOpen((prev) => !prev)}
            style={{ padding: "10px 18px", fontSize: "13px", gap: "6px" }}
          >
            {isFormOpen ? "Close" : <><Plus size={16} /> New idea</>}
          </button>
        </div>

        {/* Quick Stats Grid */}
        <div className="summary-grid compact" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "12px" }}>
          <div className="panel" style={{ padding: "16px", background: "var(--surface)", borderRadius: "16px" }}>
            <span style={{ fontSize: "11.5px", color: "var(--muted)", letterSpacing: "0.3px" }}>Total</span>
            <strong style={{ display: "block", fontSize: "20px", fontWeight: 800 }}>{totalScenarios}</strong>
          </div>
          <div className="panel" style={{ padding: "16px", background: "var(--surface)", borderRadius: "16px" }}>
            <span style={{ fontSize: "11.5px", color: "var(--muted)", letterSpacing: "0.3px" }}>Validating</span>
            <strong style={{ display: "block", fontSize: "20px", fontWeight: 800, color: "var(--accent)" }}>{inValidationCount}</strong>
          </div>
          <div className="panel" style={{ padding: "16px", background: "var(--surface)", borderRadius: "16px" }}>
            <span style={{ fontSize: "11.5px", color: "var(--muted)", letterSpacing: "0.3px" }}>Build</span>
            <strong style={{ display: "block", fontSize: "20px", fontWeight: 800, color: "var(--good)" }}>{buildVerdictCount}</strong>
          </div>
          <div className="panel" style={{ padding: "16px", background: "var(--surface)", borderRadius: "16px" }}>
            <span style={{ fontSize: "11.5px", color: "var(--muted)", letterSpacing: "0.3px" }}>Avg. confidence</span>
            <strong style={{ display: "block", fontSize: "20px", fontWeight: 800 }}>{avgConfidence}%</strong>
          </div>
        </div>
      </section>

      {/* New Project Form */}
      {isFormOpen && <NewProjectForm onCreate={onCreate} error={error} />}

      {/* Main Scenarios List Panel */}
      <section className="panel" style={{ borderRadius: "16px" }}>
        <header className="panel-header" style={{ padding: "18px 24px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "14px" }}>
          <div>
            <h2 style={{ fontSize: "16px", margin: 0, fontWeight: 700 }}>Tracked scenarios</h2>
            <span style={{ fontSize: "12px", color: "var(--muted)" }}>
              {filteredProjects.length} of {projects.length}
            </span>
          </div>

          {/* Search & Verdict Filters */}
          <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
            <div style={{ position: "relative", minWidth: "220px" }}>
              <Search size={14} style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", color: "var(--muted)" }} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name, target, or hypothesis..."
                aria-label="Search scenarios by name, target, or hypothesis"
                style={{
                  padding: "8px 12px 8px 30px",
                  fontSize: "12px",
                  minHeight: "36px",
                  borderRadius: "8px",
                  border: "1px solid var(--line)",
                  background: "var(--surface)",
                  width: "100%",
                }}
              />
            </div>

            <div style={{ display: "flex", gap: "4px", background: "var(--surface-subtle)", padding: "3px", borderRadius: "8px", flexWrap: "wrap" }}>
              {(["all", "build", "test_demand", "pivot", "research_more", "pause", "stop"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setVerdictFilter(v)}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    padding: "6px 12px",
                    minHeight: "34px",
                    borderRadius: "6px",
                    border: "none",
                    fontSize: "11px",
                    fontWeight: 600,
                    letterSpacing: "0.4px",
                    background: verdictFilter === v ? "var(--surface)" : "transparent",
                    color: verdictFilter === v ? "var(--ink)" : "var(--muted)",
                    boxShadow: verdictFilter === v ? "0 1px 3px rgba(0,0,0,0.06)" : "none",
                    cursor: "pointer",
                  }}
                >
                  {v.replaceAll("_", " ")}
                </button>
              ))}
            </div>
          </div>
        </header>

        <div className="project-table" style={{ padding: "0 12px 12px 12px" }}>
          {filteredProjects.length === 0 && (
            <p className="empty-inline" style={{ padding: "32px 20px", textAlign: "center" }}>
              No scenarios match this view.
            </p>
          )}
          {filteredProjects.map((project) => (
            <button
              type="button"
              key={project.id}
              className="project-row"
              onClick={() => onOpen(project.id)}
              style={{
                textAlign: "left",
                width: "100%",
                padding: "14px 16px",
                borderRadius: "10px",
                margin: "4px 0",
                display: "grid",
                gridTemplateColumns: "minmax(240px, 2fr) minmax(180px, 1.5fr) 110px 110px 100px",
                alignItems: "center",
                gap: "16px",
                background: "var(--surface)",
                border: "1px solid var(--line)",
                cursor: "pointer",
              }}
            >
              <div style={{ minWidth: 0 }}>
                <strong style={{ display: "block", fontSize: "14px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: "var(--ink)" }}>
                  {project.name}
                </strong>
                <span style={{ display: "block", fontSize: "12px", color: "var(--muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", marginTop: "2px" }}>
                  {project.currentHypothesis.statement}
                </span>
              </div>

              <div style={{ minWidth: 0 }}>
                <span style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "var(--ink)" }}>
                  {project.targetCustomer}
                </span>
                <small style={{ fontSize: "11px", color: "var(--muted)" }}>
                  {project.evidence.length} evidence items · {project.experiments.length} experiments
                </small>
              </div>

              <div>
                <span className={`status status-${project.health}`} style={{ fontSize: "11px", padding: "3px 8px" }}>
                  {project.stage.replaceAll("_", " ")}
                </span>
              </div>

              <div style={{ textAlign: "right" }}>
                <span style={{ fontSize: "11.5px", color: "var(--muted)", letterSpacing: "0.3px", display: "block" }}>Verdict</span>
                <strong style={{ fontSize: "12px", letterSpacing: "0.5px", display: "block" }}>
                  {project.decision.replaceAll("_", " ").toUpperCase()}
                </strong>
              </div>

              <div style={{ textAlign: "right" }}>
                <strong style={{ fontSize: "14px", color: "var(--accent)" }}>
                  {project.confidence}%
                </strong>
                <span style={{ fontSize: "11.5px", color: "var(--muted)", display: "block" }}>confidence</span>
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

function NewProjectForm({
  onCreate,
  error,
  onClose,
}: {
  onCreate: (draft: ProjectDraft) => Promise<void>;
  error: string | null;
  onClose?: () => void;
}) {
  const [idea, setIdea] = useState("");
  const [targetCustomer, setTargetCustomer] = useState("");
  const [geographyContext, setGeographyContext] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const canSubmit = idea.trim().length >= 4 && !isSubmitting;

  const ideaTemplates = [
    { label: "AI invoice reconciliation", customer: "Construction sub-contractors", geo: "US regional firms" },
    { label: "AI campus roommate finder", customer: "University students", geo: "North America campuses" },
    { label: "Local handyman marketplace", customer: "Suburban homeowners", geo: "Suburban metros" },
  ];

  async function submit() {
    if (!canSubmit) return;
    setIsSubmitting(true);
    try {
      const combinedTarget = [targetCustomer.trim(), geographyContext.trim()].filter(Boolean).join(" · ") || "Target audience";
      await onCreate({ idea, targetCustomer: combinedTarget });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section className="panel create-panel" style={{ borderRadius: "16px", padding: "20px 24px", border: "1px solid var(--accent-soft)" }}>
      <header className="panel-header" style={{ marginBottom: "16px" }}>
        <div>
          <h2 style={{ fontSize: "16px", fontWeight: 700, margin: 0 }}>Analyze an idea</h2>
          <span style={{ fontSize: "13px", color: "var(--muted)" }}>Decide what to test next.</span>
        </div>
      </header>
      <form
        className="form-grid"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <label htmlFor="business-idea-input" style={{ display: "flex", justifyContent: "space-between", marginBottom: "6px" }}>
          <span>Business idea</span>
          <small style={{ color: idea.length >= 260 ? "var(--bad)" : "var(--muted)", fontWeight: 500 }}>
            {idea.length}/280
          </small>
        </label>
        <textarea
          id="business-idea-input"
            rows={3}
            maxLength={280}
            disabled={isSubmitting}
            placeholder="e.g. AI invoice reconciliation for contractors"
            value={idea}
            onChange={(event) => setIdea(event.target.value)}
            onKeyDown={(event) => {
              if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
                event.preventDefault();
                void submit();
              }
            }}
          />

        {/* Preset Idea Pills */}
        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginBottom: "4px" }}>
          <span style={{ fontSize: "11px", color: "var(--muted)", alignSelf: "center", marginRight: "4px" }}>Try:</span>
          {ideaTemplates.map((tmpl) => (
            <button
              key={tmpl.label}
              type="button"
              style={{
                fontSize: "11px",
                padding: "3px 10px",
                borderRadius: "14px",
                border: "1px solid var(--line)",
                background: "var(--surface)",
                cursor: "pointer",
              }}
              onClick={() => {
                setIdea(tmpl.label);
                setTargetCustomer(tmpl.customer);
                setGeographyContext(tmpl.geo);
              }}
            >
              <Lightbulb size={12} /> {tmpl.label}
            </button>
          ))}
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
          <label>
            <span>Target customer</span>
            <input
              maxLength={100}
              disabled={isSubmitting}
              placeholder="e.g. Construction controllers"
              value={targetCustomer}
              onChange={(event) => setTargetCustomer(event.target.value)}
              onKeyDown={(event) => {
                if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
                  event.preventDefault();
                  void submit();
                }
              }}
            />
          </label>

          <label>
            <span>Market context</span>
            <input
              maxLength={100}
              disabled={isSubmitting}
              placeholder="e.g. US regional firms"
              value={geographyContext}
              onChange={(event) => setGeographyContext(event.target.value)}
              onKeyDown={(event) => {
                if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
                  event.preventDefault();
                  void submit();
                }
              }}
            />
          </label>
        </div>

        {error && (
          <p className="error-line">
            <AlertCircle size={14} /> {error}
          </p>
        )}

        <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", marginTop: "8px" }}>
          {onClose && (
            <button type="button" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </button>
          )}
          <button type="submit" className="primary-create" disabled={!canSubmit}>
            {isSubmitting ? (
              <>
                <Loader2 className="spin" size={16} /> Creating scenario...
              </>
            ) : (
              <>
                Analyze this idea <ArrowRight size={16} />
              </>
            )}
          </button>
        </div>
      </form>
    </section>
  );
}

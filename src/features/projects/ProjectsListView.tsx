import {
  AlertCircle,
  ArrowRight,
  ArrowUpDown,
  Boxes,
  ChevronRight,
  Grid,
  LayoutList,
  Lightbulb,
  Loader2,
  Plus,
  Search,
} from "lucide-react";
import { useEffect, useState } from "react";
import type { BusinessProject, ProjectDraft } from "../../domain/project";
import type { TeamWorkspaceSummary } from "../../services/teamContracts";
import { httpTeamService } from "../../services/http/httpTeamService";
import { usesMockServices } from "../../services/serviceFactory";
import { EmptyState } from "../../components/ui/EmptyState";
import { ProvenanceBadge } from "../../components/ui/ProvenanceBadge";
import { Button } from "../../components/ui/Button";
import { decisionLabel } from "./projectCopy";

interface ProjectsListViewProps {
  projects: BusinessProject[];
  onCreate: (draft: ProjectDraft) => Promise<void>;
  onOpen: (id: string) => void;
  error: string | null;
}

type VerdictFilter = "all" | "active" | "build" | "test_demand" | "pivot" | "research_more" | "stop";
type SortField = "updated" | "confidence" | "name" | "stage";

export function ProjectsListView({ projects, onCreate, onOpen, error }: ProjectsListViewProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [verdictFilter, setVerdictFilter] = useState<VerdictFilter>("all");
  const [sortField, setSortField] = useState<SortField>("updated");
  const [sortAsc, setSortAsc] = useState(false);
  const [viewMode, setViewMode] = useState<"table" | "grid">("table");
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [workspaces, setWorkspaces] = useState<TeamWorkspaceSummary[]>([]);
  const [workspaceError, setWorkspaceError] = useState(false);

  async function loadWorkspaces() {
    setWorkspaceError(false);
    try {
      setWorkspaces(await httpTeamService.listWorkspaces());
    } catch {
      setWorkspaceError(true);
    }
  }

  useEffect(() => {
    if (!usesMockServices) void loadWorkspaces();
  }, []);

  function workspaceLabel(project: BusinessProject) {
    if (!project.workspaceOwnerId) return null;
    const workspace = workspaces.find((item) => item.ownerId === project.workspaceOwnerId);
    return workspace?.role === "owner" ? "My workspace" : workspace ? `${workspace.ownerName}'s workspace` : "Workspace";
  }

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
      (project.currentHypothesis?.statement ?? project.originalIdea).toLowerCase().includes(searchQuery.toLowerCase());

    if (verdictFilter === "all") return matchesSearch;
    if (verdictFilter === "active") return matchesSearch && project.stage !== "archived";
    return matchesSearch && project.decision === verdictFilter;
  });

  // Sort projects
  const sortedProjects = [...filteredProjects].sort((a, b) => {
    let comparison = 0;
    if (sortField === "confidence") {
      comparison = a.confidence - b.confidence;
    } else if (sortField === "name") {
      comparison = a.name.localeCompare(b.name);
    } else if (sortField === "stage") {
      comparison = a.stage.localeCompare(b.stage);
    } else {
      // updated / default order
      comparison = a.id.localeCompare(b.id);
    }
    return sortAsc ? comparison : -comparison;
  });

  function toggleSort(field: SortField) {
    if (sortField === field) {
      setSortAsc((prev) => !prev);
    } else {
      setSortField(field);
      setSortAsc(false);
    }
  }

  return (
    <div className="project-stack" style={{ gap: "20px" }}>
      {/* 1. Header & Summary Stats */}
      <section className="project-list-header" style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "16px" }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
              <span className="chip" style={{ background: "var(--accent-soft)", color: "var(--accent)", fontWeight: 700 }}>
                <Boxes size={13} /> SCENARIO LIBRARY
              </span>
            </div>
            <h1 style={{ fontSize: "24px", fontWeight: 800, margin: 0, letterSpacing: "-0.01em" }}>
              Business Scenarios
            </h1>
            <p style={{ fontSize: "14px", color: "var(--muted)", margin: "4px 0 0 0" }}>
              Evaluate validation conviction, evidence density, and the next decision across all projects.
            </p>
          </div>

          <Button
            type="button"
            variant="primary"
            icon={isFormOpen ? undefined : <Plus size={16} />}
            onClick={() => setIsFormOpen((prev) => !prev)}
            style={{ padding: "10px 18px", fontSize: "13px" }}
          >
            {isFormOpen ? "Cancel creation" : "New idea scenario"}
          </Button>
        </div>

        {/* Quick Stats Grid */}
        <div className="summary-grid compact" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "12px" }}>
          <div className="panel" style={{ padding: "14px 18px", background: "var(--surface)", borderRadius: "var(--radius, 12px)" }}>
            <span style={{ fontSize: "11.5px", color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.5px" }}>Total Scenarios</span>
            <strong className="tabular" style={{ display: "block", fontSize: "22px", fontWeight: 800, color: "var(--ink)", marginTop: "2px" }}>{totalScenarios}</strong>
          </div>
          <div className="panel" style={{ padding: "14px 18px", background: "var(--surface)", borderRadius: "var(--radius, 12px)" }}>
            <span style={{ fontSize: "11.5px", color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.5px" }}>In Active Validation</span>
            <strong className="tabular" style={{ display: "block", fontSize: "22px", fontWeight: 800, color: "var(--accent)", marginTop: "2px" }}>{inValidationCount}</strong>
          </div>
          <div className="panel" style={{ padding: "14px 18px", background: "var(--surface)", borderRadius: "var(--radius, 12px)" }}>
            <span style={{ fontSize: "11.5px", color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.5px" }}>Build Conviction</span>
            <strong className="tabular" style={{ display: "block", fontSize: "22px", fontWeight: 800, color: "var(--good, #34c759)", marginTop: "2px" }}>{buildVerdictCount}</strong>
          </div>
          <div className="panel" style={{ padding: "14px 18px", background: "var(--surface)", borderRadius: "var(--radius, 12px)" }}>
            <span style={{ fontSize: "11.5px", color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.5px" }}>Avg. Confidence</span>
            <strong className="tabular" style={{ display: "block", fontSize: "22px", fontWeight: 800, color: "var(--ink)", marginTop: "2px" }}>{avgConfidence}%</strong>
          </div>
        </div>
      </section>

      {/* 2. New Project Form (Collapsible) */}
      {isFormOpen && (
        <NewProjectForm
          onCreate={onCreate}
          error={error}
          onClose={() => setIsFormOpen(false)}
          workspaces={workspaces}
          workspaceError={workspaceError}
          onRetryWorkspaces={loadWorkspaces}
        />
      )}

      {/* 3. Main Scenarios Panel (Table / Grid) */}
      <section className="panel" style={{ borderRadius: "var(--radius-lg, 18px)", background: "var(--surface)", border: "1px solid var(--line)" }}>
        <header className="panel-header" style={{ padding: "18px 24px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "14px" }}>
          <div>
            <h2 style={{ fontSize: "16px", margin: 0, fontWeight: 700 }}>Tracked Scenarios</h2>
            <span style={{ fontSize: "12px", color: "var(--muted)" }}>
              Showing <strong className="tabular">{sortedProjects.length}</strong> of <strong className="tabular">{projects.length}</strong>
            </span>
          </div>

          {/* Search, Filter Pills & View Switcher */}
          <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
            <div style={{ position: "relative", minWidth: "220px" }}>
              <Search size={14} style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", color: "var(--muted)" }} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search scenario or hypothesis..."
                aria-label="Search scenarios"
                style={{
                  padding: "6px 12px 6px 30px",
                  fontSize: "12.5px",
                  minHeight: "34px",
                  borderRadius: "8px",
                  border: "1px solid var(--line)",
                  background: "var(--surface-solid, #ffffff)",
                  width: "100%",
                }}
              />
            </div>

            {/* Verdict Filter */}
            <div style={{ display: "flex", gap: "2px", background: "var(--surface-subtle)", padding: "3px", borderRadius: "8px", flexWrap: "wrap" }}>
              {(["all", "active", "build", "test_demand", "pivot", "stop"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setVerdictFilter(v)}
                  style={{
                    padding: "4px 10px",
                    borderRadius: "6px",
                    border: "none",
                    fontSize: "11.5px",
                    fontWeight: 600,
                    textTransform: "capitalize",
                    background: verdictFilter === v ? "var(--surface-solid, #ffffff)" : "transparent",
                    color: verdictFilter === v ? "var(--ink)" : "var(--muted)",
                    boxShadow: verdictFilter === v ? "0 1px 3px rgba(0,0,0,0.06)" : "none",
                    cursor: "pointer",
                  }}
                >
                  {v.replaceAll("_", " ")}
                </button>
              ))}
            </div>

            {/* View Mode Toggle */}
            <div style={{ display: "flex", gap: "2px", background: "var(--surface-subtle)", padding: "3px", borderRadius: "8px" }}>
              <button
                type="button"
                onClick={() => setViewMode("table")}
                aria-label="Table View"
                style={{
                  padding: "4px 8px",
                  borderRadius: "6px",
                  border: "none",
                  background: viewMode === "table" ? "var(--surface-solid, #ffffff)" : "transparent",
                  color: viewMode === "table" ? "var(--accent)" : "var(--muted)",
                  cursor: "pointer",
                  display: "grid",
                  placeItems: "center",
                }}
              >
                <LayoutList size={15} />
              </button>
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                aria-label="Grid View"
                style={{
                  padding: "4px 8px",
                  borderRadius: "6px",
                  border: "none",
                  background: viewMode === "grid" ? "var(--surface-solid, #ffffff)" : "transparent",
                  color: viewMode === "grid" ? "var(--accent)" : "var(--muted)",
                  cursor: "pointer",
                  display: "grid",
                  placeItems: "center",
                }}
              >
                <Grid size={15} />
              </button>
            </div>
          </div>
        </header>

        {sortedProjects.length === 0 ? (
          <div style={{ padding: "32px 24px" }}>
            <EmptyState
              compact
              title="No business scenarios match this filter"
              description="Clear your search or filter to see existing scenarios, or start a new project."
              actionLabel="Create scenario"
              onAction={() => setIsFormOpen(true)}
            />
          </div>
        ) : viewMode === "table" ? (
          /* High Density Table View */
          <div className="project-table" style={{ padding: "0 16px 16px 16px", overflowX: "auto", maxWidth: "100%" }}>
            <div style={{ minWidth: "780px" }}>
              {/* Table Header Row */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "minmax(240px, 2.2fr) 130px 140px 140px 140px 40px",
                gap: "12px",
                padding: "8px 16px",
                borderBottom: "1px solid var(--line)",
                fontSize: "11px",
                fontWeight: 700,
                color: "var(--muted)",
                textTransform: "uppercase",
                letterSpacing: "0.5px",
                alignItems: "center",
              }}
            >
              <button
                type="button"
                onClick={() => toggleSort("name")}
                style={{ background: "none", border: "none", padding: 0, font: "inherit", color: "inherit", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: "4px" }}
              >
                <span>Project / Active Hypothesis</span>
                <ArrowUpDown size={11} />
              </button>
              <button
                type="button"
                onClick={() => toggleSort("stage")}
                style={{ background: "none", border: "none", padding: 0, font: "inherit", color: "inherit", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: "4px" }}
              >
                <span>Stage</span>
                <ArrowUpDown size={11} />
              </button>
              <button
                type="button"
                onClick={() => toggleSort("confidence")}
                style={{ background: "none", border: "none", padding: 0, font: "inherit", color: "inherit", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: "4px" }}
              >
                <span>Confidence</span>
                <ArrowUpDown size={11} />
              </button>
              <span>Evidence</span>
              <span>Verdict</span>
              <span />
            </div>

            {/* Table Body Rows */}
            {sortedProjects.map((project) => (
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
                  gridTemplateColumns: "minmax(240px, 2.2fr) 130px 140px 140px 140px 40px",
                  alignItems: "center",
                  gap: "12px",
                  background: "var(--surface)",
                  border: "1px solid var(--line)",
                  cursor: "pointer",
                  transition: "all 0.14s ease",
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <strong style={{ display: "block", fontSize: "14px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: "var(--ink)" }}>
                    {project.name}
                  </strong>
                  {workspaceLabel(project) && <span style={{ display: "block", fontSize: "11px", color: "var(--muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{workspaceLabel(project)}</span>}
                  <span style={{ display: "block", fontSize: "12px", color: "var(--muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", marginTop: "2px" }}>
                    &ldquo;{project.currentHypothesis?.statement ?? project.originalIdea}&rdquo;
                  </span>
                </div>

                <div>
                  <span className={`status status-${project.health}`} style={{ fontSize: "11px", padding: "2px 8px" }}>
                    {project.stage.replaceAll("_", " ")}
                  </span>
                </div>

                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    <strong className="tabular" style={{ fontSize: "13.5px", color: "var(--accent)" }}>
                      {project.confidence}%
                    </strong>
                    <ProvenanceBadge state={project.evidence.some((evidence) => evidence.status === "verified") ? "verified" : "unverified"} />
                  </div>
                </div>

                <div>
                  <span className="tabular" style={{ fontSize: "12px", color: "var(--ink)", fontWeight: 600, display: "block" }}>
                    {project.evidence.length} items
                  </span>
                  <small className="tabular" style={{ fontSize: "11px", color: "var(--muted)" }}>
                    {project.sources.length} sources
                  </small>
                </div>

                <div>
                  <strong style={{ fontSize: "12px", letterSpacing: "0.4px", color: "var(--ink)", display: "block" }}>
                    {decisionLabel(project.decision)}
                  </strong>
                </div>

                <div style={{ textAlign: "right", color: "var(--muted)" }}>
                  <ChevronRight size={16} />
                </div>
              </button>
            ))}
            </div>
          </div>
        ) : (
          /* Card Grid View */
          <div style={{ padding: "0 24px 24px 24px", display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: "16px" }}>
            {sortedProjects.map((project) => (
              <button
                key={project.id}
                type="button"
                onClick={() => onOpen(project.id)}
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
                  width: "100%",
                }}
              >
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                    <span className={`status status-${project.health}`} style={{ fontSize: "11px", padding: "2px 8px" }}>
                      {project.stage.replaceAll("_", " ")}
                    </span>
                    <strong className="tabular" style={{ fontSize: "12.5px", color: "var(--accent)" }}>{project.confidence}% conf.</strong>
                  </div>
                  <h3 style={{ fontSize: "15px", fontWeight: 700, margin: "0 0 4px 0", color: "var(--ink)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {project.name}
                  </h3>
                  {workspaceLabel(project) && <span style={{ display: "block", fontSize: "11px", color: "var(--muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{workspaceLabel(project)}</span>}
                  <p style={{ fontSize: "12.5px", color: "var(--muted)", margin: 0, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", lineHeight: 1.45 }}>
                    {project.currentHypothesis?.statement ?? project.originalIdea}
                  </p>
                </div>

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingTop: "10px", borderTop: "1px solid var(--line-subtle, rgba(0,0,0,0.06))" }}>
                  <span style={{ fontSize: "11.5px", color: "var(--muted)" }}>
                    Verdict: <strong style={{ color: "var(--ink)" }}>{decisionLabel(project.decision)}</strong>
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

function NewProjectForm({
  onCreate,
  error,
  onClose,
  workspaces,
  workspaceError,
  onRetryWorkspaces,
}: {
  onCreate: (draft: ProjectDraft) => Promise<void>;
  error: string | null;
  onClose?: () => void;
  workspaces: TeamWorkspaceSummary[];
  workspaceError: boolean;
  onRetryWorkspaces: () => Promise<void>;
}) {
  const [idea, setIdea] = useState("");
  const [targetCustomer, setTargetCustomer] = useState("");
  const [geographyContext, setGeographyContext] = useState("");
  const [workspaceOwnerId, setWorkspaceOwnerId] = useState("");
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
      const trimmedTarget = targetCustomer.trim();
      const trimmedGeography = geographyContext.trim();
      await onCreate({
        idea,
        targetCustomer: trimmedTarget,
        ...(trimmedGeography ? { geography: trimmedGeography } : {}),
        ...(workspaceOwnerId ? { workspaceOwnerId } : {}),
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section className="panel create-panel" style={{ borderRadius: "16px", padding: "20px 24px", border: "1px solid var(--accent)" }}>
      <header className="panel-header" style={{ marginBottom: "16px" }}>
        <div>
          <h2 style={{ fontSize: "16px", fontWeight: 700, margin: 0 }}>Create a new business validation scenario</h2>
          <span style={{ fontSize: "13px", color: "var(--muted)" }}>Start logging evidence, hypotheses, and tests.</span>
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
          placeholder="e.g. Automated lien waiver and invoice reconciliation for commercial subcontractors"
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
          <span style={{ fontSize: "11px", color: "var(--muted)", alignSelf: "center", marginRight: "4px" }}>Try template:</span>
          {ideaTemplates.map((tmpl) => (
            <button
              key={tmpl.label}
              type="button"
              style={{
                fontSize: "11.5px",
                padding: "3px 10px",
                borderRadius: "14px",
                border: "1px solid var(--line)",
                background: "var(--surface)",
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: "4px",
              }}
              onClick={() => {
                setIdea(tmpl.label);
                setTargetCustomer(tmpl.customer);
                setGeographyContext(tmpl.geo);
              }}
            >
              <Lightbulb size={12} style={{ color: "var(--accent)" }} /> {tmpl.label}
            </button>
          ))}
        </div>

        <details open={Boolean(targetCustomer || geographyContext)} style={{ border: "1px solid var(--line)", borderRadius: "10px", padding: "10px 12px", background: "var(--surface-subtle, rgba(0,0,0,0.02))" }}>
          <summary style={{ cursor: "pointer", fontSize: "12.5px", fontWeight: 600, color: "var(--accent)" }}>
            + Add target audience &amp; geography (optional)
          </summary>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px", marginTop: "10px" }}>
            <label>
              <span>Target customer / ICP</span>
              <input
                maxLength={100}
                disabled={isSubmitting}
                placeholder="e.g. Construction controllers"
                value={targetCustomer}
                onChange={(event) => setTargetCustomer(event.target.value)}
              />
            </label>

            <label>
              <span>Market / Geography context</span>
              <input
                maxLength={100}
                disabled={isSubmitting}
                placeholder="e.g. US regional firms"
                value={geographyContext}
                onChange={(event) => setGeographyContext(event.target.value)}
              />
            </label>
          </div>
        </details>

        {workspaces.some((workspace) => workspace.role !== "owner" && workspace.permissions.includes("PROJECT_WRITE")) && (
          <label>
            <span>Create in workspace</span>
            <select value={workspaceOwnerId} disabled={isSubmitting} onChange={(event) => setWorkspaceOwnerId(event.target.value)}>
              <option value="">My workspace</option>
              {workspaces.filter((workspace) => workspace.role !== "owner" && workspace.permissions.includes("PROJECT_WRITE")).map((workspace) => (
                <option key={workspace.ownerId} value={workspace.ownerId}>{workspace.ownerName}'s Team workspace</option>
              ))}
            </select>
          </label>
        )}
        {workspaceError && <p role="alert">Could not load Team workspaces. <button type="button" onClick={() => void onRetryWorkspaces()}>Retry</button></p>}

        {error && (
          <p className="error-line">
            <AlertCircle size={14} /> {error}
          </p>
        )}

        <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", marginTop: "8px" }}>
          {onClose && (
            <Button type="button" variant="secondary" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
          )}
          <Button type="submit" variant="primary" disabled={!canSubmit}>
            {isSubmitting ? (
              <>
                <Loader2 className="spin" size={15} /> Creating scenario...
              </>
            ) : (
              <>
                Analyze this idea <ArrowRight size={15} />
              </>
            )}
          </Button>
        </div>
      </form>
    </section>
  );
}

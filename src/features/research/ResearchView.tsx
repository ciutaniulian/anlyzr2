import {
  Building2,
  DollarSign,
  ExternalLink,
  FileText,
  Loader2,
  RefreshCw,
  TrendingUp,
  Users,
} from "lucide-react";
import { useState } from "react";
import type { EvidenceDimension } from "../../domain/evidence";
import type { BusinessProject } from "../../domain/project";
import { AiProgressDialog, type AiProgressStage } from "../../components/ui/AiProgressDialog";
import { Button } from "../../components/ui/Button";
import { DropdownSelect } from "../../components/ui/DropdownSelect";
import { ProvenanceBadge } from "../../components/ui/ProvenanceBadge";
import { useResearchStatus } from "../../hooks/useResearchStatus";
import { usesMockServices } from "../../services/serviceFactory";
import { getProjectPipelineStatus, setPipelineSectionStatus } from "../workspace/initialAnalysisPipeline";

type ResearchMode = "synthetic" | "verified";

interface ResearchViewProps {
  project: BusinessProject;
  isWorking?: boolean;
  onRunResearch?: (projectId: string, options?: { provider?: ResearchMode; focus?: string }) => Promise<BusinessProject>;
  onNavigate?: (path: string) => void;
}

const researchStages: AiProgressStage[] = [
  { id: "research", label: "Running research and saving findings" },
];

const sections: { title: string; icon: typeof TrendingUp; dimensions: EvidenceDimension[]; empty: string }[] = [
  {
    title: "Market Landscape", icon: TrendingUp, dimensions: ["market", "demand", "acquisition"],
    empty: "No cited findings on the market, demand, or acquisition yet.",
  },
  {
    title: "Customer & Persona", icon: Users, dimensions: ["customer_problem"],
    empty: "No cited customer problems yet.",
  },
  {
    title: "Competitors & Alternatives", icon: Building2, dimensions: ["differentiation"],
    empty: "No cited findings on competing products or alternatives yet.",
  },
  {
    title: "Pricing & Unit Economics", icon: DollarSign, dimensions: ["willingness_to_pay", "economics"],
    empty: "No cited pricing or economics benchmarks yet.",
  },
];

function sourceLink(value?: string) {
  if (!value) return;
  try {
    const url = new URL(value);
    if (["http:", "https:"].includes(url.protocol) && !url.username && !url.password) return url.href;
  } catch {
    return;
  }
}

function citedFindings(project: BusinessProject) {
  const sources = new Map(project.sources.map(source => [source.id, source]));
  return project.evidence.flatMap(evidence => {
    if (evidence.kind !== "external_research" || evidence.status === "synthetic" || evidence.status === "failed") return [];
    const source = sources.get(evidence.sourceId ?? "");
    const url = sourceLink(source?.url);
    if (!source || !url || source.status === "synthetic" || source.status === "failed") return [];
    return [{ evidence, source, url }];
  });
}

export function ResearchView({ project, isWorking, onRunResearch, onNavigate }: ResearchViewProps) {
  const { status, error: statusError, refresh: refreshStatus } = useResearchStatus();
  const [providerMode, setProviderMode] = useState<ResearchMode>(usesMockServices ? "synthetic" : "verified");
  const [isResearchRunning, setIsResearchRunning] = useState(false);
  const [researchError, setResearchError] = useState<string | null>(null);
  const [completion, setCompletion] = useState<{ mode: ResearchMode; addedEvidence: number; sources: number } | null>(null);
  const findings = citedFindings(project);
  const syntheticEvidence = project.evidence.filter(item => item.status === "synthetic");
  const pipelineStatus = getProjectPipelineStatus(project.id);
  const externalUnavailable = providerMode === "verified" && status?.externalAvailable !== true;
  const runDisabled = isWorking || isResearchRunning || externalUnavailable;

  async function handleExecuteResearch() {
    if (!onRunResearch || runDisabled) return;
    setIsResearchRunning(true);
    setResearchError(null);
    setCompletion(null);
    try {
      const result = await onRunResearch(project.id, { provider: providerMode });
      const previousIds = new Set(project.evidence.map(item => item.id));
      const newEvidence = result.evidence.filter(item => !previousIds.has(item.id));
      const newSources = citedFindings(result).filter(({ evidence }) => !previousIds.has(evidence.id));
      setPipelineSectionStatus(project.id, "research", "completed");
      setCompletion({
        mode: providerMode,
        addedEvidence: newEvidence.length,
        sources: new Set(newSources.map(({ url }) => url)).size,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Research failed. Retry the run.";
      setPipelineSectionStatus(project.id, "research", "pending_retry", message);
      setResearchError(message);
    } finally {
      setIsResearchRunning(false);
    }
  }

  const configurationMessage = usesMockServices
    ? "Demo workspace. External research requires a server workspace."
    : statusError || (!status ? "Checking external research configuration…" : status.externalAvailable
      ? "External search is configured. Each run checks provider connectivity."
      : "External search is unavailable. Configure Bedrock web search or Tavily on the server.");

  return (
    <div className="workspace-stack" style={{ gap: "20px" }}>
      <section className="panel" style={{ padding: "16px 20px", borderRadius: "14px" }}>
        <div className="row-between" style={{ gap: "14px", flexWrap: "wrap" }}>
          <div>
            <h2 style={{ margin: 0, fontSize: "15px", fontWeight: 600 }}>Market & Competitor Research</h2>
            <p style={{ color: "var(--muted)", margin: "4px 0 0", fontSize: "13px" }}>{configurationMessage}</p>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
            {!usesMockServices && status?.externalAvailable !== true && (
              <Button variant="secondary" onClick={refreshStatus}>Check configuration</Button>
            )}
            <DropdownSelect
              size="sm"
              value={providerMode}
              onChange={value => setProviderMode(value as ResearchMode)}
              options={[
                { value: "verified", label: "External Research" },
                { value: "synthetic", label: "Synthetic Discovery" },
              ]}
              ariaLabel="Research Provider Mode"
            />
            {onRunResearch && (
              <Button
                type="button"
                variant="secondary"
                disabled={runDisabled}
                icon={isResearchRunning ? <Loader2 className="spin" size={14} /> : <RefreshCw size={14} />}
                onClick={() => void handleExecuteResearch()}
              >
                {isResearchRunning ? "Running research…" : providerMode === "verified" ? "Run external research" : "Run synthetic research"}
              </Button>
            )}
          </div>
        </div>
      </section>

      {(researchError || pipelineStatus?.research === "pending_retry") && (
        <p role="alert">{researchError || pipelineStatus?.errors.research || "Initial research needs to be retried."}</p>
      )}

      {findings.length === 0 ? (
        <section className="panel" style={{ padding: "20px" }}>
          <h2 style={{ margin: 0 }}>No cited research yet</h2>
          <p style={{ marginBottom: 0, color: "var(--muted)" }}>
            Run external research to look for public findings on this market, customer problems, alternatives, and pricing.
          </p>
        </section>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 340px), 1fr))", gap: "20px" }}>
          {sections.map(({ title, icon: Icon, dimensions, empty }) => {
            const entries = new Map<string, (typeof findings)[number]>();
            for (const finding of findings) {
              const key = finding.url;
              if (dimensions.includes(finding.evidence.dimension) && !entries.has(key)) entries.set(key, finding);
            }
            return (
              <section className="panel" key={title} style={{ borderRadius: "14px" }}>
                <header className="panel-header" style={{ padding: "16px 20px" }}>
                  <h2 style={{ fontSize: "15px", margin: 0, display: "flex", alignItems: "center", gap: "8px" }}>
                    <Icon size={16} color="var(--accent)" /> {title}
                  </h2>
                </header>
                <div className="card-list" style={{ padding: "0 20px 20px", display: "grid", gap: "10px" }}>
                  {entries.size === 0 && <p className="empty-inline">{empty}</p>}
                  {[...entries.values()].map(({ evidence, source, url }) => (
                    <article className="data-card" key={evidence.id} style={{ padding: "12px 14px" }}>
                      <div className="row-between" style={{ gap: "8px", flexWrap: "wrap" }}>
                        <a href={url} target="_blank" rel="noopener noreferrer">
                          {source.title} <ExternalLink size={12} aria-hidden="true" />
                        </a>
                        <ProvenanceBadge state={source.status === "discovered" ? "inferred" : source.status} />
                      </div>
                      <p style={{ margin: "8px 0 4px", overflowWrap: "anywhere" }}>{evidence.summary}</p>
                      <small style={{ color: "var(--muted)" }}>{source.publisher}</small>
                    </article>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {onNavigate && project.currentHypothesis?.unresolvedQuestion && (
        <section className="panel row-between" style={{ padding: "16px 20px", gap: "12px", flexWrap: "wrap" }}>
          <span><strong>Open question</strong> {project.currentHypothesis.unresolvedQuestion}</span>
          <Button variant="secondary" onClick={() => onNavigate("/projects/" + project.id + "/validate")}>Test with buyers</Button>
        </section>
      )}

      {syntheticEvidence.length > 0 && (
        <details className="panel" style={{ padding: "16px 20px", borderRadius: "14px" }}>
          <summary><FileText size={14} aria-hidden="true" /> Simulation notes ({syntheticEvidence.length})</summary>
          <ul>
            {syntheticEvidence.map(item => <li key={item.id}>{item.summary}</li>)}
          </ul>
        </details>
      )}

      <AiProgressDialog
        isOpen={isResearchRunning || completion !== null}
        title="Running market research"
        subtitle={providerMode === "synthetic" ? "Generating hypotheses for testing" : "Searching for public sources"}
        stages={researchStages}
        currentStageIndex={0}
        isComplete={completion !== null}
        completionSummary={completion ? {
          title: completion.mode === "synthetic" ? "Synthetic research complete" : "Market research complete",
          summaryText: completion.mode === "synthetic" ? "Simulation notes are ready to review." : "Review each finding with its source.",
          metrics: [
            { label: "New Evidence", value: "+" + completion.addedEvidence },
            ...(completion.mode === "verified" ? [{ label: "Sources cited", value: String(completion.sources) }] : []),
          ],
        } : undefined}
        completeActionLabel="Inspect findings"
        onCompleteAction={() => setCompletion(null)}
        onClose={completion ? () => setCompletion(null) : undefined}
      />
    </div>
  );
}

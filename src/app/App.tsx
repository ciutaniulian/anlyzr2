import { useEffect, useMemo, useState } from "react";
import { AnalysisComposer } from "../components/analysis/AnalysisComposer";
import { CompetitorDetailModal } from "../components/analysis/CompetitorDetailModal";
import { CompetitorList } from "../components/analysis/CompetitorList";
import { ExportModal } from "../components/analysis/ExportModal";
import { LoadingPipeline } from "../components/analysis/LoadingPipeline";
import { ReportHeader } from "../components/analysis/ReportHeader";
import { SourceDetailModal } from "../components/analysis/SourceDetailModal";
import { SourceList } from "../components/analysis/SourceList";
import { SwotAddModal } from "../components/analysis/SwotAddModal";
import { SwotGrid } from "../components/analysis/SwotGrid";
import { WorkshopModal } from "../components/analysis/WorkshopModal";
import { ReportsView } from "../components/views/ReportsView";
import { SettingsView } from "../components/views/SettingsView";
import { SourcesView } from "../components/views/SourcesView";
import { UpgradeModal } from "../components/views/UpgradeModal";
import { AppShell } from "../components/shell/AppShell";
import { Badge } from "../components/ui/Badge";
import { Panel } from "../components/ui/Panel";
import { mockAnalyses } from "../data/mockAnalyses";
import { listAnalyses, runMockAnalysis } from "../services/analysisService";
import type { Analysis, AnalysisDraft, Competitor, PageView, Source, SwotItem, UserSubscription, WorkshopToolType } from "../types/analysis";

export function App() {
  const [analyses, setAnalyses] = useState<Analysis[]>(mockAnalyses);
  const [active, setActive] = useState<Analysis | null>(mockAnalyses[0]);
  const [activePage, setActivePage] = useState<PageView>("workspace");
  const [subscription, setSubscription] = useState<UserSubscription>({
    tier: "free",
    creditsRemaining: 18,
    totalCredits: 25,
  });

  const [isRunning, setIsRunning] = useState(false);
  const [pipelineIndex, setPipelineIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);

  // Modal active states
  const [selectedCompetitor, setSelectedCompetitor] = useState<Competitor | null>(null);
  const [selectedSource, setSelectedSource] = useState<Source | null>(null);
  const [isSwotAddOpen, setIsSwotAddOpen] = useState(false);
  const [activeWorkshopTool, setActiveWorkshopTool] = useState<WorkshopToolType | null>(null);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isUpgradeOpen, setIsUpgradeOpen] = useState(false);

  useEffect(() => {
    listAnalyses().then((items) => setAnalyses(items));
  }, []);

  useEffect(() => {
    if (!isRunning) return;
    const timer = window.setInterval(() => {
      setPipelineIndex((index) => (index >= 3 ? 3 : index + 1));
    }, 340);
    return () => window.clearInterval(timer);
  }, [isRunning]);

  const activeSources = active?.sources.length ?? 0;
  const activeCompetitors = active?.competitors.length ?? 0;

  const topline = useMemo(
    () => [
      ["Analyses", analyses.length.toString()],
      ["Sources", activeSources.toString()],
      ["Competitors", activeCompetitors.toString()],
      ["Tier", subscription.tier.toUpperCase()],
    ],
    [analyses.length, activeCompetitors, activeSources, subscription.tier],
  );

  async function handleSubmit(draft: AnalysisDraft) {
    if (subscription.creditsRemaining <= 0) {
      setIsUpgradeOpen(true);
      return;
    }

    setError(null);
    setIsRunning(true);
    setPipelineIndex(0);
    try {
      const result = await runMockAnalysis(draft);
      setAnalyses((items) => [result, ...items]);
      setActive(result);
      setActivePage("workspace");
      setSubscription((prev) => ({
        ...prev,
        creditsRemaining: Math.max(0, prev.creditsRemaining - 1),
      }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The mock analysis failed.");
    } finally {
      setIsRunning(false);
    }
  }

  function handleAddSwotItem(newItem: Omit<SwotItem, "id">) {
    if (!active) return;
    const updatedSwotItem: SwotItem = {
      ...newItem,
      id: `custom-swot-${Date.now()}`,
    };
    const updatedAnalysis: Analysis = {
      ...active,
      swot: [updatedSwotItem, ...active.swot],
    };
    setActive(updatedAnalysis);
    setAnalyses((prev) => prev.map((item) => (item.id === active.id ? updatedAnalysis : item)));
  }

  function handleSelectReport(item: Analysis) {
    setActive(item);
    setActivePage("workspace");
  }

  function handleNewBrief() {
    setActive(null);
    setActivePage("workspace");
  }

  const isDashboardView = Boolean(activePage === "workspace" && active && !isRunning);

  return (
    <AppShell
      analyses={analyses}
      activeId={active?.id ?? null}
      activePage={activePage}
      isDashboardView={isDashboardView}
      subscription={subscription}
      onSelect={handleSelectReport}
      onNavigate={(page) => setActivePage(page)}
      onNew={handleNewBrief}
      onOpenUpgrade={() => setIsUpgradeOpen(true)}
    >
      {/* PAGE 1: WORKSPACE (Prompt Entry View / Dashboard View) */}
      {activePage === "workspace" && (
        <>
          {/* MODE A: ENTRY PROMPT VIEW */}
          {!isDashboardView && !isRunning && (
            <div className="entry-prompt-stage">
              <section className="metric-strip" aria-label="Workspace metrics">
                {topline.map(([label, value]) => (
                  <div key={label}>
                    <span>{label}</span>
                    <strong>{value}</strong>
                  </div>
                ))}
              </section>

              <AnalysisComposer
                isRunning={isRunning}
                error={error}
                userTier={subscription.tier}
                onSubmit={handleSubmit}
                onRequireUpgrade={() => setIsUpgradeOpen(true)}
              />
            </div>
          )}

          {/* LOADING PIPELINE */}
          {isRunning && (
            <div className="loading-pipeline-stage">
              <LoadingPipeline activeIndex={pipelineIndex} />
            </div>
          )}

          {/* MODE B: ANALYSIS DASHBOARD VIEW */}
          {isDashboardView && active && (
            <div className="dashboard-stage" key={active.id}>
              <div className="workspace-grid">
                <div className="main-column">
                  <ReportHeader
                    analysis={active}
                    onReset={() => setActive(null)}
                    onOpenExport={() => setIsExportOpen(true)}
                  />
                  <SwotGrid
                    analysis={active}
                    onOpenAddSwot={() => setIsSwotAddOpen(true)}
                  />
                  <CompetitorList
                    analysis={active}
                    onSelectCompetitor={setSelectedCompetitor}
                  />
                </div>
                <aside className="right-rail">
                  <SourceList
                    analysis={active}
                    onSelectSource={setSelectedSource}
                  />
                  <Panel title="Idea workshop" meta={<Badge tone="blue">Discuss</Badge>}>
                    <div className="workshop-panel">
                      <p className="workshop-prompt">Turn this validation into a sharper venture brief.</p>
                      <div className="workshop-list">
                        <button type="button" onClick={() => setActiveWorkshopTool("positioning")}>
                          <strong>Improve positioning</strong>
                          <span>Narrow the wedge, buyer, and promise.</span>
                        </button>
                        <button type="button" onClick={() => setActiveWorkshopTool("risks")}>
                          <strong>Challenge assumptions</strong>
                          <span>Pressure-test risks before building.</span>
                        </button>
                        <button type="button" onClick={() => setActiveWorkshopTool("roadmap")}>
                          <strong>Plan next evidence</strong>
                          <span>Define interviews, sources, and experiments.</span>
                        </button>
                      </div>
                    </div>
                  </Panel>
                </aside>
              </div>
            </div>
          )}
        </>
      )}

      {/* PAGE 2: REPORTS LIBRARY */}
      {activePage === "reports" && (
        <ReportsView
          analyses={analyses}
          onOpenAnalysis={handleSelectReport}
          onNew={handleNewBrief}
        />
      )}

      {/* PAGE 3: SOURCES LEDGER */}
      {activePage === "sources" && (
        <SourcesView
          analyses={analyses}
          onSelectSource={setSelectedSource}
        />
      )}

      {/* PAGE 4: SETTINGS & PREFERENCES */}
      {activePage === "settings" && (
        <SettingsView
          onResetMockData={() => {
            setAnalyses(mockAnalyses);
            setActive(mockAnalyses[0]);
            setActivePage("workspace");
          }}
        />
      )}

      {/* MODALS */}
      <CompetitorDetailModal
        competitor={selectedCompetitor}
        onClose={() => setSelectedCompetitor(null)}
      />
      <SourceDetailModal
        source={selectedSource}
        onClose={() => setSelectedSource(null)}
      />
      <SwotAddModal
        isOpen={isSwotAddOpen}
        onClose={() => setIsSwotAddOpen(false)}
        onAdd={handleAddSwotItem}
      />
      <WorkshopModal
        toolType={activeWorkshopTool}
        analysis={active}
        onClose={() => setActiveWorkshopTool(null)}
      />
      <ExportModal
        analysis={isExportOpen ? active : null}
        onClose={() => setIsExportOpen(false)}
      />
      <UpgradeModal
        isOpen={isUpgradeOpen}
        onClose={() => setIsUpgradeOpen(false)}
        onUpgrade={(tier) => {
          setSubscription({
            tier,
            creditsRemaining: tier === "enterprise" ? 999 : 25,
            totalCredits: tier === "enterprise" ? 999 : 25,
          });
        }}
      />
    </AppShell>
  );
}


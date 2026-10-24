import { useEffect } from "react";
import { Globe, ShieldCheck } from "lucide-react";
import { useResearchStatus } from "../../../hooks/useResearchStatus";

// Previous versions saved an unused provider key in browser storage. Remove it
// when Settings opens so a secret is not left on the device.
const LEGACY_TAVILY_API_KEY_STORAGE = "anlyzr_tavily_api_key";
const LEGACY_RESEARCH_PROVIDER_STORAGE = "anlyzr_research_provider";

export function TavilyConfiguratorSection() {
  const { status, error, refresh } = useResearchStatus();
  useEffect(() => {
    localStorage.removeItem(LEGACY_TAVILY_API_KEY_STORAGE);
    localStorage.removeItem(LEGACY_RESEARCH_PROVIDER_STORAGE);
  }, []);

  return (
    <section className="panel" aria-label="External Market Intelligence">
      <header className="panel-header">
        <div>
          <h2>External Market Intelligence</h2>
          <span>Research sources are selected for each project run</span>
        </div>
        <span
          className={`status status-phrase ${
            error
              ? "status-weak"
              : !status
              ? "status-unknown"
              : status.externalAvailable
              ? "status-promising"
              : "status-unknown"
          }`}
        >
          Server managed · {error ? "Not verified" : !status ? "Checking" : status.externalAvailable ? "Configured" : "External unavailable"}
        </span>
      </header>
      <div className="panel-body" style={{ display: "flex", flexDirection: "column", gap: "12px", padding: "20px" }}>
        <p style={{ margin: 0, display: "flex", gap: "8px", alignItems: "flex-start" }}>
          <Globe size={18} aria-hidden="true" />
          Choose external research or synthetic research in a project's Research tab. External research reports an error if the server cannot return usable cited sources.
        </p>
        <p style={{ margin: 0, display: "flex", gap: "8px", alignItems: "flex-start" }}>
          <ShieldCheck size={18} aria-hidden="true" />
          Research access is configured by the server operator. This page cannot connect an individual API key. Configuration does not verify live provider connectivity; an external run must return usable cited sources.
        </p>
        {error && <p role="alert">{error}</p>}
        <button type="button" className="btn-secondary" onClick={refresh}>Refresh research configuration</button>
      </div>
    </section>
  );
}

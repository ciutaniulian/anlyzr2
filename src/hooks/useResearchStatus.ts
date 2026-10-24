import { useEffect, useState } from "react";
import { httpFetch } from "../services/http/httpClient";
import { usesMockServices } from "../services/serviceFactory";

export interface ResearchStatus {
  state: "configured" | "unavailable";
  externalAvailable: boolean;
  syntheticAvailable: boolean;
}

export function useResearchStatus() {
  const [status, setStatus] = useState<ResearchStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setError(null);
    setStatus(null);
    if (usesMockServices) {
      setStatus({ state: "unavailable", externalAvailable: false, syntheticAvailable: true });
      return;
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => {
      if (active) setError("The research configuration check timed out. Retry the check.");
      controller.abort();
    }, 5000);
    void httpFetch<ResearchStatus>("/api/research/status", { signal: controller.signal }).then(result => {
      if (!result || !["configured", "unavailable"].includes(result.state)
        || typeof result.externalAvailable !== "boolean" || result.externalAvailable !== (result.state === "configured")
        || typeof result.syntheticAvailable !== "boolean") throw new Error("Invalid research configuration response.");
      if (active && !controller.signal.aborted) setStatus(result);
    }).catch((caught: unknown) => {
      if (active && !controller.signal.aborted) setError(caught instanceof Error ? caught.message : "Could not check research configuration.");
    }).finally(() => clearTimeout(timeout));
    return () => { active = false; clearTimeout(timeout); controller.abort(); };
  }, [attempt]);
  return { status, error, refresh: () => setAttempt(value => value + 1) };
}

import { useEffect, useState } from "react";
import { getSharedReport } from "../../services/reportService";
import type { SharedReport } from "./reportTypes";
import { ValidationDossierView } from "./ValidationDossierView";

export function SharedReportPage() {
  const [report, setReport] = useState<SharedReport | null>(null);
  const [error, setError] = useState(false);
  const token = new URLSearchParams(window.location.hash.slice(1)).get("token") || "";
  useEffect(() => {
    let active = true;
    if (!token) { setError(true); return; }
    void getSharedReport(token).then(value => { if (active) setReport(value); }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [token]);
  return <main style={{ maxWidth: 1060, margin: "0 auto", padding: "30px 20px" }}>
    {error ? <><h1>Report unavailable</h1><p>The link may have expired or been revoked. Ask the owner for a new link.</p></> : report ? <>
      <p className="no-print">Shared snapshot · Link expires {new Date(report.expiresAt).toLocaleDateString()}</p>
      <ValidationDossierView project={report.project} isShared />
    </> : <p role="status">Loading shared report…</p>}
  </main>;
}

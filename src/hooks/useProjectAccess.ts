import { useEffect, useState } from "react";
import { httpFetch } from "../services/http/httpClient";
import { TEAM_PERMISSIONS, type TeamPermission } from "../services/teamContracts";

interface ProjectAccess { projectId: string; owner: boolean; permissions: TeamPermission[] }

export function useProjectAccess(projectId: string | undefined, accountId: string | undefined, demo: boolean) {
  const [state, setState] = useState<{ accountId: string; access: ProjectAccess } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!projectId || !accountId || demo) return;
    let alive = true;
    const load = () => {
      void httpFetch<ProjectAccess>(`/api/team/projects/${encodeURIComponent(projectId)}/access`)
        .then((access) => { if (alive) { setState({ accountId, access }); setError(null); } })
        .catch(() => { if (alive) { setState(null); setError("Could not load project permissions. Refresh this page to retry."); } });
    };
    load();
    window.addEventListener("focus", load);
    return () => { alive = false; window.removeEventListener("focus", load); };
  }, [projectId, accountId, demo]);
  const access = demo ? { projectId, owner: true, permissions: [...TEAM_PERMISSIONS] }
    : state && state.accountId === accountId && state.access.projectId === projectId ? state.access : null;
  return { permissions: access?.permissions ?? [], owner: access?.owner ?? false, error };
}

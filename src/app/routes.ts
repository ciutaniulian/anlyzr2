export type Route =
  | { name: "home" }
  | { name: "landing" }
  | { name: "pricing" }
  | { name: "projects" }
  | { name: "boards" }
  | { name: "project"; projectId: string; tab: ProjectTab; stage: LifecycleStage }
  | { name: "report"; projectId: string }
  | { name: "shared_report" }
  | { name: "settings" }
  | { name: "team_invite" }
  | { name: "login" }
  | { name: "register" }
  | { name: "forgot_password" }
  | { name: "mcp_auth"; code?: string }
  | { name: "public_validation"; slug: string }
  | { name: "public_custom_domain"; domain: string };

export type ProjectTab = "overview" | "board" | "research" | "evidence" | "validate" | "branches" | "diagnosis" | "dossier" | "history";

export const projectTabs: Array<{ id: ProjectTab; label: string; fullLabel: string }> = [
  { id: "overview", label: "Overview", fullLabel: "Overview" },
  { id: "research", label: "Research", fullLabel: "Market Research" },
  { id: "evidence", label: "Evidence", fullLabel: "Evidence Ledger" },
  { id: "validate", label: "Validate", fullLabel: "Validation Kit" },
  { id: "branches", label: "Branches", fullLabel: "Scenario Branches" },
  { id: "diagnosis", label: "Diagnosis", fullLabel: "Failure Diagnosis" },
  { id: "history", label: "History", fullLabel: "Activity History" },
  { id: "board", label: "Board", fullLabel: "Validation Board" },
  { id: "dossier", label: "Dossier", fullLabel: "Validation Dossier" },
];

export type LifecycleStage = "strategy" | "discovery" | "validation" | "verdict";

export interface LifecycleStageConfig {
  id: LifecycleStage;
  label: string;
  shortLabel: string;
  defaultTab: ProjectTab;
  tabs: ProjectTab[];
}

export const LIFECYCLE_STAGES: LifecycleStageConfig[] = [
  {
    id: "strategy",
    label: "Overview & Strategy",
    shortLabel: "Strategy",
    defaultTab: "overview",
    tabs: ["overview"],
  },
  {
    id: "discovery",
    label: "Evidence & Market Discovery",
    shortLabel: "Discovery",
    defaultTab: "evidence",
    tabs: ["evidence", "research"],
  },
  {
    id: "validation",
    label: "Validation & Experiments",
    shortLabel: "Validation",
    defaultTab: "validate",
    tabs: ["board", "validate", "diagnosis"],
  },
  {
    id: "verdict",
    label: "Verdict & Dossier",
    shortLabel: "Verdict",
    defaultTab: "dossier",
    tabs: ["dossier", "branches", "history"],
  },
];

export function getStageForTab(tab: ProjectTab): LifecycleStage {
  switch (tab) {
    case "overview":
      return "strategy";
    case "evidence":
    case "research":
      return "discovery";
    case "board":
    case "validate":
    case "diagnosis":
      return "validation";
    case "dossier":
    case "branches":
    case "history":
      return "verdict";
    default:
      return "strategy";
  }
}

export function isCustomDomainHost(hostname: string): boolean {
  if (!hostname) return false;
  let cleanHost = hostname.trim().toLowerCase();
  if (cleanHost === "::1" || cleanHost === "[::1]" || cleanHost.startsWith("[::1]:")) {
    return false;
  }
  if (!cleanHost.includes("]") && cleanHost.includes(":")) {
    cleanHost = cleanHost.substring(0, cleanHost.indexOf(":"));
  }
  if (
    !cleanHost ||
    cleanHost === "localhost" ||
    cleanHost === "127.0.0.1" ||
    cleanHost === "0.0.0.0" ||
    cleanHost === "anlyzr.dev" ||
    cleanHost === "api.anlyzr.dev" ||
    cleanHost === "domains.anlyzr.dev" ||
    cleanHost.endsWith(".anlyzr.dev") ||
    cleanHost.endsWith(".vercel.app") ||
    cleanHost.endsWith(".netlify.app")
  ) {
    return false;
  }
  return true;
}

export function parseRoute(pathname: string, hostname?: string, search?: string, isAuthenticated?: boolean): Route {
  const currentHost = hostname ?? (typeof window !== "undefined" ? window.location.hostname : "");
  const inlineQuery = pathname.includes("?") ? pathname.slice(pathname.indexOf("?")) : "";
  const currentSearch = search ?? (inlineQuery || (typeof window !== "undefined" ? window.location.search : ""));
  const searchParams = new URLSearchParams(currentSearch);
  const hostParam = searchParams.get("host") || searchParams.get("domain");

  if (hostParam && hostParam.trim()) {
    return { name: "public_custom_domain", domain: hostParam.trim().toLowerCase() };
  }

  if (currentHost && isCustomDomainHost(currentHost)) {
    return { name: "public_custom_domain", domain: currentHost.trim().toLowerCase() };
  }

  // Strip query strings or hash if present in pathname argument
  const cleanPath = pathname.split("?")[0].split("#")[0];
  const segments = cleanPath.split("/").filter(Boolean);
  if (segments.length === 0) {
    if (isAuthenticated === false) return { name: "landing" };
    return { name: "home" };
  }

  if (segments[0] === "v" && segments[1]) {
    return { name: "public_validation", slug: segments[1] };
  }
  if (segments[0] === "report" && segments[1]) {
    return { name: "report", projectId: segments[1] };
  }
  if (segments[0] === "shared-report") return { name: "shared_report" };
  if (segments[0] === "login") return { name: "login" };
  if (segments[0] === "register") return { name: "register" };
  if (segments[0] === "forgot-password") return { name: "forgot_password" };
  if (segments[0] === "mcp-auth") {
    const rawCode = searchParams.get("code") || searchParams.get("user_code") || searchParams.get("userCode");
    const code = rawCode?.trim() || undefined;
    return code ? { name: "mcp_auth", code } : { name: "mcp_auth" };
  }
  if (segments[0] === "team" && segments[1] === "invite") return { name: "team_invite" };
  if (segments[0] === "pricing") return { name: "pricing" };
  if (segments[0] === "landing") return { name: "landing" };
  if (segments[0] === "workspace") return { name: "home" };

  const seg0 = segments[0]?.toLowerCase();
  if (seg0 === "boards" || seg0 === "board") {
    if (segments[1]) {
      return { name: "project", projectId: segments[1], tab: "board", stage: "validation" };
    }
    return { name: "boards" };
  }

  if (segments[0] === "projects" && segments[1]) {
    const projectId = segments[1];
    const seg2 = segments[2]?.toLowerCase();
    const seg3 = segments[3]?.toLowerCase();

    const subTabAliases: Record<string, ProjectTab> = {
      summary: "overview",
      ledger: "evidence",
      market: "research",
      courtroom: "board",
      boards: "board",
      board: "board",
      experiments: "validate",
      studio: "validate",
      memo: "dossier",
      timeline: "history",
    };

    // 1. Check if seg2 is a lifecycle stage ID
    const matchedStage = LIFECYCLE_STAGES.find((s) => s.id === seg2);
    if (matchedStage) {
      const resolvedSeg3 = seg3 ? (subTabAliases[seg3] ?? (seg3 as ProjectTab)) : undefined;
      const subTab = resolvedSeg3 && matchedStage.tabs.includes(resolvedSeg3) ? resolvedSeg3 : matchedStage.defaultTab;
      return { name: "project", projectId, tab: subTab, stage: matchedStage.id };
    }

    // 2. Check if seg2 is a legacy tab or alias
    const resolvedSeg2 = seg2 ? (subTabAliases[seg2] ?? (seg2 as ProjectTab)) : undefined;
    const matchedTab = projectTabs.find((item) => item.id === resolvedSeg2);
    if (matchedTab) {
      const stage = getStageForTab(matchedTab.id);
      return { name: "project", projectId, tab: matchedTab.id, stage };
    }

    // 3. Fallback: default to Strategy stage and overview tab
    return { name: "project", projectId, tab: "overview", stage: "strategy" };
  }
  if (segments[0] === "projects") return { name: "projects" };
  if (segments[0] === "settings") return { name: "settings" };
  return { name: "home" };
}

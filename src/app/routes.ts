export type Route =
  | { name: "home" }
  | { name: "landing" }
  | { name: "pricing" }
  | { name: "onboarding" }
  | { name: "projects" }
  | { name: "project"; projectId: string; tab: ProjectTab }
  | { name: "settings" }
  | { name: "login" }
  | { name: "register" }
  | { name: "forgot_password" }
  | { name: "public_validation"; slug: string };

export type ProjectTab = "overview" | "research" | "evidence" | "validate" | "branches" | "diagnosis" | "history";

export const projectTabs: Array<{ id: ProjectTab; label: string }> = [
  { id: "overview", label: "Overview" },
  { id: "research", label: "Research" },
  { id: "evidence", label: "Evidence" },
  { id: "validate", label: "Validate" },
  { id: "branches", label: "Branches" },
  { id: "diagnosis", label: "Diagnosis" },
  { id: "history", label: "History" },
];

export function parseRoute(pathname: string): Route {
  // Strip query strings or hash if present in pathname argument
  const cleanPath = pathname.split("?")[0].split("#")[0];
  const segments = cleanPath.split("/").filter(Boolean);
  if (segments.length === 0) return { name: "home" };

  if (segments[0] === "v" && segments[1]) {
    return { name: "public_validation", slug: segments[1] };
  }
  if (segments[0] === "login") return { name: "login" };
  if (segments[0] === "register") return { name: "register" };
  if (segments[0] === "forgot-password") return { name: "forgot_password" };
  if (segments[0] === "pricing") return { name: "pricing" };
  if (segments[0] === "onboarding") return { name: "onboarding" };
  if (segments[0] === "landing") return { name: "landing" };
  if (segments[0] === "workspace") return { name: "home" };

  if (segments[0] === "projects" && segments[1]) {
    const tab = projectTabs.some((item) => item.id === segments[2]) ? (segments[2] as ProjectTab) : "overview";
    return { name: "project", projectId: segments[1], tab };
  }
  if (segments[0] === "projects") return { name: "projects" };
  if (segments[0] === "settings") return { name: "settings" };
  return { name: "home" };
}

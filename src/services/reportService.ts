import type { DossierProject, SharedReport } from "../features/dossier/reportTypes";
import { sanitizeProjectForDossier } from "../features/settings/integrationsStore";
import { httpFetch } from "./http/httpClient";
import { activeProjectService, usesMockServices } from "./serviceFactory";

const demoKey = "anlyzr_demo_report_shares";
type DemoReports = Record<string, SharedReport>;

function demoReports(): DemoReports {
  return JSON.parse(localStorage.getItem(demoKey) || "{}");
}

export async function createReportShare(projectId: string): Promise<{ token: string; expiresAt: string }> {
  if (!usesMockServices) return httpFetch(`/api/projects/${encodeURIComponent(projectId)}/report-share`, { method: "POST" });
  const p = await activeProjectService.getProject(projectId);
  if (!p) throw new Error("Project not found.");
  const project: DossierProject = {
    id: p.id, name: p.name, originalIdea: p.originalIdea, targetCustomer: p.targetCustomer,
    confidence: p.confidence, decision: p.decision, recommendedDecision: p.recommendedDecision,
    userDecision: p.userDecision, updatedAt: p.updatedAt,
    decisionProvenance: p.decisionProvenance ? { verdictReason: p.decisionProvenance.verdictReason } : undefined,
    validationRoute: { category: p.validationRoute.category },
    evidence: p.evidence.map(({ id, summary, status, dimension, capturedAt, kind, provenance }) => ({ id, summary, status, dimension, capturedAt, kind, provenance })),
    landingPages: p.landingPages.map(({ id, headline, visitorCount, signupCount }) => ({ id, headline, visitorCount, signupCount })),
    replyInsights: p.replyInsights.map(({ count }) => ({ count })),
    experiments: p.experiments.map(({ status }) => ({ status })),
    autonomousRuns: p.autonomousRuns?.filter(r => r.status === "completed").map(({ id, status, summary, unresolvedRisk, recommendedNextExperiment }) => ({ id, status, summary, unresolvedRisk, recommendedNextExperiment })),
  };
  const sanitizedProject = sanitizeProjectForDossier(project);
  const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, "0")).join("");
  const expiresAt = new Date(Date.now() + 7 * 86400000).toISOString();
  const reports = demoReports();
  reports[token] = { project: sanitizedProject, expiresAt };
  localStorage.setItem(demoKey, JSON.stringify(reports));
  return { token, expiresAt };
}

export async function revokeReportShares(projectId: string): Promise<void> {
  if (!usesMockServices) return httpFetch(`/api/projects/${encodeURIComponent(projectId)}/report-share`, { method: "DELETE" });
  const reports = demoReports();
  for (const [token, report] of Object.entries(reports)) if (report.project.id === projectId) delete reports[token];
  localStorage.setItem(demoKey, JSON.stringify(reports));
}

export async function getSharedReport(token: string): Promise<SharedReport> {
  if (!usesMockServices) return httpFetch(`/api/public/reports/${encodeURIComponent(token)}`);
  const report = demoReports()[token];
  if (!report || Date.parse(report.expiresAt) <= Date.now()) throw new Error("This report link is unavailable or expired.");
  return report;
}

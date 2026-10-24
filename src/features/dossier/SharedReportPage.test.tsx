import { afterEach, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { App } from "../../app/App";
import { activeAuthService, activeProjectService, activeSubscriptionService } from "../../services/serviceFactory";
import { getSharedReport } from "../../services/reportService";

vi.mock("../../services/reportService", () => ({ getSharedReport: vi.fn() }));
afterEach(() => vi.restoreAllMocks());

it("renders an anonymous snapshot despite session failure and hides private actions", async () => {
  vi.spyOn(activeAuthService, "getSession").mockRejectedValue(new Error("No private session"));
  const projects = vi.spyOn(activeProjectService, "listProjects");
  const subscription = vi.spyOn(activeSubscriptionService, "getSubscription");
  vi.mocked(getSharedReport).mockResolvedValue({
    expiresAt: "2026-10-09T00:00:00Z",
    project: {
      id: "snapshot-id", name: "Shared snapshot", originalIdea: "Shared idea", targetCustomer: "Buyers",
      confidence: 20, decision: "research_more", updatedAt: "2026-10-02T00:00:00Z",
      evidence: [], experiments: [], landingPages: [], replyInsights: [],
    },
  });
  window.history.replaceState({}, "", "/shared-report#token=recipient-token");
  render(<App />);
  expect(await screen.findByRole("heading", { name: "Shared snapshot" })).toBeInTheDocument();
  expect(getSharedReport).toHaveBeenCalledWith("recipient-token");
  expect(screen.queryByRole("button", { name: /Share Report|Open in Workspace|Create draft/i })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Export PDF" })).toBeInTheDocument();
  expect(window.location.pathname).toBe("/shared-report");
  expect(projects).not.toHaveBeenCalled();
  expect(subscription).not.toHaveBeenCalled();
});

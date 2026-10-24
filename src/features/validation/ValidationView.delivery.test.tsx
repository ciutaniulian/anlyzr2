import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { mockProjects } from "../../mocks/mockProjects";
import { ValidationView } from "./ValidationView";
import { CampaignDeliveryPanel } from "./components/CampaignDeliveryPanel";
import type { DeliveryLog } from "../../services/contracts";

vi.mock("../../hooks/useSubscription", () => ({
  useSubscription: () => ({ subscription: { tier: "pro" }, refresh: vi.fn() }),
}));

it("offers retry only for confirmed unsent emails and retains an actionable error", async () => {
  const retry = vi.fn().mockRejectedValueOnce(new Error("Attempt limit reached"));
  const base: DeliveryLog = { id: "failed", outreachMessageId: "m", toEmail: "buyer@example.com",
    status: "failed", attemptCount: 1, openCount: 0, clickCount: 0 };
  const { rerender } = render(<CampaignDeliveryPanel campaignId="c" logs={[base]} onRetry={retry} />);
  expect(screen.queryByRole("button", { name: "Retry confirmed unsent email" })).not.toBeInTheDocument();
  rerender(<CampaignDeliveryPanel campaignId="c" logs={[{ ...base, confirmedNotSent: true }]} onRetry={retry} />);
  await userEvent.click(screen.getByRole("button", { name: "Retry confirmed unsent email" }));
  expect(retry).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole("button", { name: "Queue another attempt" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Attempt limit reached");
  expect(retry).toHaveBeenCalledWith(expect.objectContaining({ id: "failed", attemptCount: 1 }));
  retry.mockResolvedValueOnce(undefined);
  await userEvent.click(screen.getByRole("button", { name: "Queue another attempt" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
});

it("loads persisted delivery history when opening outreach", async () => {
  const project = { ...mockProjects[1], effectiveTier: "pro" as const };
  const campaign = project.campaigns[0];
  const getDelivery = vi.fn().mockResolvedValue([{
    id: "delivery-1", outreachMessageId: "message-1", toEmail: "buyer@example.com",
    status: "sent", attemptCount: 1, openCount: 0, clickCount: 0,
  }]);
  const refreshProject = vi.fn().mockResolvedValue(undefined);

  render(<ValidationView project={project} isWorking={false} onApproveCampaign={vi.fn()}
    onGetCampaignDeliveryStatus={getDelivery} onRefreshProject={refreshProject} onNotice={vi.fn()} />);
  await userEvent.click(screen.getByRole("button", { name: /Launch outreach/i }));

  await waitFor(() => expect(getDelivery).toHaveBeenCalledWith(project.id, campaign.id));
  expect(await screen.findByText("buyer@example.com")).toBeInTheDocument();
  expect(refreshProject).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole("button", { name: /Refresh delivery status/i }));
  await waitFor(() => expect(refreshProject).toHaveBeenCalledTimes(1));
  expect(getDelivery).toHaveBeenCalledTimes(2);
});

it("keeps in-flight and uncertain sends distinct from queued deliveries", () => {
  const logs: DeliveryLog[] = [
    { id: "in-flight", outreachMessageId: "message-1", toEmail: "sending@example.com", status: "sending", attemptCount: 1, openCount: 0, clickCount: 0 },
    { id: "uncertain", outreachMessageId: "message-2", toEmail: "review@example.com", status: "uncertain", attemptCount: 1, openCount: 0, clickCount: 0 },
  ];
  render(<CampaignDeliveryPanel campaignId="campaign-1" logs={logs} />);
  expect(screen.getByText("Sending")).toBeInTheDocument();
  expect(screen.getByText("Needs review")).toBeInTheDocument();
  expect(screen.queryByText("Queued")).not.toBeInTheDocument();
  expect(screen.getByText(/1 sending.*1 needs review/)).toBeInTheDocument();
  expect(screen.getByText(/Confirm the final outcome with your email provider/)).toBeInTheDocument();
});

it("requires provider confirmation and refreshes persisted reconciliation without dispatching", async () => {
  const project = { ...mockProjects[1], effectiveTier: "pro" as const,
    campaigns: [{ ...mockProjects[1].campaigns[0], status: "needs_review" as const }] };
  const delivery = { id: "uncertain-1", outreachMessageId: "message-1", toEmail: "buyer@example.com",
    status: "uncertain" as const, attemptCount: 2, openCount: 0, clickCount: 0 };
  const getDelivery = vi.fn().mockResolvedValueOnce([delivery]).mockResolvedValue([{ ...delivery, status: "failed" }]);
  const reconcile = vi.fn().mockResolvedValue(undefined);
  const dispatch = vi.fn();
  const refresh = vi.fn().mockResolvedValue(undefined);
  render(<ValidationView project={project} isWorking={false} onApproveCampaign={vi.fn()}
    onGetCampaignDeliveryStatus={getDelivery} onReconcileCampaignDelivery={reconcile}
    onDispatchCampaign={dispatch} onRefreshProject={refresh} onNotice={vi.fn()} />);
  await userEvent.click(screen.getByRole("button", { name: /Launch outreach/i }));
  await userEvent.click(await screen.findByRole("button", { name: "Confirm not sent" }));
  expect(screen.getByRole("button", { name: "Save confirmed outcome" })).toBeDisabled();
  expect(screen.getByText(/No retry or additional email will be sent/)).toBeInTheDocument();
  await userEvent.click(screen.getByRole("checkbox", { name: /I checked the final outcome/ }));
  await userEvent.click(screen.getByRole("button", { name: "Save confirmed outcome" }));
  await waitFor(() => expect(reconcile).toHaveBeenCalledWith(project.id, project.campaigns[0].id, delivery.id,
    { outcome: "provider_confirmed_not_sent", attemptCount: 2, finalProviderReview: true }));
  await waitFor(() => expect(screen.queryByRole("button", { name: "Confirm not sent" })).not.toBeInTheDocument());
  expect(refresh).toHaveBeenCalledTimes(1);
  expect(dispatch).not.toHaveBeenCalled();
});

it.each(["dispatching", "failed", "needs_review", "complete"] as const)("does not reapprove a campaign in %s delivery state", async (status) => {
  const project = { ...mockProjects[1], effectiveTier: "pro" as const,
    campaigns: [{ ...mockProjects[1].campaigns[0], status }] };
  render(<ValidationView project={project} isWorking={false} onApproveCampaign={vi.fn()}
    onDispatchCampaign={vi.fn()} onNotice={vi.fn()} />);
  await userEvent.click(screen.getByRole("button", { name: /Launch outreach/i }));
  expect(screen.getByRole("heading", { name: project.campaigns[0].name }).closest("header"))
    .toHaveTextContent(status.replaceAll("_", " ").toUpperCase());
  expect(screen.queryByRole("button", { name: /Approve ready batch/i })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Dispatch Campaign Emails/i })).not.toBeInTheDocument();
});

it("shows a pending delivery conflict when rejecting an outreach message", async () => {
  const project = { ...mockProjects[1], effectiveTier: "pro" as const };
  const notice = vi.fn();
  const update = vi.fn().mockRejectedValue(new Error("Finish or reconcile pending delivery before editing this message."));
  render(<ValidationView project={project} isWorking={false} onApproveCampaign={vi.fn()}
    onUpdateOutreachMessageState={update} onNotice={notice} />);
  await userEvent.click(screen.getByRole("button", { name: /Launch outreach/i }));
  await userEvent.click(screen.getAllByRole("button", { name: "Reject" })[0]);
  await waitFor(() => expect(notice).toHaveBeenCalledWith("Finish or reconcile pending delivery before editing this message."));
  expect(notice).not.toHaveBeenCalledWith(expect.stringContaining("rejected."));
});

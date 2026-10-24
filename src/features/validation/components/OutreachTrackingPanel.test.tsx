import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { OutreachTrackingPanel } from "./OutreachTrackingPanel";
import { outreachTrackingService } from "../../../services/http/httpOutreachTrackingService";

describe("OutreachTrackingPanel", () => {
  beforeEach(() => { vi.restoreAllMocks(); });
  it("loads the saved preference and persists explicit opt-in then opt-out", async () => {
    vi.spyOn(outreachTrackingService, "get").mockResolvedValue({ enabled: false, available: true });
    const save = vi.spyOn(outreachTrackingService, "save").mockImplementation(async (_project, _campaign, enabled) => ({ enabled, available: true }));
    render(<OutreachTrackingPanel projectId="p" campaignId="c" />);
    fireEvent.click(await screen.findByRole("button", { name: "Enable email tracking" }));
    await waitFor(() => expect(save).toHaveBeenCalledWith("p", "c", true));
    fireEvent.click(await screen.findByRole("button", { name: "Disable email tracking" }));
    await waitFor(() => expect(save).toHaveBeenCalledWith("p", "c", false));
    expect(screen.getByText(/do not prove human interest/i)).toBeInTheDocument();
  });
  it("keeps the persisted state when saving fails and exposes the error", async () => {
    vi.spyOn(outreachTrackingService, "get").mockResolvedValue({ enabled: false, available: true });
    vi.spyOn(outreachTrackingService, "save").mockRejectedValue(new Error("Permission denied"));
    render(<OutreachTrackingPanel projectId="p" campaignId="c" />);
    fireEvent.click(await screen.findByRole("button", { name: "Enable email tracking" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Permission denied");
    expect(screen.getByRole("button", { name: "Enable email tracking" })).toHaveAttribute("aria-pressed", "false");
  });
  it("does not allow enabling an unavailable server feature", async () => {
    vi.spyOn(outreachTrackingService, "get").mockResolvedValue({ enabled: false, available: false });
    render(<OutreachTrackingPanel projectId="p" campaignId="c" />);
    expect(await screen.findByRole("button", { name: "Enable email tracking" })).toBeDisabled();
  });
  it("allows reading settings without write permission but prevents changing them", async () => {
    vi.spyOn(outreachTrackingService, "get").mockResolvedValue({ enabled: true, available: true });
    const save = vi.spyOn(outreachTrackingService, "save");
    render(<OutreachTrackingPanel projectId="p" campaignId="c" canEdit={false} />);
    const toggle = await screen.findByRole("button", { name: "Disable email tracking" });
    expect(toggle).toBeDisabled(); fireEvent.click(toggle);
    expect(save).not.toHaveBeenCalled();
  });
});

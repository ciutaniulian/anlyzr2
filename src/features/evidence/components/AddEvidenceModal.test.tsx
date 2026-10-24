import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { mockProjects } from "../../../mocks/mockProjects";
import { AddEvidenceModal } from "./AddEvidenceModal";

function fillEvidence() {
  fireEvent.change(screen.getByPlaceholderText(/8 out of 10 controllers/i), { target: { value: "Buyers need fewer reports" } });
  fireEvent.change(screen.getByPlaceholderText(/Direct quote, observed workflow difficulty/i), { target: { value: "Interview notes" } });
  fireEvent.change(screen.getByPlaceholderText(/Interview #3 — Construction CFO/i), { target: { value: "Buyer interview" } });
}

describe("AddEvidenceModal submission", () => {
  it.each(["supports", "contradicts"] as const)("preserves the %s relationship and evidence status", async (relationship) => {
    const onAddEvidence = vi.fn().mockResolvedValue(mockProjects[0]);
    const onClose = vi.fn();
    render(<AddEvidenceModal isOpen onClose={onClose} project={mockProjects[0]} onAddEvidence={onAddEvidence} />);
    fillEvidence();
    fireEvent.change(screen.getByDisplayValue("Supports Hypothesis"), { target: { value: relationship } });
    fireEvent.click(screen.getByRole("button", { name: "Save Evidence Record" }));

    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(onAddEvidence).toHaveBeenCalledWith(mockProjects[0].id, expect.objectContaining({
      sourceType: "interview",
      relationship,
      status: relationship === "contradicts" ? "contradictory" : "user_supplied",
    }));
  });

  it("keeps the draft and displays a failed save so the user can retry", async () => {
    const onAddEvidence = vi.fn().mockRejectedValueOnce(new Error("Could not save evidence.")).mockResolvedValueOnce(mockProjects[0]);
    const onClose = vi.fn();
    render(<AddEvidenceModal isOpen onClose={onClose} project={mockProjects[0]} onAddEvidence={onAddEvidence} />);
    fillEvidence();
    fireEvent.click(screen.getByRole("button", { name: "Save Evidence Record" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Could not save evidence.");
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByPlaceholderText(/8 out of 10 controllers/i)).toHaveValue("Buyers need fewer reports");
    fireEvent.click(screen.getByRole("button", { name: "Save Evidence Record" }));
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(onAddEvidence).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

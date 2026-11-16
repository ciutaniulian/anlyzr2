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

  it("shows visible auto-derived indicators and defaults status to user_supplied without verification provenance", async () => {
    const onAddEvidence = vi.fn().mockResolvedValue(mockProjects[0]);
    const onClose = vi.fn();
    render(<AddEvidenceModal isOpen onClose={onClose} project={mockProjects[0]} onAddEvidence={onAddEvidence} />);

    // Check visible indicators per mandatory guardrail
    const indicators = screen.getAllByText(/\(Default \/ auto-derived — editable\)/i);
    expect(indicators.length).toBeGreaterThanOrEqual(4);

    // Enter only quote/summary
    fireEvent.change(screen.getByPlaceholderText(/Direct quote, observed workflow difficulty/i), {
      target: { value: "We lose two full working days every audit cycle manually copying spreadsheet tabs." }
    });

    // Check that claim is auto-derived and editable
    const claimInput = screen.getByPlaceholderText(/8 out of 10 controllers/i);
    expect(claimInput).toHaveValue("We lose two full working days every audit cycle manually copying spreadsheet tabs.");

    // Submit and ensure provenance status is user_supplied (never user_verified or external_verified)
    fireEvent.click(screen.getByRole("button", { name: "Save Evidence Record" }));
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());

    expect(onAddEvidence).toHaveBeenCalledWith(
      mockProjects[0].id,
      expect.objectContaining({
        claimText: "We lose two full working days every audit cycle manually copying spreadsheet tabs.",
        sourceTitle: "Field Observation",
        status: "user_supplied",
      })
    );
    expect(onAddEvidence).not.toHaveBeenCalledWith(
      mockProjects[0].id,
      expect.objectContaining({ status: "user_verified" })
    );
    expect(onAddEvidence).not.toHaveBeenCalledWith(
      mockProjects[0].id,
      expect.objectContaining({ status: "external_verified" })
    );
  });
});

import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { EvidenceLedgerView } from "./EvidenceLedgerView";
import type { BusinessProject } from "../../domain/project";
import { mockProjects } from "../../mocks/mockProjects";

const mockEvidenceProject: BusinessProject = {
  ...mockProjects[0],
  id: "proj-evidence-r4",
  name: "Evidence Workspace",
  currentHypothesis: {
    ...mockProjects[0].currentHypothesis,
    id: "hyp-active-1",
    statement: "Operations heads experience >5 hours weekly reporting overhead",
    targetCustomer: "Operations Heads",
    category: "problem",
    status: "supported",
    supportingEvidenceIds: ["ev-1", "ev-2"],
  },
  hypotheses: [
    {
      ...mockProjects[0].currentHypothesis,
      id: "hyp-active-1",
      statement: "Operations heads experience >5 hours weekly reporting overhead",
      category: "problem",
      status: "supported",
    },
    {
      ...mockProjects[0].currentHypothesis,
      id: "hyp-2",
      statement: "Buyers will pay $299/mo for automated dashboard sync",
      category: "willingness_to_pay",
      status: "untested",
    },
  ],
  claims: [
    {
      id: "claim-1",
      projectId: "proj-evidence-r4",
      text: "Weekly reporting takes 5-8 hours across 3 spreadsheets",
      assumptionType: "customer_problem",
      confidence: 70,
      status: "verified",
      evidenceIds: ["ev-1"],
    },
    {
      id: "claim-2",
      projectId: "proj-evidence-r4",
      text: "Budgets are allocated under discretionary tooling line-item",
      assumptionType: "willingness_to_pay",
      confidence: 50,
      status: "user_supplied",
      evidenceIds: ["ev-2"],
    },
  ],
  evidence: [
    {
      id: "ev-1",
      projectId: "proj-evidence-r4",
      claimId: "claim-1",
      sourceId: "src-1",
      dimension: "customer_problem",
      status: "verified",
      summary: "Customer interview #1 quote: We waste Monday mornings compiling CSVs",
      strength: "strong",
      capturedAt: "2026-09-20T10:00:00Z",
    },
    {
      id: "ev-2",
      projectId: "proj-evidence-r4",
      claimId: "claim-2",
      sourceId: "src-2",
      dimension: "willingness_to_pay",
      status: "user_supplied",
      summary: "Customer interview #2 quote: $300/mo requires VP approval",
      strength: "medium",
      capturedAt: "2026-09-20T11:00:00Z",
    },
  ],
  sources: [
    {
      id: "src-1",
      projectId: "proj-evidence-r4",
      title: "Interview #1 with Ops Lead",
      type: "interview",
      publisher: "FinTech Scaleup",
      status: "verified",
      capturedAt: "2026-09-20T10:00:00Z",
      note: "Customer interview note",
    },
    {
      id: "src-2",
      projectId: "proj-evidence-r4",
      title: "Interview #2 with Director",
      type: "interview",
      publisher: "Logistics Corp",
      status: "user_supplied",
      capturedAt: "2026-09-20T11:00:00Z",
      note: "Director interview note",
    },
  ],
};

describe("EvidenceLedgerView (Milestone R4: Quick Capture & Batch Actions)", () => {
  it("renders Quick Capture bar and submits rapid evidence directly", async () => {
    const handleAddEvidence = vi.fn().mockResolvedValue(mockEvidenceProject);
    const handleNotice = vi.fn();

    render(
      <EvidenceLedgerView
        project={mockEvidenceProject}
        onAddEvidence={handleAddEvidence}
        onNotice={handleNotice}
      />
    );

    // Verify Quick Capture Bar presence
    expect(screen.getByText(/Quick Capture \(Press E\)/i)).toBeInTheDocument();

    const input = screen.getByPlaceholderText(/Quote or observation/i);
    fireEvent.change(input, {
      target: { value: "Lead stated they spend $2,000 monthly on manual reconciliation" },
    });

    const submitBtn = screen.getByRole("button", { name: /Quick Log/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(handleAddEvidence).toHaveBeenCalledWith(
        "proj-evidence-r4",
        expect.objectContaining({
          claimText: "Lead stated they spend $2,000 monthly on manual reconciliation",
          dimension: "customer_problem",
          relationship: "supports",
          status: "user_supplied",
          evidenceKind: "customer_statement",
          hypothesisId: "hyp-active-1",
        })
      );
    });

    expect(handleNotice).toHaveBeenCalledWith(
      expect.stringContaining("Quick evidence captured")
    );
  });

  it("supports multi-selection and batch links claims to a hypothesis", async () => {
    const handleAttach = vi.fn().mockResolvedValue(mockEvidenceProject);
    const handleNotice = vi.fn();

    render(
      <EvidenceLedgerView
        project={mockEvidenceProject}
        onAttachEvidenceToHypothesis={handleAttach}
        onNotice={handleNotice}
      />
    );

    // Toggle Select All
    const selectAllBtn = screen.getByRole("button", { name: /Select All/i });
    fireEvent.click(selectAllBtn);

    // Batch toolbar should appear
    expect(screen.getAllByText(/2 Selected/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Batch Actions:/i)).toBeInTheDocument();

    const linkAllBtn = screen.getByRole("button", { name: /Link All to Hypothesis/i });
    fireEvent.click(linkAllBtn);

    await waitFor(() => {
      expect(handleAttach).toHaveBeenCalled();
    });

    expect(handleNotice).toHaveBeenCalledWith(
      expect.stringContaining("Batch linked")
    );
  });
});

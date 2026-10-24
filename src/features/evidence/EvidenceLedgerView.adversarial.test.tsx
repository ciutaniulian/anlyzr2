import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { EvidenceLedgerView } from "./EvidenceLedgerView";
import type { BusinessProject } from "../../domain/project";
import { mockProjects } from "../../mocks/mockProjects";

const testProject: BusinessProject = {
  ...mockProjects[0],
  id: "proj-adversarial-evidence",
  name: "Adversarial Ledger Project",
  currentHypothesis: {
    ...mockProjects[0].currentHypothesis,
    id: "hyp-main",
    statement: "Enterprise customers require SOC2 compliance prior to pilot",
    targetCustomer: "IT Security",
    category: "problem",
    status: "untested",
  },
  hypotheses: [
    {
      ...mockProjects[0].currentHypothesis,
      id: "hyp-main",
      statement: "Enterprise customers require SOC2 compliance prior to pilot",
      category: "problem",
      status: "untested",
    },
  ],
  claims: [
    {
      id: "claim-1",
      projectId: "proj-adversarial-evidence",
      text: "Manual SOC2 audit preparation takes 6 months",
      assumptionType: "customer_problem",
      confidence: 75,
      status: "verified",
      evidenceIds: ["ev-1"],
    },
  ],
  evidence: [
    {
      id: "ev-1",
      projectId: "proj-adversarial-evidence",
      claimId: "claim-1",
      sourceId: "src-1",
      dimension: "customer_problem",
      status: "verified",
      summary: "Customer interview: auditor requested 300+ evidence items",
      strength: "strong",
      capturedAt: "2026-09-20T10:00:00Z",
    },
  ],
  sources: [
    {
      id: "src-1",
      projectId: "proj-adversarial-evidence",
      title: "Security Officer Interview #1",
      type: "interview",
      publisher: "Cloud Corp",
      status: "verified",
      note: "Primary interview source",
      capturedAt: "2026-09-20T10:00:00Z",
    },
  ],
};

describe("EvidenceLedgerView Add Evidence Modal Adversarial Test Suite", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("keeps the E shortcut behind the active dialog and restores it after closing", async () => {
    render(<EvidenceLedgerView project={testProject} onAddEvidence={vi.fn()} />);
    const quick = screen.getByPlaceholderText<HTMLInputElement>(/Quote or observation/i);
    quick.scrollIntoView = vi.fn();
    fireEvent.click(screen.getByRole("button", { name: /Detailed log/i }));
    const close = screen.getByRole("button", { name: "Close drawer" });
    close.focus();
    fireEvent.keyDown(close, { key: "e" });
    expect(close).toHaveFocus();
    expect(quick.scrollIntoView).not.toHaveBeenCalled();
    fireEvent.click(close);
    await waitFor(() => expect(screen.queryByRole("dialog", { name: /Log new evidence/i })).not.toBeInTheDocument());
    fireEvent.keyDown(document.body, { key: "e" });
    expect(quick).toHaveFocus();
    expect(quick.scrollIntoView).toHaveBeenCalledOnce();
  });

  it("opens Add Evidence modal via 'Detailed log' action button", () => {
    const handleAdd = vi.fn();
    render(<EvidenceLedgerView project={testProject} onAddEvidence={handleAdd} />);

    expect(screen.queryByRole("dialog", { name: /Add Evidence to Ledger/i })).toBeNull();

    const openBtn = screen.getByRole("button", { name: /Detailed log/i });
    fireEvent.click(openBtn);

    const dialog = screen.getByRole("dialog", { name: /Log new evidence/i });
    expect(dialog).toBeInTheDocument();
  });

  it("renders the 3 progressive fieldset cards with semantic numbering and styling", () => {
    const handleAdd = vi.fn();
    render(<EvidenceLedgerView project={testProject} onAddEvidence={handleAdd} />);

    fireEvent.click(screen.getByRole("button", { name: /Detailed log/i }));

    const dialog = screen.getByRole("dialog", { name: /Log new evidence/i });
    expect(dialog).toBeInTheDocument();

    // Step 1: Core Observation & Type
    const step1Legend = screen.getByText(/Core Observation & Type/i);
    expect(step1Legend).toBeInTheDocument();
    expect(step1Legend.closest("fieldset")).toBeInTheDocument();

    // Step 2: Provenance & Citation Source
    const step2Legend = screen.getByText(/Provenance & Citation Source/i);
    expect(step2Legend).toBeInTheDocument();
    expect(step2Legend.closest("fieldset")).toBeInTheDocument();

    // Step 3: Polarities & Confidence Weight
    const step3Legend = screen.getByText(/Polarities & Confidence Weight/i);
    expect(step3Legend).toBeInTheDocument();
    expect(step3Legend.closest("fieldset")).toBeInTheDocument();
  });

  it("enforces validation: claimText, summary, and sourceTitle are required", () => {
    const handleAdd = vi.fn();
    render(<EvidenceLedgerView project={testProject} onAddEvidence={handleAdd} />);

    fireEvent.click(screen.getByRole("button", { name: /Detailed log/i }));

    const claimInput = screen.getByPlaceholderText(/8 out of 10 controllers/i);
    const summaryInput = screen.getByPlaceholderText(/Direct quote, observed workflow difficulty/i);
    const sourceTitleInput = screen.getByPlaceholderText(/Interview #3 — Construction CFO/i);

    expect(claimInput).toBeRequired();
    expect(summaryInput).toBeRequired();
    expect(sourceTitleInput).toBeRequired();
  });

  it("dynamically toggles URL requirement based on evidence kind", async () => {
    const handleAdd = vi.fn();
    render(<EvidenceLedgerView project={testProject} onAddEvidence={handleAdd} />);

    fireEvent.click(screen.getByRole("button", { name: /Detailed log/i }));

    const urlInput = screen.getByPlaceholderText("https://...");
    const kindSelect = screen.getByDisplayValue(/Customer statement/i);

    // When Customer statement, URL is optional
    expect(urlInput).not.toBeRequired();

    // Change kind to External web research
    await userEvent.selectOptions(kindSelect, "external_research");

    // URL is now required
    expect(urlInput).toBeRequired();
    expect(screen.getByText(/URL Reference \(required\)/i)).toBeInTheDocument();
  });

  it("submits valid evidence, invokes onAddEvidence with exact payload, resets inputs, and closes modal", async () => {
    const handleAdd = vi.fn().mockResolvedValue(testProject);
    const handleNotice = vi.fn();

    render(
      <EvidenceLedgerView
        project={testProject}
        onAddEvidence={handleAdd}
        onNotice={handleNotice}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /Detailed log/i }));

    // Fill form
    const claimInput = screen.getByPlaceholderText(/8 out of 10 controllers/i);
    const summaryInput = screen.getByPlaceholderText(/Direct quote, observed workflow difficulty/i);
    const sourceTitleInput = screen.getByPlaceholderText(/Interview #3 — Construction CFO/i);
    const publisherInput = screen.getByPlaceholderText(/Acme Builders, Gartner/i);

    fireEvent.change(claimInput, { target: { value: "90% of CISOs report audit preparation burnout" } });
    fireEvent.change(summaryInput, { target: { value: "Quote from CISO roundtable: 'We spent $80k on external consultants just to collect evidence'" } });
    fireEvent.change(sourceTitleInput, { target: { value: "Q3 Security Leadership Roundtable" } });
    fireEvent.change(publisherInput, { target: { value: "CyberSec Institute" } });

    // Submit form
    const submitBtn = screen.getByRole("button", { name: /Save Evidence Record/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(handleAdd).toHaveBeenCalledTimes(1);
      expect(handleAdd).toHaveBeenCalledWith(
        "proj-adversarial-evidence",
        expect.objectContaining({
          claimText: "90% of CISOs report audit preparation burnout",
          summary: "Quote from CISO roundtable: 'We spent $80k on external consultants just to collect evidence'",
          sourceTitle: "Q3 Security Leadership Roundtable",
          sourcePublisher: "CyberSec Institute",
          dimension: "customer_problem",
          relationship: "supports",
          status: "user_supplied",
          strength: "strong",
          hypothesisId: "hyp-main",
        })
      );
    });

    expect(handleNotice).toHaveBeenCalledWith("Evidence item logged and verdict recalculated.");

    // Verify modal is closed
    expect(screen.queryByRole("dialog", { name: /Log new evidence/i })).toBeNull();

    // Re-open modal and verify fields are reset
    fireEvent.click(screen.getByRole("button", { name: /Detailed log/i }));
    const resetClaimInput = screen.getByPlaceholderText(/8 out of 10 controllers/i);
    expect(resetClaimInput).toHaveValue("");
  });

  it("closes modal on Cancel button click without submitting", () => {
    const handleAdd = vi.fn();
    render(<EvidenceLedgerView project={testProject} onAddEvidence={handleAdd} />);

    fireEvent.click(screen.getByRole("button", { name: /Detailed log/i }));
    expect(screen.getByRole("dialog", { name: /Log new evidence/i })).toBeInTheDocument();

    const cancelBtn = screen.getByRole("button", { name: /Cancel/i });
    fireEvent.click(cancelBtn);

    expect(screen.queryByRole("dialog", { name: /Log new evidence/i })).toBeNull();
    expect(handleAdd).not.toHaveBeenCalled();
  });
});

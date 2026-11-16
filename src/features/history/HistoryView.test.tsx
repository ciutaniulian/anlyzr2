import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HistoryView } from "./HistoryView";
import type { BusinessProject } from "../../domain/project";
import { mockProjects } from "../../mocks/mockProjects";

describe("HistoryView (Milestone 3 / F-14: Consolidated Timeline Category Filter)", () => {
  const sampleProject: BusinessProject = {
    ...mockProjects[0],
    id: "proj-hist-test",
    timeline: [
      {
        id: "tl-1",
        projectId: "proj-hist-test",
        type: "research",
        label: "Market report compiled",
        detail: "Found 12 competitor references",
        timestamp: "2026-10-20T10:00:00Z",
      },
      {
        id: "tl-2",
        projectId: "proj-hist-test",
        type: "evidence",
        label: "Customer quote logged",
        detail: "Buyer stated budget constraints",
        timestamp: "2026-10-21T11:00:00Z",
      },
      {
        id: "tl-3",
        projectId: "proj-hist-test",
        type: "decision",
        label: "Decision confirmed: STOP",
        detail: "Protected founder runway",
        timestamp: "2026-10-22T12:00:00Z",
      },
    ],
  };

  it("renders timeline events and displays condensed category filter with counts", () => {
    render(<HistoryView project={sampleProject} />);

    // Check header event count
    expect(screen.getByText(/3 of 3 events/i)).toBeInTheDocument();

    // Check select control exists with aria-label
    const select = screen.getByLabelText(/Filter timeline by category/i);
    expect(select).toBeInTheDocument();

    // Options inside select show item counts
    expect(screen.getByRole("option", { name: /All \(3\)/i })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: /Research \(1\)/i })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: /Evidence \(1\)/i })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: /Decisions \(1\)/i })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: /Experiments \(0\)/i })).toBeInTheDocument();

    // Dynamic pills only render categories with >0 events plus 'all'
    const buttons = screen.getAllByRole("button");
    const buttonTexts = buttons.map((b) => b.textContent);
    expect(buttonTexts.some((t) => t?.includes("all"))).toBe(true);
    expect(buttonTexts.some((t) => t?.includes("research"))).toBe(true);
    expect(buttonTexts.some((t) => t?.includes("evidence"))).toBe(true);
    expect(buttonTexts.some((t) => t?.includes("decision"))).toBe(true);
    // Categories with 0 events should NOT have pills
    expect(buttonTexts.some((t) => t?.includes("experiment"))).toBe(false);
    expect(buttonTexts.some((t) => t?.includes("outreach"))).toBe(false);
  });

  it("filters timeline when category is changed via select dropdown", async () => {
    const user = userEvent.setup();
    render(<HistoryView project={sampleProject} />);

    const select = screen.getByLabelText(/Filter timeline by category/i);
    await user.selectOptions(select, "evidence");

    expect(screen.getByText(/1 of 3 events/i)).toBeInTheDocument();
    expect(screen.getByText("Customer quote logged")).toBeInTheDocument();
    expect(screen.queryByText("Market report compiled")).not.toBeInTheDocument();
    expect(screen.queryByText("Decision confirmed: STOP")).not.toBeInTheDocument();
  });

  it("filters timeline when category pill button is clicked", () => {
    render(<HistoryView project={sampleProject} />);

    const researchPill = screen.getByRole("button", { name: /research/i });
    fireEvent.click(researchPill);

    expect(screen.getByText(/1 of 3 events/i)).toBeInTheDocument();
    expect(screen.getByText("Market report compiled")).toBeInTheDocument();
    expect(screen.queryByText("Customer quote logged")).not.toBeInTheDocument();
  });

  it("shows empty state when selecting category with 0 events", async () => {
    const user = userEvent.setup();
    render(<HistoryView project={sampleProject} />);

    const select = screen.getByLabelText(/Filter timeline by category/i);
    await user.selectOptions(select, "experiment");

    expect(screen.getByText(/0 of 3 events/i)).toBeInTheDocument();
    expect(screen.getByText(/No events match this filter/i)).toBeInTheDocument();
  });

  it("navigates to appropriate tab when an event card is clicked", () => {
    const handleNavigate = vi.fn();
    render(<HistoryView project={sampleProject} onNavigate={handleNavigate} />);

    const evidenceCard = screen.getByText("Customer quote logged").closest("article");
    expect(evidenceCard).toBeInTheDocument();
    fireEvent.click(evidenceCard!);

    expect(handleNavigate).toHaveBeenCalledWith("/projects/proj-hist-test/evidence");
  });
});

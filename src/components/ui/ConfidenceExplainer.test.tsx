import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { mockProjects } from "../../mocks/mockProjects";
import { ConfidenceExplainer } from "./ConfidenceExplainer";

describe("ConfidenceExplainer provenance", () => {
  it("does not label a real project with no evidence as verified", () => {
    render(<ConfidenceExplainer project={{ ...mockProjects[0], synthetic: false, evidence: [], sources: [] }} />);
    expect(screen.queryByText("Verified", { exact: true })).not.toBeInTheDocument();
    expect(screen.getByText("Calculated estimate")).toBeInTheDocument();
  });

  it("keeps synthetic scores explicitly identified", () => {
    render(<ConfidenceExplainer project={mockProjects[0]} />);
    expect(screen.getByText("Synthetic", { exact: true })).toBeInTheDocument();
  });

  it("renders the conflicting count as text rather than HTML markup", () => {
    render(<ConfidenceExplainer project={{ ...mockProjects[0], evidence: [{
      id: "contradiction", projectId: mockProjects[0].id, claimId: "claim", sourceId: "source",
      summary: "Buyer declined", status: "contradictory", strength: "strong", dimension: "demand", capturedAt: "2026-10-17T00:00:00Z",
    }] }} />);
    const header = screen.getByRole("button", { name: /Explain score/i });
    expect(header).toHaveTextContent("1 conflicting");
    expect(header.textContent).not.toContain("<strong");
  });
});

import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PricingSection } from "./PricingSection";

describe("Team pricing copy", () => {
  it("states the daily capacity and available Team workspace collaboration", () => {
    render(<PricingSection onSelectPlan={vi.fn()} />);

    expect(screen.getByText("2,500 validation credits / day")).toBeInTheDocument();
    expect(screen.getByText("Everything in Pro")).toBeInTheDocument();
    expect(screen.getByText(/Multi-seat Team workspace with member invitations/i)).toBeInTheDocument();
    expect(screen.queryByText(/Shared Evidence & Interview|Priority Technical Support/i)).not.toBeInTheDocument();
  });
});

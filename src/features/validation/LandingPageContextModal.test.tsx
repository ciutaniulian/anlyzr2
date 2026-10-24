import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { LandingPageContextModal } from "./components/LandingPageContextModal";

describe("LandingPageContextModal", () => {
  const defaultProps = {
    isOpen: true,
    onClose: vi.fn(),
    projectName: "Autonomous AP Reconciliation",
    targetCustomer: "Controllers at mid-sized commercial construction firms",
    currentHypothesis: "Contractors will request an AP reconciliation pilot before month-end close.",
    onApply: vi.fn(),
  };

  it("renders with title, prompt textarea, archetype cards, and live synthesis preview", () => {
    render(<LandingPageContextModal {...defaultProps} />);

    expect(screen.getByText("Landing Page Context Window")).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/Make it feel like an authoritative executive advisory practice/i)).toBeInTheDocument();
    expect(screen.getAllByText("B2B Enterprise Workflow")[0]).toBeInTheDocument();
    expect(screen.getByText("High-Touch Executive Service")).toBeInTheDocument();
    expect(screen.getByText("Dual-Sided Marketplace")).toBeInTheDocument();
    expect(screen.getByText("Consumer Lifestyle & Habit")).toBeInTheDocument();
    expect(screen.getByText("Live Context Synthesis Preview")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Apply Look to Landing Page/i })).toBeInTheDocument();
  });

  it("adds quick prompt chip to the prompt when clicked", async () => {
    render(<LandingPageContextModal {...defaultProps} />);

    const textarea = screen.getByPlaceholderText(/Make it feel like an authoritative executive advisory practice/i);
    expect(textarea).toHaveValue("");

    // Click first quick prompt chip
    const chip = screen.getByRole("button", { name: /\+ Cut 4 days/i });
    await userEvent.click(chip);

    expect(textarea).toHaveValue("Cut 4 days of month-end manual reconciliation. SOC2 Type II, zero ERP modifications.");
  });

  it("switches visual archetype to service and updates narrative stages", async () => {
    render(<LandingPageContextModal {...defaultProps} />);

    const serviceCard = screen.getByRole("button", { name: /High-Touch Executive Service/i });
    await userEvent.click(serviceCard);

    // Scenario journey updates to service stages
    expect(screen.getByText("Costly Bottleneck")).toBeInTheDocument();
    expect(screen.getByText("Hands-On Transformation")).toBeInTheDocument();
    expect(screen.getByText("Reserved Capacity")).toBeInTheDocument();
  });

  it("applies customized synthesis and closes modal on submit", async () => {
    const onApply = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();

    render(
      <LandingPageContextModal
        {...defaultProps}
        onApply={onApply}
        onClose={onClose}
      />
    );

    // Switch to Marketplace
    const mktCard = screen.getByRole("button", { name: /Dual-Sided Marketplace/i });
    await userEvent.click(mktCard);

    const applyBtn = screen.getByRole("button", { name: /Apply Look to Landing Page/i });
    await userEvent.click(applyBtn);

    await waitFor(() => {
      expect(onApply).toHaveBeenCalledWith(
        expect.objectContaining({
          variant: "marketplace",
          narrativeStages: ["Fragmented Market", "Liquidity & Trust", "Dual-Sided Intent"],
          cta: "Join waitlist",
        })
      );
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });
});

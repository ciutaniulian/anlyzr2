import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CommandPalette } from "./CommandPalette";
import type { BusinessProject } from "../../domain/project";

const mockProjects = [
  {
    id: "proj-1",
    name: "Enterprise Cloud Security",
    targetCustomer: "CISO",
    valueProposition: "Automated IAM audit",
    stage: "validation",
    status: "active",
    confidence: 82,
    createdAt: "2026-09-01T00:00:00Z",
    updatedAt: "2026-09-02T00:00:00Z",
    currentHypothesis: {
      id: "hyp-1",
      statement: "CISOs lack unified IAM visibility",
      targetCustomer: "CISO",
      category: "problem",
      status: "untested",
    },
    hypotheses: [],
    evidence: [],
    sources: [],
    claims: [],
  },
  {
    id: "proj-2",
    name: "FinTech Compliance Hub",
    targetCustomer: "Compliance Officers",
    valueProposition: "Real-time KYC verification",
    stage: "discovery",
    status: "active",
    confidence: 65,
    createdAt: "2026-09-01T00:00:00Z",
    updatedAt: "2026-09-02T00:00:00Z",
    currentHypothesis: {
      id: "hyp-2",
      statement: "KYC verification takes 3 days",
      targetCustomer: "Compliance",
      category: "problem",
      status: "untested",
    },
    hypotheses: [],
    evidence: [],
    sources: [],
    claims: [],
  },
] as unknown as BusinessProject[];

describe("CommandPalette Adversarial Edge Cases & VisionOS Fidelity", () => {
  it("does not render into DOM when isOpen is false", () => {
    const onNavigate = vi.fn();
    const onClose = vi.fn();

    render(
      <CommandPalette
        isOpen={false}
        projects={mockProjects}
        onClose={onClose}
        onNavigate={onNavigate}
      />
    );

    expect(screen.queryByRole("dialog", { name: /command palette/i })).toBeNull();
  });

  it("verifies VisionOS frosted glass styles and 20px border radius on command card", () => {
    const onNavigate = vi.fn();
    const onClose = vi.fn();

    render(
      <CommandPalette
        isOpen={true}
        projects={mockProjects}
        activeProject={mockProjects[0]}
        onClose={onClose}
        onNavigate={onNavigate}
      />
    );

    const dialog = screen.getByRole("dialog", { name: /command palette/i });
    expect(dialog).toBeInTheDocument();

    const commandCard = dialog.querySelector(".command-card") as HTMLElement;
    expect(commandCard).not.toBeNull();

    // Verify VisionOS frosted glass tokens from DESIGN.md
    expect(commandCard.style.borderRadius).toBe("20px");
    expect(commandCard.style.background).toBe("rgba(255, 255, 255, 0.88)");
    expect(commandCard.style.backdropFilter).toContain("blur(32px)");
    expect(commandCard.style.backdropFilter).toContain("saturate(190%)");
    expect(commandCard.style.boxShadow).toBe("0 24px 60px rgba(0, 0, 0, 0.18)");
    expect(commandCard.style.border).toBe("1px solid rgba(255, 255, 255, 0.9)");
  });

  it("handles keyboard navigation: ArrowDown, ArrowUp, Enter, and Escape", async () => {
    const onNavigate = vi.fn();
    const onClose = vi.fn();

    render(
      <CommandPalette
        isOpen={true}
        projects={mockProjects}
        activeProject={mockProjects[0]}
        onClose={onClose}
        onNavigate={onNavigate}
      />
    );

    // Initial state: first item is selected
    const buttons = screen.getAllByRole("button");
    expect(buttons[0]).toHaveClass("is-selected");

    // Press ArrowDown
    fireEvent.keyDown(window, { key: "ArrowDown" });
    expect(buttons[1]).toHaveClass("is-selected");

    // Press ArrowDown again
    fireEvent.keyDown(window, { key: "ArrowDown" });
    expect(buttons[2]).toHaveClass("is-selected");

    // Press ArrowUp
    fireEvent.keyDown(window, { key: "ArrowUp" });
    expect(buttons[1]).toHaveClass("is-selected");

    // Press Enter to navigate to selected item
    fireEvent.keyDown(window, { key: "Enter" });
    expect(onNavigate).toHaveBeenCalledWith("/projects/proj-1/evidence");
    expect(onClose).toHaveBeenCalledTimes(1);

    // Press Escape
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("clamps ArrowUp at 0 and ArrowDown at last item without overflowing or throwing", () => {
    const onNavigate = vi.fn();
    const onClose = vi.fn();

    render(
      <CommandPalette
        isOpen={true}
        projects={mockProjects}
        onClose={onClose}
        onNavigate={onNavigate}
      />
    );

    const buttons = screen.getAllByRole("button");
    const totalCount = buttons.length;

    // Press ArrowUp multiple times from top
    fireEvent.keyDown(window, { key: "ArrowUp" });
    fireEvent.keyDown(window, { key: "ArrowUp" });
    expect(buttons[0]).toHaveClass("is-selected");

    // Press ArrowDown far past the end
    for (let i = 0; i < totalCount + 10; i++) {
      fireEvent.keyDown(window, { key: "ArrowDown" });
    }
    expect(buttons[totalCount - 1]).toHaveClass("is-selected");
  });

  it("handles empty query vs filtered query and resets selectedIndex on filter change", async () => {
    const onNavigate = vi.fn();
    const onClose = vi.fn();

    render(
      <CommandPalette
        isOpen={true}
        projects={mockProjects}
        activeProject={mockProjects[0]}
        onClose={onClose}
        onNavigate={onNavigate}
      />
    );

    const input = screen.getByRole("textbox", { name: /search commands/i });

    // Empty query shows multiple categories
    expect(screen.getByText(/Lifecycle Stages/i)).toBeInTheDocument();
    expect(screen.getByText(/Project Views/i)).toBeInTheDocument();

    // Filter by specific search term
    await userEvent.type(input, "Dossier");

    expect(screen.getByText(/4\. Verdict & Dossier/i)).toBeInTheDocument();
    expect(screen.getByText(/Audited Dossier Memo/i)).toBeInTheDocument();
    expect(screen.queryByText(/Overview & Strategy/i)).toBeNull();

    // Search term with 0 matches
    await userEvent.clear(input);
    await userEvent.type(input, "xyznonexistentcommand999");

    expect(screen.getByText(/No matching commands or projects found/i)).toBeInTheDocument();

    // Pressing Enter when no items match does NOT crash or call onNavigate
    fireEvent.keyDown(window, { key: "Enter" });
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it("closes when clicking modal backdrop but remains open when clicking card inside", () => {
    const onNavigate = vi.fn();
    const onClose = vi.fn();

    render(
      <CommandPalette
        isOpen={true}
        projects={mockProjects}
        onClose={onClose}
        onNavigate={onNavigate}
      />
    );

    const dialog = screen.getByRole("dialog", { name: /command palette/i });
    const commandCard = dialog.querySelector(".command-card") as HTMLElement;

    // Clicking inside command card does NOT close
    fireEvent.mouseDown(commandCard);
    expect(onClose).not.toHaveBeenCalled();

    // Clicking backdrop directly calls onClose
    fireEvent.mouseDown(dialog);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

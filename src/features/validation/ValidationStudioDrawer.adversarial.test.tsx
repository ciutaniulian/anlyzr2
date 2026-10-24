import { describe, it, expect, vi } from "vitest";
import { useState } from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ValidationStudioDrawer } from "./components/ValidationStudioDrawer";
import { LandingPagePreviewFrame } from "./components/LandingPagePreviewFrame";
import type { ValidationLandingPage } from "../../domain/experiment";

describe("ValidationStudioDrawer (Adversarial Empirical Stress Tests)", () => {
  const defaultProps = {
    isOpen: true,
    onClose: vi.fn(),
    projectName: "QuantumLedger",
    targetCustomer: "Chief Risk Officers",
    currentHypothesis: "CROs will pay $2k/mo for automated risk provenance",
    initialHeadline: "Automated Risk Provenance",
    initialSubheadline: "Eliminate manual spreadsheet audits in minutes.",
    initialAudience: "Chief Risk Officers",
    initialValueProposition: "Instant compliance verification for regulated assets.",
    initialValuePropBullets: ["Continuous ledger verification", "Zero human tampering"],
    initialCta: "Join waitlist" as const,
    initialPricingSignal: "$2,000 / month flat",
    initialTrustElements: ["SOC2 Type II", "ISO 27001"],
    initialVariant: "b2b" as const,
    initialTone: "executive" as const,
    onSaveContent: vi.fn(),
    onApplySynthesis: vi.fn(),
    onLiveChange: vi.fn(),
  };

  it("1. Tests tab switching between [Content Copy] and [Brand & Aesthetics]", async () => {
    const user = userEvent.setup();
    render(<ValidationStudioDrawer {...defaultProps} />);

    // Initially in Content Copy tab
    expect(screen.getByRole("tab", { name: /Content Copy/i })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: /Brand & Aesthetics/i })).toHaveAttribute("aria-selected", "false");
    expect(screen.getByLabelText(/Page Headline/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Subheadline \/ Framing/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/Dictate Look & Positioning Instructions/i)).not.toBeInTheDocument();

    // Switch to Brand & Aesthetics tab
    const brandTab = screen.getByRole("tab", { name: /Brand & Aesthetics/i });
    await user.click(brandTab);

    expect(screen.getByRole("tab", { name: /Brand & Aesthetics/i })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: /Content Copy/i })).toHaveAttribute("aria-selected", "false");
    expect(screen.queryByLabelText(/Page Headline/i)).not.toBeInTheDocument();
    expect(screen.getByLabelText(/Dictate Look & Positioning Instructions/i)).toBeInTheDocument();

    // Switch back to Content Copy tab
    const copyTab = screen.getByRole("tab", { name: /Content Copy/i });
    await user.click(copyTab);

    expect(screen.getByRole("tab", { name: /Content Copy/i })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByLabelText(/Page Headline/i)).toBeInTheDocument();
  });

  it("2. Tests live copy input changes and onLiveChange event dispatch", async () => {
    const user = userEvent.setup();
    const handleLiveChange = vi.fn();
    render(<ValidationStudioDrawer {...defaultProps} onLiveChange={handleLiveChange} />);

    const headlineInput = screen.getByLabelText(/Page Headline/i);
    await user.clear(headlineInput);
    await user.type(headlineInput, "Next-Gen AI Auditing");

    expect(handleLiveChange).toHaveBeenCalled();
    const lastCall = handleLiveChange.mock.calls[handleLiveChange.mock.calls.length - 1][0];
    expect(lastCall.headline).toBe("Next-Gen AI Auditing");
    expect(lastCall.audience).toBe("Chief Risk Officers");
  });

  it("3. Tests archetype selection chips, tone pickers, and prompt dictation", async () => {
    const user = userEvent.setup();
    const handleApplySynthesis = vi.fn();
    const handleClose = vi.fn();

    render(
      <ValidationStudioDrawer
        {...defaultProps}
        initialTab="brand"
        onApplySynthesis={handleApplySynthesis}
        onClose={handleClose}
      />
    );

    // Verify Brand tab is active
    expect(screen.getByLabelText(/Dictate Look & Positioning Instructions/i)).toBeInTheDocument();

    // Click quick prompt chip
    const quickChip = screen.getAllByRole("button", { name: /\+ /i })[0];
    await user.click(quickChip);

    const promptInput = screen.getByLabelText(/Dictate Look & Positioning Instructions/i) as HTMLTextAreaElement;
    expect(promptInput.value.length).toBeGreaterThan(5);

    // Click an archetype button (High-Touch Executive Service)
    const serviceArchetype = screen.getByRole("button", { name: /High-Touch Executive Service/i });
    await user.click(serviceArchetype);

    // Click tone picker (urgent)
    const urgentTone = screen.getByRole("button", { name: /urgent/i });
    await user.click(urgentTone);

    // Apply look
    const applyButton = screen.getByRole("button", { name: /Apply Look to Landing Page/i });
    await user.click(applyButton);

    expect(handleApplySynthesis).toHaveBeenCalledOnce();
    const synthesizedResult = handleApplySynthesis.mock.calls[0][0];
    expect(synthesizedResult).toHaveProperty("headline");
    expect(synthesizedResult).toHaveProperty("cta");
    expect(handleClose).toHaveBeenCalledOnce();
  });

  it("4. Tests drawer dismissal: close button, backdrop click, and Esc key", async () => {
    const user = userEvent.setup();
    const handleClose = vi.fn();

    const { rerender } = render(<ValidationStudioDrawer {...defaultProps} onClose={handleClose} />);

    // Test close button
    const closeBtn = screen.getByRole("button", { name: /Close drawer/i });
    await user.click(closeBtn);
    expect(handleClose).toHaveBeenCalledTimes(1);

    // Test Escape key
    fireEvent.keyDown(window, { key: "Escape" });
    expect(handleClose).toHaveBeenCalledTimes(2);

    // Test backdrop click
    const backdrop = document.querySelector(".modal-backdrop") as HTMLElement;
    expect(backdrop).toBeInTheDocument();
    fireEvent.mouseDown(backdrop);
    expect(handleClose).toHaveBeenCalledTimes(3);

    // When closed, component cleans up
    rerender(<ValidationStudioDrawer {...defaultProps} isOpen={false} />);
  });

  it("5. Tests save copy form submission", async () => {
    const user = userEvent.setup();
    const handleSave = vi.fn();
    const handleClose = vi.fn();

    render(
      <ValidationStudioDrawer
        {...defaultProps}
        initialTab="copy"
        onSaveContent={handleSave}
        onClose={handleClose}
      />
    );

    const saveButton = screen.getByRole("button", { name: /Save Changes/i });
    await user.click(saveButton);

    expect(handleSave).toHaveBeenCalledOnce();
    expect(handleSave.mock.calls[0][0]).toEqual({
      headline: "Automated Risk Provenance",
      subheadline: "Eliminate manual spreadsheet audits in minutes.",
      audience: "Chief Risk Officers",
      valueProposition: "Instant compliance verification for regulated assets.",
      valuePropBullets: ["Continuous ledger verification", "Zero human tampering"],
      cta: "Join waitlist",
      pricingSignal: "$2,000 / month flat",
      trustElements: ["SOC2 Type II", "ISO 27001"],
    });
    expect(handleClose).toHaveBeenCalledOnce();
  });

  it("6. Verifies that live preview frame reflects changes without unhandled exceptions", async () => {
    const user = userEvent.setup();

    function IntegratedStudioHarness() {
      const [draft, setDraft] = useState<Partial<{
        headline: string;
        subheadline: string;
        audience: string;
        valueProposition: string;
        cta: ValidationLandingPage["cta"];
        pricingSignal: string;
      }>>({});

      return (
        <div>
          <LandingPagePreviewFrame
            headline={draft.headline || defaultProps.initialHeadline}
            subheadline={draft.subheadline || defaultProps.initialSubheadline}
            audience={draft.audience || defaultProps.initialAudience}
            valueProposition={draft.valueProposition || defaultProps.initialValueProposition}
            cta={draft.cta || defaultProps.initialCta}
            pricingSignal={draft.pricingSignal || defaultProps.initialPricingSignal}
          />
          <ValidationStudioDrawer
            {...defaultProps}
            onLiveChange={(updates) => setDraft(updates)}
          />
        </div>
      );
    }

    render(<IntegratedStudioHarness />);

    // Initial frame renders default headline
    expect(screen.getByRole("heading", { name: "Automated Risk Provenance" })).toBeInTheDocument();

    // Type new headline into drawer
    const headlineInput = screen.getByLabelText(/Page Headline/i);
    await user.clear(headlineInput);
    await user.type(headlineInput, "Empirical Audit Engine");

    // Verify live preview frame immediately displays the new headline
    expect(screen.getByRole("heading", { name: "Empirical Audit Engine" })).toBeInTheDocument();
  });
});

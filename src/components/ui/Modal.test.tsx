import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Modal } from "./Modal";
import { Drawer } from "./Drawer";
import { FeatureGateModal } from "./FeatureGate";
import { SubscriptionCheckoutModal } from "../../features/settings/SubscriptionCheckoutModal";

describe("Modal & Global Overlay Architecture", () => {
  it("does not steal focus from a field selected before the drawer autofocus timer", () => {
    vi.useFakeTimers();
    try {
      const { unmount } = render(<Drawer isOpen title="Fast input" onClose={vi.fn()}><input aria-label="Draft" /></Drawer>);
      const input = screen.getByRole("textbox", { name: "Draft" });
      input.focus();
      act(() => vi.advanceTimersByTime(20));
      expect(input).toHaveFocus();
      unmount();
    } finally { vi.useRealTimers(); }
  });

  it("captures the latest trigger origin when opening without resetting focus on origin rerenders", () => {
    const close = vi.fn();
    const { rerender } = render(<Modal isOpen={false} title="Origin" triggerOrigin={{ x: 10, y: 20 }} onClose={close}><input aria-label="Draft" /></Modal>);
    rerender(<Modal isOpen={true} title="Origin" triggerOrigin={{ x: 30, y: 40 }} onClose={close}><input aria-label="Draft" /></Modal>);
    const content = screen.getByRole("dialog").querySelector<HTMLElement>(".modal-dialog-content")!;
    expect(content.style.getPropertyValue("--origin-x")).toBe("30px");
    expect(content.style.getPropertyValue("--origin-y")).toBe("40px");
    const input = screen.getByRole("textbox", { name: "Draft" });
    input.focus();
    rerender(<Modal isOpen={true} title="Origin" triggerOrigin={{ x: 50, y: 60 }} onClose={() => {}}><input aria-label="Draft" /></Modal>);
    expect(input).toHaveFocus();
    expect(content.style.getPropertyValue("--origin-x")).toBe("30px");
  });

  it.each([["Modal", Modal], ["Drawer", Drawer]] as const)("keeps focus and uses the latest Escape callback after rerender (%s)", async (_name, Overlay) => {
    const previousClose = vi.fn();
    const latestClose = vi.fn();
    const trigger = document.createElement("button");
    document.body.append(trigger);
    trigger.focus();
    const { rerender, unmount } = render(
      <Overlay isOpen={true} title="Rerender overlay" onClose={previousClose}>
        <input aria-label="Draft" /><button>Last action</button>
      </Overlay>,
    );
    const close = screen.getByRole("button", { name: /Close (dialog|drawer)/ });
    await waitFor(() => expect(close).toHaveFocus());
    const input = screen.getByRole("textbox", { name: "Draft" });
    input.focus();
    rerender(
      <Overlay isOpen={true} title="Rerender overlay" onClose={latestClose}>
        <input aria-label="Draft" /><button>Last action</button>
      </Overlay>,
    );
    expect(input).toHaveFocus();
    expect(document.body.style.overflow).toBe("hidden");
    screen.getByRole("button", { name: "Last action" }).focus();
    await userEvent.tab();
    expect(close).toHaveFocus();
    await userEvent.tab({ shift: true });
    expect(screen.getByRole("button", { name: "Last action" })).toHaveFocus();
    await userEvent.keyboard("{Escape}");
    expect(previousClose).not.toHaveBeenCalled();
    expect(latestClose).toHaveBeenCalledOnce();
    unmount();
    expect(trigger).toHaveFocus();
    trigger.remove();
  });

  it.each([["Modal", Modal, 180], ["Drawer", Drawer, 200]] as const)("focuses after opening and cancels a pending exit on reopen (%s)", (_name, Overlay, exitDelay) => {
    vi.useFakeTimers();
    try {
      const close = vi.fn();
      const { rerender, unmount } = render(<Overlay isOpen={false} title="Lifecycle" onClose={close}><button>Inside</button></Overlay>);
      const setOpen = (isOpen: boolean) => rerender(<Overlay isOpen={isOpen} title="Lifecycle" onClose={close}><button>Inside</button></Overlay>);
      setOpen(true);
      act(() => vi.advanceTimersByTime(20));
      expect(screen.getByRole("button", { name: /Close (dialog|drawer)/ })).toHaveFocus();
      setOpen(false);
      expect(screen.getByRole("dialog")).toHaveClass("is-exiting");
      act(() => vi.advanceTimersByTime(exitDelay - 1));
      expect(screen.getByRole("dialog")).toBeInTheDocument();
      setOpen(true);
      act(() => vi.advanceTimersByTime(exitDelay));
      expect(screen.getByRole("dialog")).toHaveClass("is-entering");
      expect(document.body.style.overflow).toBe("hidden");
      setOpen(false);
      act(() => vi.advanceTimersByTime(exitDelay));
      expect(screen.queryByRole("dialog")).toBeNull();
      fireEvent.keyDown(window, { key: "Escape" });
      expect(close).not.toHaveBeenCalled();
      expect(document.body.style.overflow).toBe("");
      unmount();
    } finally {
      vi.useRealTimers();
    }
  });

  it("renders into document.body portal and covers viewport", () => {
    const handleClose = vi.fn();
    const { unmount } = render(
      <div id="nested-container">
        <Modal isOpen={true} title="Test Global Modal" subtitle="Testing portal hierarchy" onClose={handleClose}>
          <p>Modal inner content</p>
        </Modal>
      </div>
    );

    const dialog = screen.getByRole("dialog", { name: /Test Global Modal/i });
    expect(dialog).toBeInTheDocument();
    // Verify dialog is a direct child of body portal (not trapped in nested container)
    expect(document.body.contains(dialog)).toBe(true);
    expect(dialog.closest("#nested-container")).toBeNull();

    unmount();
  });

  it("locks body scroll while open and cleanly restores it on close", async () => {
    const handleClose = vi.fn();
    expect(document.body.style.overflow).toBe("");

    const { rerender } = render(
      <Modal isOpen={true} title="Scroll Lock Test" onClose={handleClose}>
        <div>Testing scroll lock</div>
      </Modal>
    );

    expect(document.body.style.overflow).toBe("hidden");

    rerender(
      <Modal isOpen={false} title="Scroll Lock Test" onClose={handleClose}>
        <div>Testing scroll lock</div>
      </Modal>
    );

    await waitFor(() => {
      expect(document.body.style.overflow).toBe("");
    });
  });

  it("supports multiple concurrent modals without leaking scroll lock", async () => {
    const { rerender, unmount } = render(
      <>
        <Modal isOpen={true} title="Modal A" onClose={() => {}}>
          <div>A</div>
        </Modal>
        <Modal isOpen={true} title="Modal B" onClose={() => {}}>
          <div>B</div>
        </Modal>
      </>
    );

    expect(document.body.style.overflow).toBe("hidden");

    // Close Modal A, Modal B still open -> overflow should still be hidden
    rerender(
      <>
        <Modal isOpen={false} title="Modal A" onClose={() => {}}>
          <div>A</div>
        </Modal>
        <Modal isOpen={true} title="Modal B" onClose={() => {}}>
          <div>B</div>
        </Modal>
      </>
    );
    expect(document.body.style.overflow).toBe("hidden");

    // Close Modal B -> overflow should be restored
    rerender(
      <>
        <Modal isOpen={false} title="Modal A" onClose={() => {}}>
          <div>A</div>
        </Modal>
        <Modal isOpen={false} title="Modal B" onClose={() => {}}>
          <div>B</div>
        </Modal>
      </>
    );

    await waitFor(() => {
      expect(document.body.style.overflow).toBe("");
    });

    unmount();
  });

  it("closes on Escape key and clicking backdrop", async () => {
    const handleClose = vi.fn();
    render(
      <Modal isOpen={true} title="Dismiss Test" onClose={handleClose}>
        <button type="button">Inside</button>
      </Modal>
    );

    await userEvent.keyboard("{Escape}");
    expect(handleClose).toHaveBeenCalledTimes(1);

    handleClose.mockClear();
    const backdrop = screen.getByRole("dialog");
    await userEvent.click(backdrop);
    expect(handleClose).toHaveBeenCalledTimes(1);
  });

  it("traps focus within modal boundaries", async () => {
    render(
      <Modal isOpen={true} title="Focus Trap Test" onClose={() => {}}>
        <input data-testid="first-input" />
        <button type="button" data-testid="second-button">Second</button>
      </Modal>
    );

    const closeBtn = screen.getByRole("button", { name: /Close dialog/i });
    const secondBtn = screen.getByTestId("second-button");

    // When on the last element and pressing Tab, focus wraps to the first element (closeBtn)
    secondBtn.focus();
    expect(document.activeElement).toBe(secondBtn);
    await userEvent.tab();
    expect(document.activeElement).toBe(closeBtn);

    // When on the first element and pressing Shift+Tab, focus wraps to the last element (secondBtn)
    closeBtn.focus();
    expect(document.activeElement).toBe(closeBtn);
    await userEvent.tab({ shift: true });
    expect(document.activeElement).toBe(secondBtn);
  });

  it("renders Drawer into document.body portal with scroll lock", async () => {
    const handleClose = vi.fn();
    const { unmount } = render(
      <div id="drawer-host">
        <Drawer isOpen={true} title="Provenance Drawer" subtitle="Source Info" onClose={handleClose}>
          <p>Drawer details</p>
        </Drawer>
      </div>
    );

    const drawer = screen.getByRole("dialog", { name: /Provenance Drawer/i });
    expect(drawer).toBeInTheDocument();
    expect(drawer.closest("#drawer-host")).toBeNull();
    expect(document.body.contains(drawer)).toBe(true);
    expect(document.body.style.overflow).toBe("hidden");

    unmount();
    await waitFor(() => {
      expect(document.body.style.overflow).toBe("");
    });
  });

  it("FeatureGateModal renders portaled dialog and opens upgrade", async () => {
    const handleOpenUpgrade = vi.fn();
    const handleClose = vi.fn();

    render(
      <FeatureGateModal
        isOpen={true}
        feature="experiments_unlimited"
        currentTier="free"
        onClose={handleClose}
        onOpenUpgrade={handleOpenUpgrade}
      />
    );

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText(/Unlimited Validation Experiments/i)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /Upgrade to Builder/i }));
    expect(handleOpenUpgrade).toHaveBeenCalledWith("builder");
  });

  it("offers the Team plan when collaboration requires an upgrade", async () => {
    const handleOpenUpgrade = vi.fn();
    render(
      <FeatureGateModal
        isOpen={true}
        feature="team_collaboration"
        currentTier="pro"
        onClose={vi.fn()}
        onOpenUpgrade={handleOpenUpgrade}
      />
    );

    expect(screen.getByRole("dialog", { name: /Upgrade required for Team Collaboration/i })).toBeInTheDocument();
    expect(screen.getByText(/Invite members to a shared Team workspace/i)).toBeInTheDocument();
    expect(screen.getByText(/Required Plan/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Upgrade to Team Plan/i }));
    expect(handleOpenUpgrade).toHaveBeenCalledWith("team");
  });

  it("SubscriptionCheckoutModal renders in portal with tier selection and billing interval", async () => {
    const handleUpgrade = vi.fn();
    const handleClose = vi.fn();

    render(
      <SubscriptionCheckoutModal
        isOpen={true}
        currentTier="free"
        initialSelectedTier="pro"
        onClose={handleClose}
        onUpgrade={handleUpgrade}
      />
    );

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText(/Upgrade your validation capacity/i)).toBeInTheDocument();
    expect(screen.getByText(/What's included in Pro:/i)).toBeInTheDocument();

    // Toggle billing interval
    await userEvent.click(screen.getByRole("button", { name: /Annual \(20% discount\)/i }));
    expect(screen.getByText(/\$65\/month \(billed annually\)/i)).toBeInTheDocument();

    // Submit checkout simulation
    await userEvent.click(screen.getByRole("button", { name: /Upgrade to Pro/i }));
    expect(handleUpgrade).toHaveBeenCalledWith("pro", "yearly");
  });
});

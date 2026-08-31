import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Modal } from "./Modal";
import { Drawer } from "./Drawer";
import { FeatureGateModal } from "./FeatureGate";
import { SubscriptionCheckoutModal } from "../../features/settings/SubscriptionCheckoutModal";

describe("Modal & Global Overlay Architecture", () => {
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

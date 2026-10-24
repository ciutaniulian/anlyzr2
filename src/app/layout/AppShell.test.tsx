import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { AppShell } from "./AppShell";

it("contains mobile navigation focus, dismisses with Escape, and restores the page", async () => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
  const user = userEvent.setup();
  const { unmount } = render(
    <AppShell route={{ name: "settings" }} projects={[]} subscription={null}
      onNavigate={vi.fn()} onCommandOpen={vi.fn()} onNewProject={vi.fn()}>
      <button>Page action</button>
    </AppShell>,
  );
  const trigger = screen.getByRole("button", { name: "Open navigation" });
  const nav = screen.getByLabelText("Workspace navigation");
  // The switcher's CSS transition can retain inherited hidden visibility when the drawer opens.
  nav.querySelector<HTMLElement>(".workspace-switcher")!.style.visibility = "hidden";
  expect(nav).toHaveAttribute("inert");
  await user.click(trigger);
  const first = screen.getByRole("button", { name: "Dashboard" });
  const close = screen.getByRole("button", { name: "Close navigation" });
  expect(first).toHaveFocus();
  expect(screen.getByRole("main")).toHaveAttribute("inert");
  expect(trigger.closest(".mobile-bar")).toHaveAttribute("inert");
  expect(document.body.style.overflow).toBe("hidden");
  await user.tab({ shift: true });
  expect(close).toHaveFocus();
  await user.tab();
  expect(first).toHaveFocus();
  await user.keyboard("{Escape}");
  expect(screen.queryByRole("button", { name: "Close navigation" })).toBeNull();
  expect(trigger).toHaveFocus();
  expect(nav).toHaveAttribute("inert");
  expect(screen.getByRole("main")).not.toHaveAttribute("inert");
  expect(document.body.style.overflow).toBe("");
  await user.click(trigger);
  unmount();
  expect(document.body.style.overflow).toBe("");
  vi.unstubAllGlobals();
});

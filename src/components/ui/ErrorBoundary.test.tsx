import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ErrorBoundary } from "./ErrorBoundary";
import * as clientErrorReporter from "../../services/clientErrorReporter";

function AlwaysThrows({ message }: { message: string }): never {
  throw new Error(message);
}

describe("ErrorBoundary", () => {
  afterEach(() => {
    clientErrorReporter.resetClientErrorReporter();
    vi.restoreAllMocks();
  });

  it("reports caught render errors with message, stack, and componentStack", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const reportSpy = vi.spyOn(clientErrorReporter, "reportClientError");

    render(
      <ErrorBoundary fallbackTitle="Broken view">
        <AlwaysThrows message="Widget exploded" />
      </ErrorBoundary>,
    );

    expect(screen.getByRole("alert")).toHaveTextContent("Broken view");
    expect(screen.getByRole("alert")).toHaveTextContent("Widget exploded");
    expect(reportSpy).toHaveBeenCalledTimes(1);
    expect(reportSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        message: "Widget exploded",
        stack: expect.any(String),
        componentStack: expect.stringContaining("AlwaysThrows"),
      }),
    );
  });

  it("deduplicates repeated identical crashes across retries in the same session", async () => {
    const user = userEvent.setup();
    vi.spyOn(console, "error").mockImplementation(() => {});
    clientErrorReporter.resetClientErrorReporter({ enabled: true });
    const sendBeacon = vi.fn().mockReturnValue(true);
    Object.defineProperty(navigator, "sendBeacon", { value: sendBeacon, configurable: true });

    render(
      <ErrorBoundary>
        <AlwaysThrows message="Persistent render crash" />
      </ErrorBoundary>,
    );

    expect(sendBeacon).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole("button", { name: /Retry view/i }));

    expect(screen.getByRole("alert")).toHaveTextContent("Persistent render crash");
    expect(sendBeacon).toHaveBeenCalledTimes(1);
  });
});

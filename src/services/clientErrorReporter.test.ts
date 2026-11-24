import { afterEach, describe, expect, it, vi } from "vitest";
import { extractErrorDetails, reportClientError, resetClientErrorReporter } from "./clientErrorReporter";

describe("clientErrorReporter", () => {
  afterEach(() => {
    resetClientErrorReporter();
    vi.restoreAllMocks();
  });

  it("is a no-op in test/mock mode unless explicitly enabled", () => {
    const sendBeacon = vi.fn().mockReturnValue(true);
    Object.defineProperty(navigator, "sendBeacon", { value: sendBeacon, configurable: true });
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 204 }));

    expect(reportClientError({ message: "Suppressed in test mode" })).toBe(false);
    expect(sendBeacon).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("posts JSON payload via navigator.sendBeacon when available", async () => {
    resetClientErrorReporter({ enabled: true });
    const sendBeacon = vi.fn().mockReturnValue(true);
    Object.defineProperty(navigator, "sendBeacon", { value: sendBeacon, configurable: true });
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    const sent = reportClientError({
      route: "/projects/p-1",
      message: "Boom",
      stack: "Error: Boom\n    at App.tsx:10",
      componentStack: "    at BrokenComponent",
    });

    expect(sent).toBe(true);
    expect(sendBeacon).toHaveBeenCalledTimes(1);
    const [url, blob] = sendBeacon.mock.calls[0] as [string, Blob];
    expect(url).toMatch(/\/api\/client-errors$/);
    expect(blob).toBeInstanceOf(Blob);
    expect(blob.type).toBe("application/json");
    expect(JSON.parse(await blob.text())).toEqual({
      route: "/projects/p-1",
      message: "Boom",
      stack: "Error: Boom\n    at App.tsx:10",
      componentStack: "    at BrokenComponent",
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("falls back to fire-and-forget fetch when sendBeacon returns false or is absent", () => {
    resetClientErrorReporter({ enabled: true });
    const sendBeacon = vi.fn().mockReturnValue(false);
    Object.defineProperty(navigator, "sendBeacon", { value: sendBeacon, configurable: true });
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("offline"));

    const sent = reportClientError({
      route: "/diagnosis",
      message: "Network failure",
    });

    expect(sent).toBe(true);
    expect(sendBeacon).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/\/api\/client-errors$/);
    expect(init.method).toBe("POST");
    expect(init.keepalive).toBe(true);
    expect(init.headers).toEqual({ "Content-Type": "application/json" });
    expect(JSON.parse(String(init.body))).toEqual({
      route: "/diagnosis",
      message: "Network failure",
    });
  });

  it("deduplicates identical errors on the same route per session", () => {
    resetClientErrorReporter({ enabled: true });
    const sendBeacon = vi.fn().mockReturnValue(true);
    Object.defineProperty(navigator, "sendBeacon", { value: sendBeacon, configurable: true });

    expect(reportClientError({ route: "/projects", message: "Same error", stack: "Error: Same\n at line 1" })).toBe(true);
    expect(reportClientError({ route: "/projects", message: "Same error", stack: "Error: Same\n at line 1" })).toBe(false);
    expect(reportClientError({ route: "/settings", message: "Same error", stack: "Error: Same\n at line 1" })).toBe(true);
    expect(reportClientError({ route: "/projects", message: "Different error", stack: "Error: Same\n at line 1" })).toBe(true);
    expect(sendBeacon).toHaveBeenCalledTimes(3);
  });

  it("caps oversized payload fields and never throws on transport errors", async () => {
    resetClientErrorReporter({ enabled: true });
    const sendBeacon = vi.fn().mockReturnValue(true);
    Object.defineProperty(navigator, "sendBeacon", { value: sendBeacon, configurable: true });

    const sent = reportClientError({
      route: "/r".repeat(200),
      message: "m".repeat(1000),
      stack: "s".repeat(3000),
      componentStack: "c".repeat(3000),
    });

    expect(sent).toBe(true);
    const [, blob] = sendBeacon.mock.calls[0] as [string, Blob];
    const parsed = JSON.parse(await blob.text()) as { route: string; message: string; stack: string; componentStack: string };
    expect(parsed.route.length).toBe(256);
    expect(parsed.message.length).toBe(500);
    expect(parsed.stack.length).toBe(1500);
    expect(parsed.componentStack.length).toBe(1000);

    sendBeacon.mockImplementation(() => {
      throw new Error("beacon crashed");
    });
    expect(reportClientError({ route: "/other", message: "Should not throw" })).toBe(false);
  });

  it("extractErrorDetails normalizes Error instances, strings, and unknown values", () => {
    const err = new Error("Boom");
    expect(extractErrorDetails(err)).toEqual({ message: "Boom", stack: err.stack });
    expect(extractErrorDetails("String failure")).toEqual({ message: "String failure" });
    expect(extractErrorDetails({ code: 500 }, "Fallback")).toEqual({ message: "Fallback" });
  });
});

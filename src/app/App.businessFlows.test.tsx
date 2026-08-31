import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { App } from "./App";

describe("App Router & Business Flow Integration", () => {
  it("renders public validation landing page standalone at /v/:slug", async () => {
    window.history.pushState({}, "", "/v/contractor-invoice-ai");
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText(/Automate Construction AP Invoicing/i)).toBeInTheDocument();
    });

    expect(screen.getByText(/Analyzr Public Validation Preview/i)).toBeInTheDocument();
    expect(screen.getByText(/Request pilot/i)).toBeInTheDocument();
  });

  it("renders auth shell at /login", async () => {
    window.history.pushState({}, "", "/login");
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText(/Sign in to Analyzr/i)).toBeInTheDocument();
    });

    expect(screen.getByText(/One-Click Demo Sign In/i)).toBeInTheDocument();
  });

  it("renders project overview with hypothesis and explicit decision controls", async () => {
    window.history.pushState({}, "", "/projects/proj-b2b");
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText(/Active Hypothesis/i)).toBeInTheDocument();
    });

    expect(screen.getByText(/Record \/ confirm decision/i)).toBeInTheDocument();
    expect(screen.getByText(/New hypothesis/i)).toBeInTheDocument();
  });
});

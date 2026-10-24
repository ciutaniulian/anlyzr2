import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { resetMockState, addCustomDomain, simulateVerifyCustomDomain } from "../services/mock/projectService";
import { isCustomDomainHost, parseRoute } from "./routes";
import { App } from "./App";

describe("App (Custom Domain Host Routing)", () => {
  beforeEach(() => {
    resetMockState();
    window.history.pushState({}, "", "/");
  });

  it("identifies custom domains vs system hosts accurately", () => {
    expect(isCustomDomainHost("localhost")).toBe(false);
    expect(isCustomDomainHost("127.0.0.1")).toBe(false);
    expect(isCustomDomainHost("0.0.0.0")).toBe(false);
    expect(isCustomDomainHost("::1")).toBe(false);
    expect(isCustomDomainHost("anlyzr.dev")).toBe(false);
    expect(isCustomDomainHost("api.anlyzr.dev")).toBe(false);
    expect(isCustomDomainHost("domains.anlyzr.dev")).toBe(false);
    expect(isCustomDomainHost("my-app.vercel.app")).toBe(false);
    expect(isCustomDomainHost("my-app.netlify.app")).toBe(false);

    expect(isCustomDomainHost("validate.mybrand.com")).toBe(true);
    expect(isCustomDomainHost("try.acmecorp.io:8080")).toBe(true);
    expect(isCustomDomainHost("landing.startup.co")).toBe(true);
  });

  it("parses custom domain routes via hostname or query parameters", () => {
    // Via custom hostname
    const routeFromHost = parseRoute("/", "validate.mybrand.com");
    expect(routeFromHost).toEqual({
      name: "public_custom_domain",
      domain: "validate.mybrand.com",
    });

    // Via ?host= query parameter (local dev / testing)
    const routeFromQuery = parseRoute("/", "localhost", "?host=try.acme.co");
    expect(routeFromQuery).toEqual({
      name: "public_custom_domain",
      domain: "try.acme.co",
    });

    // Via ?domain= query parameter
    const routeFromDomainParam = parseRoute("/", "localhost", "?domain=launch.brand.com");
    expect(routeFromDomainParam).toEqual({
      name: "public_custom_domain",
      domain: "launch.brand.com",
    });
  });

  it("renders PublicValidationPage when routed via ?host= parameter", async () => {
    // Connect and simulate-verify a domain on the demo project
    const domain = await addCustomDomain("proj-b2b", { domain: "validate.testcorp.com" });
    await simulateVerifyCustomDomain("proj-b2b", domain.id);

    window.history.pushState({}, "", "/?host=validate.testcorp.com");
    render(<App />);

    // Should load the public landing page directly without workspace home
    await waitFor(() => {
      expect(screen.queryByText(/What business idea are we validating/i)).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: /Request pilot/i })).toBeInTheDocument();
    });
  });
});

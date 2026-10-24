import { afterEach, describe, expect, it, vi } from "vitest";
import { HttpPublicValidationService } from "./httpPublicValidationService";

const service = new HttpPublicValidationService();

afterEach(() => vi.unstubAllGlobals());

describe("public page HTTP loading", () => {
  it("returns null for a missing slug", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 404 })));
    await expect(service.getPage("missing")).resolves.toBeNull();
  });

  it("surfaces server failures for slugs and custom domains", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 503 })));
    await expect(service.getPage("campaign")).rejects.toMatchObject({ status: 503 });
    await expect(service.resolveCustomDomain("example.org")).rejects.toMatchObject({ status: 503 });
  });
});

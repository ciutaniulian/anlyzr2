// @vitest-environment node
import { mkdtempSync, readFileSync, rmSync, rmdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { initializeStaging, readStaging, validateStaging } from "../scripts/staging-preflight";

const valid = {
  POSTGRES_DB: "anlyzr_staging", POSTGRES_USER: "anlyzr", POSTGRES_PASSWORD: "a".repeat(64), JWT_SECRET: "b".repeat(64),
  STRIPE_API_KEY: "sk_test_fixture", STRIPE_WEBHOOK_SECRET: "whsec_fixture",
  STRIPE_PRICE_BUILDER_MONTHLY: "price_BM", STRIPE_PRICE_BUILDER_YEARLY: "price_BY", STRIPE_PRICE_PRO_MONTHLY: "price_PM",
  STRIPE_PRICE_PRO_YEARLY: "price_PY", STRIPE_PRICE_TEAM_MONTHLY: "price_TM", STRIPE_PRICE_TEAM_YEARLY: "price_TY",
  EMAIL_PROVIDER: "sendgrid", EMAIL_FROM: "sender@example.test", SENDGRID_API_KEY: "privateSendgridFixture",
  ANLYZR_BOARD_OPENAI_API_KEY: "privateOpenaiFixture", TAVILY_API_KEY: "privateTavilyFixture",
};

describe("local staging preflight", () => {
  it("accepts sandbox credentials and authenticated SMTP as an alternative", () => {
    expect(validateStaging(valid)).toEqual([]);
    expect(validateStaging({ ...valid, STRIPE_API_KEY: "rk_test_restricted" })).toEqual([]);
    expect(validateStaging({ ...valid, STRIPE_API_KEY: "rkcs_test_temporary" })).toEqual([]);
    expect(validateStaging({ ...valid, EMAIL_PROVIDER: "smtp", SENDGRID_API_KEY: "", SMTP_HOST: "smtp.example.test", SMTP_USER: "sender", SMTP_PASS: "privateSMTPFixture" })).toEqual([]);
  });
  it.each(["sk_live_sensitive", "rk_live_sensitive", "mock", "test"])("refuses non-sandbox billing: %s", (key) => {
    const errors = validateStaging({ ...valid, STRIPE_API_KEY: key });
    expect(errors.join("\n")).toContain("STRIPE_API_KEY");
    expect(errors).toEqual(["STRIPE_API_KEY: only a Stripe sandbox/test key is allowed"]);
  });
  it("reports missing providers, duplicate prices and unsafe secrets without exposing values", () => {
    const errors = validateStaging({ ...valid, JWT_SECRET: valid.POSTGRES_PASSWORD, STRIPE_PRICE_TEAM_YEARLY: valid.STRIPE_PRICE_TEAM_MONTHLY, EMAIL_PROVIDER: "console", ANLYZR_BOARD_OPENAI_API_KEY: "" });
    expect(errors).toHaveLength(4);
    expect(errors.join("\n")).not.toContain(valid.POSTGRES_PASSWORD);
  });
  it("initializes separate secrets once and checks effective process overrides", () => {
    const directory = mkdtempSync(join(tmpdir(), "anlyzr-staging-"));
    try {
      const path = join(directory, ".env.staging");
      expect(initializeStaging(path, "POSTGRES_PASSWORD=\nJWT_SECRET=\n")).toBe(true);
      const values = readStaging(path, {});
      expect(values.JWT_SECRET).toHaveLength(64);
      expect(values.POSTGRES_PASSWORD).not.toBe(values.JWT_SECRET);
      const before = readFileSync(path, "utf8");
      expect(initializeStaging(path, "replacement")).toBe(false);
      expect(readFileSync(path, "utf8")).toBe(before);
      writeFileSync(path, "STRIPE_API_KEY=sk_test_fixture\nSMTP_PASS='literal$with#symbols'\n");
      const effective = readStaging(path, { STRIPE_API_KEY: "sk_live_sensitive" });
      expect(effective.SMTP_PASS).toBe("literal$with#symbols");
      expect(validateStaging({ ...valid, ...effective }).join("\n")).toContain("only a Stripe sandbox/test key");
    } finally {
      rmSync(join(directory, ".env.staging"), { force: true });
      rmdirSync(directory);
    }
  });
});

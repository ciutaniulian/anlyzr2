import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseEnv } from "node:util";
import { fileURLToPath } from "node:url";

export type StagingValues = Record<string, string | undefined>;
const priceKeys = ["BUILDER_MONTHLY", "BUILDER_YEARLY", "PRO_MONTHLY", "PRO_YEARLY", "TEAM_MONTHLY", "TEAM_YEARLY"].map((name) => `STRIPE_PRICE_${name}`);

export function validateStaging(values: StagingValues): string[] {
  const errors: string[] = [];
  const required = ["POSTGRES_DB", "POSTGRES_USER", "POSTGRES_PASSWORD", "JWT_SECRET", "STRIPE_API_KEY", "STRIPE_WEBHOOK_SECRET", ...priceKeys, "EMAIL_FROM", "ANLYZR_BOARD_OPENAI_API_KEY", "TAVILY_API_KEY"];
  for (const key of required) if (!values[key]?.trim()) errors.push(`${key}: required`);
  for (const key of ["POSTGRES_PASSWORD", "JWT_SECRET"]) {
    if (values[key] && Buffer.byteLength(values[key]!) < 32) errors.push(`${key}: use at least 32 bytes`);
  }
  if (values.POSTGRES_PASSWORD && values.POSTGRES_PASSWORD === values.JWT_SECRET) errors.push("JWT_SECRET: must differ from the database password");
  if (values.STRIPE_API_KEY && !/^(sk|rk|rkcs)_test_[A-Za-z0-9_-]+$/.test(values.STRIPE_API_KEY)) errors.push("STRIPE_API_KEY: only a Stripe sandbox/test key is allowed");
  if (values.STRIPE_WEBHOOK_SECRET && !/^whsec_[A-Za-z0-9]+$/.test(values.STRIPE_WEBHOOK_SECRET)) errors.push("STRIPE_WEBHOOK_SECRET: use the signing secret from Stripe CLI");
  const prices = priceKeys.map((key) => values[key]).filter(Boolean);
  for (const key of priceKeys) if (values[key] && !/^price_[A-Za-z0-9]+$/.test(values[key]!)) errors.push(`${key}: use a sandbox price ID`);
  if (new Set(prices).size !== prices.length) errors.push("STRIPE_PRICE_*: each tier/interval needs its own price ID");
  if (values.EMAIL_FROM && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.EMAIL_FROM)) errors.push("EMAIL_FROM: use a verified sender address");
  if (values.EMAIL_PROVIDER === "sendgrid") {
    if (!values.SENDGRID_API_KEY?.trim()) errors.push("SENDGRID_API_KEY: required for SendGrid");
  } else if (values.EMAIL_PROVIDER === "smtp") {
    for (const key of ["SMTP_HOST", "SMTP_USER", "SMTP_PASS"]) if (!values[key]?.trim()) errors.push(`${key}: required for SMTP`);
    const port = Number(values.SMTP_PORT || "587");
    if (!Number.isInteger(port) || port < 1 || port > 65535) errors.push("SMTP_PORT: invalid port");
  } else errors.push("EMAIL_PROVIDER: select sendgrid or smtp; console simulation is not staging delivery");
  return errors;
}

export function readStaging(path: string, overrides: StagingValues = process.env): StagingValues {
  return { ...parseEnv(readFileSync(path, "utf8")), ...overrides };
}

export function initializeStaging(path: string, template: string): boolean {
  if (existsSync(path)) return false;
  const text = template.replace(/^POSTGRES_PASSWORD=\r?$/m, `POSTGRES_PASSWORD=${randomBytes(32).toString("hex")}`)
    .replace(/^JWT_SECRET=\r?$/m, `JWT_SECRET=${randomBytes(32).toString("hex")}`);
  writeFileSync(path, text, { flag: "wx", mode: 0o600 });
  return true;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const path = resolve(".env.staging");
  if (process.argv.includes("--init")) {
    const created = initializeStaging(path, readFileSync(new URL("../.env.staging.example", import.meta.url), "utf8"));
    console.log(created ? "Created .env.staging with separate random local secrets. Add sandbox provider credentials before starting." : "Preserved existing .env.staging.");
  } else if (!existsSync(path)) {
    console.error("Missing .env.staging. Run npm run staging:init first.");
    process.exitCode = 1;
  } else {
    const errors = validateStaging(readStaging(path));
    if (errors.length) {
      console.error(`Staging configuration is incomplete:\n${errors.map((error) => `- ${error}`).join("\n")}`);
      process.exitCode = 1;
    } else console.log("Local staging configuration passed. Credentials still require live sandbox verification; no provider requests were made.");
  }
}

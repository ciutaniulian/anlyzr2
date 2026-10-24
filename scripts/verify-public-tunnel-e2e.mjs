#!/usr/bin/env node
/**
 * Automated End-to-End Functional Verification Script
 * Validates Spring Boot backend running behind Cloudflare Tunnel.
 * Usage: node scripts/verify-public-tunnel-e2e.mjs <TUNNEL_URL>
 * Example: node scripts/verify-public-tunnel-e2e.mjs https://example-subdomain.trycloudflare.com
 */

import process from "process";

const args = process.argv.slice(2);
const tunnelUrlArg = args[0] || process.env.TUNNEL_URL;

if (!tunnelUrlArg) {
  console.error("❌ Error: Missing tunnel URL argument.");
  console.error("Usage: node scripts/verify-public-tunnel-e2e.mjs https://<subdomain>.trycloudflare.com");
  process.exit(1);
}

const BASE_URL = tunnelUrlArg.replace(/\/+$/, "");
const TS = Date.now();
const TEST_USER = {
  name: "Tunnel E2E Tester",
  email: `tunnel.e2e.${TS}@anlyzr.dev`,
  password: "Password123!Secure",
};
const TEST_IDEA = {
  idea: `AI Autonomous Compliance Inspector ${TS}`,
  targetCustomer: "Enterprise CISOs and DevOps",
  categoryHint: "b2b_saas",
};
const TEST_DOMAIN = `val-${TS}.enterprise-pilot.com`;

let jwtToken = null;
let userId = null;
let projectId = null;
let landingPageSlug = null;
let customDomainId = null;

const colors = {
  green: "\x1b[32m",
  red: "\x1b[31m",
  cyan: "\x1b[36m",
  yellow: "\x1b[33m",
  reset: "\x1b[0m",
  bold: "\x1b[1m",
};

function pass(step, detail) {
  console.log(`${colors.green}✔ PASS${colors.reset} [Step ${step}]: ${detail}`);
}

function fail(step, detail, err) {
  console.error(`${colors.red}✖ FAIL${colors.reset} [Step ${step}]: ${detail}`);
  if (err) console.error(err);
  process.exit(1);
}

async function retryFetch(url, options = {}, retries = 5, backoffMs = 2000) {
  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(url, options);
      if (res.status === 502 || res.status === 503 || res.status === 504) {
        if (i < retries - 1) {
          await new Promise((r) => setTimeout(r, backoffMs));
          continue;
        }
      }
      return res;
    } catch (err) {
      if (i < retries - 1) {
        await new Promise((r) => setTimeout(r, backoffMs));
        continue;
      }
      throw err;
    }
  }
}

async function run() {
  console.log(`${colors.bold}${colors.cyan}=== Cloudflare Tunnel End-to-End Functional Verification ===${colors.reset}`);
  console.log(`Target URL: ${BASE_URL}\n`);

  // -------------------------------------------------------------
  // STEP 1: Actuator Health Check
  // -------------------------------------------------------------
  try {
    const res = await retryFetch(`${BASE_URL}/actuator/health`, { method: "GET" }, 6, 2500);
    if (res.status !== 200) throw new Error(`Expected HTTP 200, got ${res.status}: ${await res.text()}`);
    const data = await res.json();
    if (data.status !== "UP") throw new Error(`Expected status UP, got ${JSON.stringify(data)}`);
    pass(1, `/actuator/health is UP (HTTP 200)`);
  } catch (e) {
    fail(1, "Actuator health check failed", e);
  }

  // -------------------------------------------------------------
  // STEP 2: CORS Preflight Verification (Vercel & Tunnel Origin)
  // -------------------------------------------------------------
  try {
    // 1. Vercel origin preflight
    const vercelRes = await fetch(`${BASE_URL}/api/auth/login`, {
      method: "OPTIONS",
      headers: {
        Origin: "https://greenitbm.vercel.app",
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "authorization,content-type",
      },
    });
    if (vercelRes.status !== 200) throw new Error(`Vercel preflight returned status ${vercelRes.status}`);
    const allowOriginVercel = vercelRes.headers.get("access-control-allow-origin");
    if (!allowOriginVercel || (!allowOriginVercel.includes("greenitbm.vercel.app") && allowOriginVercel !== "*")) {
      throw new Error(`Invalid Access-Control-Allow-Origin: ${allowOriginVercel}`);
    }
    const allowCredsVercel = vercelRes.headers.get("access-control-allow-credentials");
    if (allowCredsVercel !== "true") {
      throw new Error(`Expected Access-Control-Allow-Credentials: true, got ${allowCredsVercel}`);
    }

    // 2. Cross-origin Trycloudflare tunnel origin preflight
    const crossTunnelOrigin = "https://preview-client.trycloudflare.com";
    const crossTunnelRes = await fetch(`${BASE_URL}/api/auth/login`, {
      method: "OPTIONS",
      headers: {
        Origin: crossTunnelOrigin,
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "authorization,content-type",
      },
    });
    if (crossTunnelRes.status !== 200) throw new Error(`Cross tunnel preflight returned status ${crossTunnelRes.status}`);
    const allowOriginCross = crossTunnelRes.headers.get("access-control-allow-origin");
    if (!allowOriginCross || !allowOriginCross.includes("trycloudflare.com")) {
      throw new Error(`Invalid Access-Control-Allow-Origin for trycloudflare: ${allowOriginCross}`);
    }
    const allowCredsCross = crossTunnelRes.headers.get("access-control-allow-credentials");
    if (allowCredsCross !== "true") {
      throw new Error(`Expected Access-Control-Allow-Credentials: true, got ${allowCredsCross}`);
    }

    // 3. Same-origin tunnel preflight
    const sameTunnelRes = await fetch(`${BASE_URL}/api/auth/login`, {
      method: "OPTIONS",
      headers: {
        Origin: BASE_URL,
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "authorization,content-type",
      },
    });
    if (sameTunnelRes.status !== 200) throw new Error(`Same-origin tunnel preflight returned status ${sameTunnelRes.status}`);

    pass(2, `CORS preflight validated for Vercel and Tunnel origins (HTTP 200, credentials: true)`);
  } catch (e) {
    fail(2, "CORS preflight check failed", e);
  }

  // -------------------------------------------------------------
  // STEP 3: User Registration
  // -------------------------------------------------------------
  try {
    const res = await fetch(`${BASE_URL}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(TEST_USER),
    });
    if (res.status !== 201) throw new Error(`Expected HTTP 201, got ${res.status}: ${await res.text()}`);
    const data = await res.json();
    if (!data.token || !data.user?.id) throw new Error("Missing token or user ID in registration response");
    jwtToken = data.token;
    userId = data.user.id;
    pass(3, `User registered successfully (id: ${userId})`);
  } catch (e) {
    fail(3, "User registration failed", e);
  }

  // -------------------------------------------------------------
  // STEP 4: User Login
  // -------------------------------------------------------------
  try {
    const res = await fetch(`${BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: TEST_USER.email, password: TEST_USER.password }),
    });
    if (res.status !== 200) throw new Error(`Expected HTTP 200, got ${res.status}: ${await res.text()}`);
    const data = await res.json();
    if (!data.token) throw new Error("Missing token in login response");
    jwtToken = data.token;
    pass(4, `User login authenticated and JWT token refreshed (HTTP 200)`);
  } catch (e) {
    fail(4, "User login failed", e);
  }

  // -------------------------------------------------------------
  // STEP 5: Project Creation & Initial Hypothesis Instantiation
  // -------------------------------------------------------------
  try {
    const res = await fetch(`${BASE_URL}/api/projects`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${jwtToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(TEST_IDEA),
    });
    if (res.status !== 201) throw new Error(`Expected HTTP 201, got ${res.status}: ${await res.text()}`);
    const data = await res.json();
    if (!data.id) throw new Error("Missing project ID");
    projectId = data.id;
    if (!data.currentHypothesis || data.currentHypothesis.category !== "demand") {
      throw new Error("Default demand hypothesis was not instantiated");
    }
    pass(5, `Project created with default demand hypothesis (id: ${projectId})`);
  } catch (e) {
    fail(5, "Project creation failed", e);
  }

  // -------------------------------------------------------------
  // STEP 6: Explicit Hypothesis Creation
  // -------------------------------------------------------------
  try {
    const res = await fetch(`${BASE_URL}/api/projects/${projectId}/hypotheses`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${jwtToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        category: "pricing",
        statement: "Enterprises will pay $5,000/mo for autonomous compliance scans",
        targetCustomer: "Enterprise CISOs",
        unresolvedQuestion: "Is procurement cycle under 30 days?",
        initialStatus: "untested",
      }),
    });
    if (res.status !== 201) throw new Error(`Expected HTTP 201, got ${res.status}: ${await res.text()}`);
    pass(6, `Secondary pricing hypothesis instantiated (HTTP 201)`);
  } catch (e) {
    fail(6, "Hypothesis creation failed", e);
  }

  // -------------------------------------------------------------
  // STEP 7: Market Research Trigger
  // -------------------------------------------------------------
  try {
    const res = await fetch(`${BASE_URL}/api/projects/${projectId}/research`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${jwtToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        query: "Autonomous SOC2 compliance agent market demand and competitor signals",
        provider: "simulated",
      }),
    });
    if (res.status !== 200) throw new Error(`Expected HTTP 200, got ${res.status}: ${await res.text()}`);
    const data = await res.json();
    if (data.stage !== "research") throw new Error(`Expected stage 'research', got '${data.stage}'`);
    if (!Array.isArray(data.evidence) || data.evidence.length === 0) {
      throw new Error("Expected evidence items to be populated");
    }
    pass(7, `Market research triggered; evidence ledger synthesized (HTTP 200)`);
  } catch (e) {
    fail(7, "Market research trigger failed", e);
  }

  // -------------------------------------------------------------
  // STEP 8: Validation Board Trigger
  // -------------------------------------------------------------
  try {
    const startRes = await fetch(`${BASE_URL}/api/projects/${projectId}/validation-board-runs`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${jwtToken}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `idemp_board_${TS}`,
      },
      body: JSON.stringify({ provider: "local", model: "local" }),
    });
    if (startRes.status !== 202) throw new Error(`Expected HTTP 202, got ${startRes.status}: ${await startRes.text()}`);
    const runData = await startRes.json();
    const runId = runData.id;

    const snapRes = await fetch(`${BASE_URL}/api/projects/${projectId}/validation-board-runs/${runId}`, {
      headers: { Authorization: `Bearer ${jwtToken}` },
    });
    if (snapRes.status !== 200) throw new Error(`Expected HTTP 200 for snapshot, got ${snapRes.status}`);
    pass(8, `Validation board run started and snapshot retrieved (runId: ${runId})`);
  } catch (e) {
    fail(8, "Validation board trigger failed", e);
  }

  // -------------------------------------------------------------
  // STEP 9: Subscription Upgrade (to Builder Tier via Webhook)
  // -------------------------------------------------------------
  try {
    const webhookRes = await fetch(`${BASE_URL}/api/subscription/webhook`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Stripe-Signature": "mock_signature_test",
      },
      body: JSON.stringify({
        id: `evt_e2e_${TS}`,
        type: "checkout.session.completed",
        data: {
          object: {
            client_reference_id: userId,
            metadata: { userId: userId, tier: "builder", interval: "monthly" },
          },
        },
      }),
    });
    if (webhookRes.status !== 200) throw new Error(`Webhook returned status ${webhookRes.status}`);
    pass(9, `Subscription upgraded to Builder tier via webhook (HTTP 200)`);
  } catch (e) {
    fail(9, "Subscription upgrade failed", e);
  }

  // -------------------------------------------------------------
  // STEP 10: Landing Page Creation & Publication
  // -------------------------------------------------------------
  try {
    const pageId = "lp-e2e";
    const updateRes = await fetch(`${BASE_URL}/api/projects/${projectId}/landing-pages/${pageId}`, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${jwtToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        headline: "Automated Compliance & Verification OS",
        subheadline: "Deploy and validate evidence in minutes",
        cta: "Request Founder Access",
        pricingSignal: "$5,000/month",
        hypothesis: "Enterprises will pay $5,000/mo for autonomous compliance scans",
        audience: "Enterprise CISOs and DevOps",
      }),
    });
    if (updateRes.status !== 200) throw new Error(`Landing page create returned ${updateRes.status}: ${await updateRes.text()}`);

    const pubRes = await fetch(`${BASE_URL}/api/projects/${projectId}/landing-pages/${pageId}/publish`, {
      method: "POST",
      headers: { Authorization: `Bearer ${jwtToken}` },
    });
    if (pubRes.status !== 200) throw new Error(`Publish returned ${pubRes.status}: ${await pubRes.text()}`);
    const pubText = await pubRes.text();
    let pubData;
    try {
      pubData = JSON.parse(pubText);
    } catch (parseErr) {
      console.error("Failed to parse pubText. Length:", pubText.length);
      console.error("Around 9613:", pubText.slice(Math.max(0, 9613 - 100), 9613 + 100));
      throw parseErr;
    }
    const publishedPage = pubData.landingPages?.find((p) => p.id === pageId);
    if (!publishedPage || !publishedPage.slug) throw new Error("Published page slug not found");
    landingPageSlug = publishedPage.slug;
    pass(10, `Landing page created & published (slug: ${landingPageSlug})`);
  } catch (e) {
    fail(10, "Landing page publication failed", e);
  }

  // -------------------------------------------------------------
  // STEP 11: Custom Domain Attachment & Simulate-Verify
  // -------------------------------------------------------------
  try {
    const domainRes = await fetch(`${BASE_URL}/api/projects/${projectId}/domains`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${jwtToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ domain: TEST_DOMAIN, landingPageId: "lp-e2e" }),
    });
    if (domainRes.status !== 201) throw new Error(`Domain creation returned ${domainRes.status}: ${await domainRes.text()}`);
    const domainData = await domainRes.json();
    customDomainId = domainData.id;

    const verifyRes = await fetch(`${BASE_URL}/api/projects/${projectId}/domains/${customDomainId}/simulate-verify`, {
      method: "POST",
      headers: { Authorization: `Bearer ${jwtToken}` },
    });
    if (verifyRes.status !== 200) throw new Error(`Verify returned ${verifyRes.status}: ${await verifyRes.text()}`);
    pass(11, `Custom domain attached and simulated-verified (${TEST_DOMAIN})`);
  } catch (e) {
    fail(11, "Custom domain setup failed", e);
  }

  // -------------------------------------------------------------
  // STEP 12: Public Custom Domain Resolution
  // -------------------------------------------------------------
  try {
    const resolveRes = await fetch(`${BASE_URL}/api/public/custom-domain/resolve?domain=${encodeURIComponent(TEST_DOMAIN)}`);
    if (resolveRes.status !== 200) throw new Error(`Resolve returned ${resolveRes.status}: ${await resolveRes.text()}`);
    const pageDto = await resolveRes.json();
    if (!pageDto.page || !pageDto.page.headline) throw new Error("Resolved page content is invalid or missing");
    pass(12, `Public landing page resolved via custom domain (${pageDto.page.headline})`);
  } catch (e) {
    fail(12, "Public landing page resolution failed", e);
  }

  // -------------------------------------------------------------
  // STEP 13: Public CTA Lead Submission
  // -------------------------------------------------------------
  try {
    const leadEmail = `lead.${TS}@enterprise-prospect.com`;
    // Try custom-domain conversion endpoint
    let ctaRes = await fetch(`${BASE_URL}/api/public/custom-domain/conversion`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        domain: TEST_DOMAIN,
        email: leadEmail,
        name: "Enterprise Buyer",
        action: "waitlist",
        notes: "Requesting pilot contract",
      }),
    });

    if (ctaRes.status !== 200) {
      // Fallback check to /api/public/cta if alias was mounted
      ctaRes = await fetch(`${BASE_URL}/api/public/cta`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          domain: TEST_DOMAIN,
          email: leadEmail,
          name: "Enterprise Buyer",
          action: "waitlist",
          notes: "Requesting pilot contract",
        }),
      });
    }

    if (ctaRes.status !== 200) throw new Error(`CTA submission returned ${ctaRes.status}: ${await ctaRes.text()}`);
    const ctaJson = await ctaRes.json();
    if (!ctaJson.success) throw new Error("CTA submission did not return success: true");

    // Also submit via public slug
    const slugCtaRes = await fetch(`${BASE_URL}/api/public/v/${landingPageSlug}/conversion`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: `slug.lead.${TS}@corp.com`,
        name: "Direct Slug Visitor",
        action: "waitlist",
        notes: "Via hosted slug",
      }),
    });
    if (slugCtaRes.status !== 200) throw new Error(`Slug CTA returned ${slugCtaRes.status}`);

    // Verify submission is recorded in project landing page submissions
    const subsRes = await fetch(`${BASE_URL}/api/projects/${projectId}/landing-pages/lp-e2e/submissions`, {
      headers: { Authorization: `Bearer ${jwtToken}` },
    });
    if (subsRes.status !== 200) throw new Error(`Submissions query returned ${subsRes.status}`);
    const subs = await subsRes.json();
    const found = subs.some((s) => s.email === leadEmail);
    if (!found) throw new Error(`Submitted email ${leadEmail} not found in project submissions list`);

    pass(13, `Public CTA lead submitted and verified in project evidence ledger (HTTP 200)`);
  } catch (e) {
    fail(13, "Public CTA lead submission failed", e);
  }

  console.log(`\n${colors.bold}${colors.green}=====================================================${colors.reset}`);
  console.log(`${colors.bold}${colors.green}🎉 ALL 13 END-TO-END VERIFICATION STEPS PASSED CLEANLY!${colors.reset}`);
  console.log(`${colors.bold}${colors.green}Public Ingress & Business Logic Fully Verified.${colors.reset}`);
  console.log(`${colors.bold}${colors.green}=====================================================${colors.reset}\n`);
}

run().catch((e) => {
  console.error("Unhandled error during test run:", e);
  process.exit(1);
});

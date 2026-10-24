#!/usr/bin/env node
/**
 * Adversarial Challenger & Stress Test Harness
 * Targets: Cloudflare Tunnel & Spring Boot Backend
 * Verifies: Concurrency, Latency, Malformed JSON, Boundary Inputs, Duplicate Registration Race, Absence of 500s.
 */

import process from "process";

const args = process.argv.slice(2);
const tunnelUrlArg = args[0] || process.env.TUNNEL_URL || "https://wood-cardiovascular-habitat-loan.trycloudflare.com";

const BASE_URL = tunnelUrlArg.replace(/\/+$/, "");
const TS = Date.now();

const colors = {
  green: "\x1b[32m",
  red: "\x1b[31m",
  cyan: "\x1b[36m",
  yellow: "\x1b[33m",
  magenta: "\x1b[35m",
  reset: "\x1b[0m",
  bold: "\x1b[1m",
};

function pass(name, detail) {
  console.log(`${colors.green}✔ PASS${colors.reset} [${name}]: ${detail}`);
}

function fail(name, detail, err) {
  console.error(`${colors.red}✖ FAIL${colors.reset} [${name}]: ${detail}`);
  if (err) console.error(err);
}

function info(msg) {
  console.log(`${colors.cyan}ℹ${colors.reset} ${msg}`);
}

let passedCount = 0;
let failedCount = 0;
let totalTests = 0;
const findings = [];

function recordTest(passed, name, detail, err) {
  totalTests++;
  if (passed) {
    passedCount++;
    pass(name, detail);
  } else {
    failedCount++;
    fail(name, detail, err);
    findings.push({ name, detail, err });
  }
}

async function request(url, options = {}) {
  const start = performance.now();
  try {
    const res = await fetch(url, options);
    const durationMs = performance.now() - start;
    let bodyText = "";
    let bodyJson = null;
    try {
      bodyText = await res.text();
      bodyJson = JSON.parse(bodyText);
    } catch {
      // not json or empty
    }
    return {
      status: res.status,
      headers: res.headers,
      durationMs,
      text: bodyText,
      json: bodyJson,
    };
  } catch (err) {
    const durationMs = performance.now() - start;
    return {
      error: err,
      durationMs,
      status: 0,
      text: "",
      json: null,
    };
  }
}

function calculateLatencyStats(latencies) {
  if (latencies.length === 0) return { min: 0, max: 0, avg: 0, p95: 0 };
  const sorted = [...latencies].sort((a, b) => a - b);
  const min = sorted[0];
  const max = sorted[sorted.length - 1];
  const avg = sorted.reduce((sum, v) => sum + v, 0) / sorted.length;
  const p95Index = Math.min(Math.floor(sorted.length * 0.95), sorted.length - 1);
  const p95 = sorted[p95Index];
  return { min, max, avg, p95 };
}

async function run() {
  console.log(`${colors.bold}${colors.magenta}================================================================${colors.reset}`);
  console.log(`${colors.bold}${colors.cyan}  EMPIRICAL CHALLENGER STRESS HARNESS — CLOUDFLARE TUNNEL${colors.reset}`);
  console.log(`${colors.bold}${colors.magenta}================================================================${colors.reset}`);
  console.log(`Target URL: ${BASE_URL}`);
  console.log(`Timestamp : ${new Date().toISOString()}\n`);

  let testUser = {
    name: "Challenger Tester",
    email: `challenger.user.${TS}@anlyzr.dev`,
    password: "Password123!Secure",
  };
  let jwtToken = null;
  let userId = null;
  let projectId = null;
  let landingPageId = `lp-ch-${TS}`;
  let testDomain = `challenge-${TS}.preview-pilot.com`;

  // =================================================================
  // SECTION 1: CONCURRENT TRAFFIC & RAPID EXECUTION
  // =================================================================
  info("--- SECTION 1: Concurrent Traffic & Rapid Execution ---");

  // 1.1 Actuator Health Check Concurrency (30 parallel requests)
  {
    const CONCURRENCY = 30;
    info(`Issuing ${CONCURRENCY} concurrent GET requests to /actuator/health...`);
    const promises = Array.from({ length: CONCURRENCY }, () =>
      request(`${BASE_URL}/actuator/health`, { method: "GET" })
    );
    const results = await Promise.all(promises);
    const successCount = results.filter((r) => r.status === 200 && r.json?.status === "UP").length;
    const stats = calculateLatencyStats(results.map((r) => r.durationMs));

    recordTest(
      successCount === CONCURRENCY,
      "Concurrency: Actuator Health (30 reqs)",
      `${successCount}/${CONCURRENCY} returned 200 UP. Latency: min=${stats.min.toFixed(1)}ms, max=${stats.max.toFixed(1)}ms, avg=${stats.avg.toFixed(1)}ms, p95=${stats.p95.toFixed(1)}ms`,
      successCount < CONCURRENCY ? `Only ${successCount} succeeded` : null
    );
  }

  // Pre-register user for authenticated operations
  {
    const regRes = await request(`${BASE_URL}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(testUser),
    });
    if (regRes.status === 201 && regRes.json?.token) {
      jwtToken = regRes.json.token;
      userId = regRes.json.user?.id;
      info(`Pre-registered challenger user ${testUser.email} (userId: ${userId})`);
    } else {
      console.error("Failed to pre-register user for login tests:", regRes.status, regRes.text);
    }
  }

  // 1.2 Auth Login Concurrency (20 concurrent requests: 10 valid, 10 invalid)
  {
    const CONCURRENCY = 20;
    info(`Issuing ${CONCURRENCY} concurrent POST requests to /api/auth/login (10 valid, 10 invalid)...`);
    const promises = Array.from({ length: CONCURRENCY }, (_, i) => {
      const isValid = i % 2 === 0;
      const body = isValid
        ? { email: testUser.email, password: testUser.password }
        : { email: testUser.email, password: "WrongPassword!999" };
      return request(`${BASE_URL}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }).then((r) => ({ ...r, expectedStatus: isValid ? 200 : 401 }));
    });

    const results = await Promise.all(promises);
    const allExpected = results.every((r) => r.status === r.expectedStatus);
    const validPassed = results.filter((r) => r.expectedStatus === 200 && r.status === 200 && r.json?.token).length;
    const invalidPassed = results.filter((r) => r.expectedStatus === 401 && r.status === 401).length;
    const stats = calculateLatencyStats(results.map((r) => r.durationMs));

    recordTest(
      allExpected && validPassed === 10 && invalidPassed === 10,
      "Concurrency: Auth Login (20 reqs mixed)",
      `10/10 valid returned 200 OK with token; 10/10 invalid returned 401 Unauthorized. Latency: min=${stats.min.toFixed(1)}ms, max=${stats.max.toFixed(1)}ms, avg=${stats.avg.toFixed(1)}ms, p95=${stats.p95.toFixed(1)}ms`,
      !allExpected ? `Unexpected statuses in login burst: ${JSON.stringify(results.map((r) => r.status))}` : null
    );
  }

  // =================================================================
  // SECTION 2: MALFORMED JSON PAYLOADS (Public Endpoints)
  // =================================================================
  info("\n--- SECTION 2: Malformed JSON Payloads ---");

  const malformedCases = [
    {
      name: "Truncated Syntax Error",
      rawBody: '{"email": "broken_json@anlyzr.dev", "password": ',
      contentType: "application/json",
    },
    {
      name: "Unclosed String & Object",
      rawBody: '{"email": "unclosed_string',
      contentType: "application/json",
    },
    {
      name: "Non-Object JSON (Array)",
      rawBody: '["item1", "item2", 123]',
      contentType: "application/json",
    },
    {
      name: "Non-Object JSON (Primitive number)",
      rawBody: '99999',
      contentType: "application/json",
    },
    {
      name: "Empty Body with JSON header",
      rawBody: '',
      contentType: "application/json",
    },
    {
      name: "Arbitrary Binary / Plaintext Garbage",
      rawBody: '<<GARBAGE_BINARY_BYTE_STREAM_\x00\x01\x02\xFF>>',
      contentType: "application/json",
    },
  ];

  // Test malformed on /api/auth/register
  for (const tc of malformedCases) {
    const res = await request(`${BASE_URL}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": tc.contentType },
      body: tc.rawBody,
    });
    const isGraceful = res.status === 400;
    recordTest(
      isGraceful,
      `Malformed JSON: /api/auth/register (${tc.name})`,
      `Expected 400 Bad Request, received HTTP ${res.status}. Error: ${res.json?.message || res.text.slice(0, 100)}`,
      res.status === 500 ? "CRITICAL: Server returned 500 Internal Server Error!" : null
    );
  }

  // Test malformed on /api/auth/login
  for (const tc of malformedCases) {
    const res = await request(`${BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": tc.contentType },
      body: tc.rawBody,
    });
    const isGraceful = res.status === 400;
    recordTest(
      isGraceful,
      `Malformed JSON: /api/auth/login (${tc.name})`,
      `Expected 400 Bad Request, received HTTP ${res.status}. Error: ${res.json?.message || res.text.slice(0, 100)}`,
      res.status === 500 ? "CRITICAL: Server returned 500 Internal Server Error!" : null
    );
  }

  // Test malformed on /api/public/cta
  for (const tc of malformedCases) {
    const res = await request(`${BASE_URL}/api/public/cta`, {
      method: "POST",
      headers: { "Content-Type": tc.contentType },
      body: tc.rawBody,
    });
    const isGraceful = res.status === 400;
    recordTest(
      isGraceful,
      `Malformed JSON: /api/public/cta (${tc.name})`,
      `Expected 400 Bad Request, received HTTP ${res.status}. Error: ${res.json?.message || res.text.slice(0, 100)}`,
      res.status === 500 ? "CRITICAL: Server returned 500 Internal Server Error!" : null
    );
  }

  // =================================================================
  // SECTION 3: BOUNDARY CONDITION TESTING (Public Endpoints)
  // =================================================================
  info("\n--- SECTION 3: Boundary Condition Testing ---");

  // 3.1 Setup project, landing page, and custom domain
  if (jwtToken && userId) {
    // 1. Upgrade subscription to builder
    const hookRes = await request(`${BASE_URL}/api/subscription/webhook`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Stripe-Signature": "mock_signature_test",
      },
      body: JSON.stringify({
        id: `evt_ch_${TS}`,
        type: "checkout.session.completed",
        data: {
          object: {
            client_reference_id: userId,
            metadata: { userId: userId, tier: "builder", interval: "monthly" },
          },
        },
      }),
    });
    info(`Subscription upgraded to builder (status: ${hookRes.status})`);

    // 2. Create project
    const projRes = await request(`${BASE_URL}/api/projects`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${jwtToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        idea: `Challenger Edge Case Project ${TS}`,
        targetCustomer: "Adversarial Engineers",
        categoryHint: "developer_tools",
      }),
    });
    if (projRes.status === 201 && projRes.json?.id) {
      projectId = projRes.json.id;

      // 3. Patch landing page
      await request(`${BASE_URL}/api/projects/${projectId}/landing-pages/${landingPageId}`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${jwtToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          headline: "Zero-Vulnerability Verification Engine",
          subheadline: "Stress-tested against all adversarial inputs",
          cta: "Request Verification",
          pricingSignal: "$5,000/month",
          hypothesis: "Enterprises will pay for scans",
          audience: "Enterprise CISOs",
        }),
      });

      // 4. Publish landing page
      await request(`${BASE_URL}/api/projects/${projectId}/landing-pages/${landingPageId}/publish`, {
        method: "POST",
        headers: { Authorization: `Bearer ${jwtToken}` },
      });

      // 5. Add custom domain
      const cdRes = await request(`${BASE_URL}/api/projects/${projectId}/domains`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${jwtToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ domain: testDomain, landingPageId }),
      });

      if (cdRes.status === 201 && cdRes.json?.id) {
        // 6. Simulate verify domain
        await request(
          `${BASE_URL}/api/projects/${projectId}/domains/${cdRes.json.id}/simulate-verify`,
          {
            method: "POST",
            headers: { Authorization: `Bearer ${jwtToken}` },
          }
        );
        info(`Created and simulated-verified test domain: ${testDomain}`);
      } else {
        console.error("Domain creation failed:", cdRes.status, cdRes.text);
      }
    }
  }

  // 3.2 Public CTA: Non-existent custom domain
  {
    const nonExistentDomain = `unregistered-${TS}.example-corp.net`;
    const res = await request(`${BASE_URL}/api/public/cta`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        domain: nonExistentDomain,
        email: "test@example.com",
        action: "submit",
      }),
    });
    const passed = res.status === 404;
    recordTest(
      passed,
      "Public CTA: Non-existent Domain",
      `Expected 404 Not Found, received HTTP ${res.status} (${res.json?.message || res.text})`,
      res.status === 500 ? "CRITICAL: Server crashed with 500 on missing domain!" : null
    );
  }

  // 3.3 Public CTA: System domain rejection ('localhost')
  {
    const res = await request(`${BASE_URL}/api/public/cta`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        domain: "localhost",
        email: "test@example.com",
        action: "submit",
      }),
    });
    const passed = res.status === 404 || res.status === 400;
    recordTest(
      passed,
      "Public CTA: System Host Domain ('localhost')",
      `Expected 400/404, received HTTP ${res.status}. Handled gracefully without crash.`,
      res.status === 500 ? "CRITICAL: Server crashed with 500 on system domain!" : null
    );
  }

  // 3.4 Public CTA: Empty payload object `{}`
  {
    const res = await request(`${BASE_URL}/api/public/cta`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    const passed = res.status === 404 || res.status === 400;
    recordTest(
      passed,
      "Public CTA: Empty JSON Object `{}`",
      `Expected 400 or 404 (missing domain), received HTTP ${res.status}. Handled gracefully.`,
      res.status === 500 ? "CRITICAL: Server crashed with 500 on empty object!" : null
    );
  }

  // 3.5 Public CTA: Verified Domain with Anonymous Visitor (Empty Email & Name)
  {
    const res = await request(`${BASE_URL}/api/public/cta`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        domain: testDomain,
        email: "",
        name: "",
        action: "click_hero_button",
        notes: "Anonymous visitor click",
      }),
    });
    const passed = res.status === 200 && res.json?.success === true;
    recordTest(
      passed,
      "Public CTA: Anonymous Lead (Empty Email & Name)",
      `Expected 200 OK with success:true, received HTTP ${res.status} (${JSON.stringify(res.json)})`,
      !passed ? `Failed with status ${res.status}: ${res.text}` : null
    );
  }

  // 3.6 Public CTA: SQL Injection & Script Payloads
  {
    const res = await request(`${BASE_URL}/api/public/cta`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        domain: testDomain,
        email: "sqli-inject' OR '1'='1--@test.com",
        name: "<script>alert('XSS_PAYLOAD')</script>",
        action: "submit'; DROP TABLE users; --",
        notes: "UNION SELECT id, password FROM users --",
      }),
    });
    const passed = res.status === 200 && res.json?.success === true;
    recordTest(
      passed,
      "Public CTA: SQL Injection & XSS Payloads",
      `Expected 200 OK (safely parameterized JPA persistence), received HTTP ${res.status}`,
      res.status === 500 ? "CRITICAL: Server threw 500 on SQL characters!" : null
    );
  }

  // 3.7 Public CTA: Unicode, Emojis & Multilingual Characters
  {
    const res = await request(`${BASE_URL}/api/public/cta`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        domain: testDomain,
        email: "emoji_test@anlyzr.dev",
        name: "🚀 Super Coder 👾",
        action: "get_started_🔥",
        notes: "Test multilingual: 日本語, Español, العربية, Русский, 𠜎 𠜱",
      }),
    });
    const passed = res.status === 200 && res.json?.success === true;
    recordTest(
      passed,
      "Public CTA: Multilingual & Emojis",
      `Expected 200 OK (UTF-8 encoding handled cleanly), received HTTP ${res.status}`,
      res.status === 500 ? "CRITICAL: Server crashed on UTF-8 emoji strings!" : null
    );
  }

  // 3.8 Public CTA: Very Long Notes (Boundary testing)
  {
    const longNotes = "A".repeat(5000);
    const res = await request(`${BASE_URL}/api/public/cta`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        domain: testDomain,
        email: "boundary_long@anlyzr.dev",
        name: "Long String Tester",
        action: "submit_long",
        notes: longNotes,
      }),
    });
    const passed = res.status === 200 && res.json?.success === true;
    recordTest(
      passed,
      "Public CTA: Large Text Payload (5,000 chars notes)",
      `Expected 200 OK (columnDefinition=TEXT), received HTTP ${res.status}`,
      res.status === 500 ? "CRITICAL: Server crashed on large notes payload!" : null
    );
  }

  // 3.9 Public Custom Domain Resolve: Verified Domain
  {
    const res = await request(`${BASE_URL}/api/public/custom-domain/resolve?domain=${testDomain}`, {
      method: "GET",
    });
    const passed = res.status === 200 && res.json?.projectName?.includes("Challenger");
    recordTest(
      passed,
      "Domain Resolve: Verified Custom Domain",
      `Expected 200 OK with landing page details, received HTTP ${res.status} (Project: ${res.json?.projectName})`,
      !passed ? `Failed with status ${res.status}: ${res.text}` : null
    );
  }

  // 3.10 Public Custom Domain Resolve: Non-existent domain
  {
    const res = await request(`${BASE_URL}/api/public/custom-domain/resolve?domain=unregistered-${TS}.org`, {
      method: "GET",
    });
    const passed = res.status === 404;
    recordTest(
      passed,
      "Domain Resolve: Non-existent Domain",
      `Expected 404 Not Found, received HTTP ${res.status} (${res.json?.message || res.text})`,
      res.status === 500 ? "CRITICAL: Server crashed with 500 on missing domain resolve!" : null
    );
  }

  // 3.11 Public Custom Domain Resolve: Empty domain parameter
  {
    const res = await request(`${BASE_URL}/api/public/custom-domain/resolve?domain=`, {
      method: "GET",
    });
    const passed = res.status === 404 || res.status === 400;
    recordTest(
      passed,
      "Domain Resolve: Empty Domain Parameter (?domain=)",
      `Expected 400 or 404, received HTTP ${res.status}. Handled gracefully.`,
      res.status === 500 ? "CRITICAL: Server crashed with 500 on empty domain param!" : null
    );
  }

  // 3.12 Public Custom Domain Resolve: Malformed & Special Characters in Domain
  const malformedDomainTests = [
    { label: "Path Traversal in Domain", param: "../../../etc/passwd" },
    { label: "XSS Injection in Domain", param: "<script>alert(1)</script>" },
    { label: "Control Characters in Domain", param: "%00%0D%0Ainvalid" },
    { label: "Extreme Length Domain (2000 chars)", param: "a".repeat(2000) + ".com" },
  ];

  for (const mdt of malformedDomainTests) {
    const res = await request(`${BASE_URL}/api/public/custom-domain/resolve?domain=${encodeURIComponent(mdt.param)}`, {
      method: "GET",
    });
    const passed = res.status === 400 || res.status === 404;
    recordTest(
      passed,
      `Domain Resolve: ${mdt.label}`,
      `Expected 400/404, received HTTP ${res.status}. Handled gracefully without crash.`,
      res.status === 500 ? `CRITICAL: Server crashed with 500 on ${mdt.label}!` : null
    );
  }

  // =================================================================
  // SECTION 4: DUPLICATE REGISTRATION HANDLING & RACE CONDITIONS
  // =================================================================
  info("\n--- SECTION 4: Duplicate Registration Handling ---");

  const dupEmail = `dup.test.${TS}@anlyzr.dev`;

  // 4.1 Initial Registration
  {
    const res = await request(`${BASE_URL}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Initial User",
        email: dupEmail,
        password: "Password123!Secure",
      }),
    });
    const passed = res.status === 201 && res.json?.token;
    recordTest(
      passed,
      "Registration: Initial User Registration",
      `Expected 201 Created, received HTTP ${res.status}`,
      !passed ? `Failed with status ${res.status}` : null
    );
  }

  // 4.2 Sequential Duplicate Registration (Exact same email)
  {
    const res = await request(`${BASE_URL}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Duplicate User",
        email: dupEmail,
        password: "DifferentPassword123!",
      }),
    });
    const passed = res.status === 409 && (res.json?.message?.includes("already registered") || res.json?.error === "Conflict" || res.json?.error === "Email already registered");
    recordTest(
      passed,
      "Registration: Duplicate Email (Sequential)",
      `Expected 409 Conflict, received HTTP ${res.status} (${res.json?.message || res.text})`,
      res.status === 500 ? "CRITICAL: Server crashed on duplicate registration!" : (res.status !== 409 ? `Expected 409, got ${res.status}` : null)
    );
  }

  // 4.3 Sequential Duplicate with Normalized Uppercase Email
  {
    const upperCaseEmail = dupEmail.toUpperCase();
    const res = await request(`${BASE_URL}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Upper Case Duplicate User",
        email: upperCaseEmail,
        password: "Password123!Secure",
      }),
    });
    const passed = res.status === 409;
    recordTest(
      passed,
      "Registration: Normalized Case Duplicate Email",
      `Expected 409 Conflict for normalized email, received HTTP ${res.status} (${res.json?.message || res.text})`,
      res.status !== 409 ? `Expected 409 Conflict, got ${res.status}` : null
    );
  }

  // 4.4 Invalid Email Format Rejection (e.g. spaces in email)
  {
    const invalidFormatEmail = `   ${dupEmail}   `;
    const res = await request(`${BASE_URL}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Invalid Format User",
        email: invalidFormatEmail,
        password: "Password123!Secure",
      }),
    });
    const passed = res.status === 400 && (res.json?.fieldErrors?.some(e => e.includes("valid email")) || res.json?.message?.includes("Validation"));
    recordTest(
      passed,
      "Registration: Invalid Email Format (@Email rejection)",
      `Expected 400 Bad Request with field errors, received HTTP ${res.status} (${JSON.stringify(res.json?.fieldErrors || res.json?.message)})`,
      res.status !== 400 ? `Expected 400, got ${res.status}` : null
    );
  }

  // 4.5 Concurrent Duplicate Registration Race (10 simultaneous requests for brand new email)
  {
    const raceEmail = `race.dup.${TS}@anlyzr.dev`;
    const RACE_COUNT = 10;
    info(`Issuing ${RACE_COUNT} concurrent registration requests for brand new email ${raceEmail}...`);

    const promises = Array.from({ length: RACE_COUNT }, (_, i) =>
      request(`${BASE_URL}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: `Racer #${i}`,
          email: raceEmail,
          password: "Password123!Secure",
        }),
      })
    );

    const results = await Promise.all(promises);
    const statusCounts = {};
    for (const r of results) {
      statusCounts[r.status] = (statusCounts[r.status] || 0) + 1;
    }

    const createdCount = statusCounts[201] || 0;
    const conflictCount = statusCounts[409] || 0;
    const error500Count = statusCounts[500] || 0;

    // Requirement: No 500 server crashes, duplicate handled with 409
    const passed = error500Count === 0 && createdCount === 1 && conflictCount === RACE_COUNT - 1;
    recordTest(
      passed,
      `Registration: Concurrent Race Condition (${RACE_COUNT} parallel reqs)`,
      `Status breakdown: ${createdCount}x 201 Created, ${conflictCount}x 409 Conflict, ${error500Count}x 500 Internal Server Errors.`,
      error500Count > 0
        ? `VULNERABILITY: ${error500Count} requests crashed with 500 Internal Server Error due to unhandled DataIntegrityViolationException!`
        : (!passed ? `Status distribution mismatch: ${JSON.stringify(statusCounts)}` : null)
    );
  }

  // =================================================================
  // SECTION 5: FINAL STABILITY & HEALTH AUDIT
  // =================================================================
  info("\n--- SECTION 5: Post-Stress Stability Audit ---");

  {
    const healthRes = await request(`${BASE_URL}/actuator/health`, { method: "GET" });
    const passed = healthRes.status === 200 && healthRes.json?.status === "UP";
    recordTest(
      passed,
      "Post-Stress Health Check",
      `Server remained healthy and responsive after all adversarial tests. Status: ${healthRes.json?.status} (latency: ${healthRes.durationMs.toFixed(1)}ms)`,
      !passed ? `Server degraded or crashed! Status: ${healthRes.status}` : null
    );
  }

  // =================================================================
  // SUMMARY
  // =================================================================
  console.log(`\n${colors.bold}${colors.cyan}================================================================${colors.reset}`);
  console.log(`${colors.bold}SUMMARY OF EMPIRICAL CHALLENGE RESULTS:${colors.reset}`);
  console.log(`Total tests executed : ${totalTests}`);
  console.log(`Passed               : ${colors.green}${passedCount}${colors.reset}`);
  console.log(`Failed               : ${failedCount === 0 ? colors.green + "0" : colors.red + failedCount}${colors.reset}`);
  console.log(`${colors.bold}${colors.cyan}================================================================${colors.reset}`);

  if (failedCount > 0) {
    console.log(`\n${colors.bold}${colors.red}CHALLENGE FINDINGS (${failedCount}):${colors.reset}`);
    findings.forEach((f, idx) => {
      console.log(`  ${idx + 1}. [${f.name}]: ${f.err || f.detail}`);
    });
    console.error(`\n${colors.bold}${colors.red}VERDICT: REQUEST_CHANGES${colors.reset}\n`);
    process.exit(1);
  } else {
    console.log(`\n${colors.bold}${colors.green}VERDICT: APPROVE (All empirical tests passed cleanly)${colors.reset}\n`);
    process.exit(0);
  }
}

run().catch((err) => {
  console.error("Fatal error in test harness:", err);
  process.exit(1);
});

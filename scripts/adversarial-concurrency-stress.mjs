#!/usr/bin/env node
/**
 * Adversarial Concurrency Stress Test Suite
 * Evaluates live Cloudflare tunnel and Spring Boot backend under high concurrency bursts:
 * 1. 25 parallel registration requests with identical email (atomic uniqueness & 409 conflict handling)
 * 2. Concurrent project creation & hypothesis generation (unique IDs & 0 locks/deadlocks)
 * 3. Concurrent rapid CTA lead submissions to /api/public/cta & ledger persistence verification
 */

import process from "process";

const args = process.argv.slice(2);
const TARGET_URL = (args[0] || process.env.TUNNEL_URL || "https://wood-cardiovascular-habitat-loan.trycloudflare.com").replace(/\/+$/, "");
const TS = Date.now();

const colors = {
  green: "\x1b[32m",
  red: "\x1b[31m",
  cyan: "\x1b[36m",
  yellow: "\x1b[33m",
  magenta: "\x1b[35m",
  bold: "\x1b[1m",
  reset: "\x1b[0m",
};

function pass(title, details) {
  console.log(`${colors.green}✔ PASS${colors.reset} [${title}]: ${details}`);
}

function fail(title, details, err) {
  console.error(`${colors.red}✖ FAIL${colors.reset} [${title}]: ${details}`);
  if (err) console.error(err);
}

function info(msg) {
  console.log(`${colors.cyan}ℹ${colors.reset} ${msg}`);
}

let totalTests = 0;
let passedCount = 0;
let failedCount = 0;
const testRecords = [];

function record(ok, title, details, err) {
  totalTests++;
  if (ok) {
    passedCount++;
    pass(title, details);
  } else {
    failedCount++;
    fail(title, details, err);
    testRecords.push({ ok: false, title, details, err });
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
      // not JSON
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
      status: 0,
      durationMs,
      text: "",
      json: null,
    };
  }
}

function getStats(latencies) {
  if (latencies.length === 0) return { min: 0, max: 0, avg: 0, p95: 0 };
  const sorted = [...latencies].sort((a, b) => a - b);
  const min = sorted[0];
  const max = sorted[sorted.length - 1];
  const avg = sorted.reduce((sum, v) => sum + v, 0) / sorted.length;
  const p95Idx = Math.min(Math.floor(sorted.length * 0.95), sorted.length - 1);
  const p95 = sorted[p95Idx];
  return { min, max, avg, p95 };
}

async function main() {
  console.log(`${colors.bold}${colors.magenta}================================================================${colors.reset}`);
  console.log(`${colors.bold}${colors.cyan}  ADVERSARIAL CONCURRENCY STRESS HARNESS — PREVIEW CHALLENGER${colors.reset}`);
  console.log(`${colors.bold}${colors.magenta}================================================================${colors.reset}`);
  console.log(`Target URL: ${TARGET_URL}`);
  console.log(`Timestamp : ${new Date().toISOString()}`);
  console.log(`Run ID    : burst_${TS}\n`);

  // Step 0: Actuator Health Check
  info("Checking baseline Actuator Health on target...");
  const initialHealth = await request(`${TARGET_URL}/actuator/health`);
  record(
    initialHealth.status === 200 && initialHealth.json?.status === "UP",
    "Baseline Health: /actuator/health",
    `HTTP ${initialHealth.status}, body: ${JSON.stringify(initialHealth.json)}`
  );

  // ===================================================================
  // 1. REGISTRATION BURST TEST (25 Parallel Requests with Identical Email)
  // ===================================================================
  info("\n--- TEST 1: Large Concurrent Burst to /api/auth/register (25 parallel requests, identical email) ---");
  const burstEmail = `burst.challenger.${TS}@anlyzr.dev`;
  const BURST_SIZE = 25;
  info(`Spawning ${BURST_SIZE} concurrent POST requests with email: ${burstEmail}`);

  const burstReqs = Array.from({ length: BURST_SIZE }, (_, i) =>
    request(`${TARGET_URL}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: `Racer #${i}`,
        email: burstEmail,
        password: "Password123!SecureBurst",
      }),
    })
  );

  const burstResults = await Promise.all(burstReqs);
  const counts = {};
  const latencies = burstResults.map((r) => r.durationMs);
  for (const r of burstResults) {
    counts[r.status] = (counts[r.status] || 0) + 1;
  }
  const stats1 = getStats(latencies);

  info(`Burst Status Distribution: ${JSON.stringify(counts)}`);
  info(`Latency Stats: min=${stats1.min.toFixed(1)}ms, max=${stats1.max.toFixed(1)}ms, avg=${stats1.avg.toFixed(1)}ms, p95=${stats1.p95.toFixed(1)}ms`);

  const createdCount = counts[201] || 0;
  const conflictCount = counts[409] || 0;
  const error500Count = counts[500] || 0;
  const otherCount = BURST_SIZE - (createdCount + conflictCount + error500Count);

  record(
    createdCount === 1,
    "Registration Burst: Exactly 1x 201 Created",
    `Observed ${createdCount}x 201 Created (Expected: 1).`,
    createdCount !== 1 ? `Unexpected 201 count: ${createdCount}` : null
  );

  record(
    conflictCount === BURST_SIZE - 1,
    `Registration Burst: Exactly ${BURST_SIZE - 1}x 409 Conflict`,
    `Observed ${conflictCount}x 409 Conflict (Expected: ${BURST_SIZE - 1}).`,
    conflictCount !== BURST_SIZE - 1 ? `Unexpected 409 count: ${conflictCount}` : null
  );

  record(
    error500Count === 0,
    "Registration Burst: Zero 500 Internal Server Errors",
    `Observed ${error500Count}x 500 Internal Server Errors (Expected: 0).`,
    error500Count > 0 ? `CRITICAL VULNERABILITY: ${error500Count} unhandled 500 exceptions!` : null
  );

  record(
    otherCount === 0,
    "Registration Burst: No unexpected HTTP status codes",
    `All ${BURST_SIZE} requests resolved cleanly to either 201 or 409.`,
    otherCount > 0 ? `Unexpected status codes found: ${JSON.stringify(counts)}` : null
  );

  // ===================================================================
  // 2. CONCURRENT PROJECT CREATION & HYPOTHESIS GENERATION
  // ===================================================================
  info("\n--- TEST 2: Concurrent Project Creation & Hypothesis Generation ---");
  
  // Register an authenticated user for project testing
  const authUser = {
    name: "Project Tester",
    email: `project.tester.${TS}@anlyzr.dev`,
    password: "Password123!Secure",
  };
  const authRegRes = await request(`${TARGET_URL}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(authUser),
  });

  const jwtToken = authRegRes.json?.token;
  const userId = authRegRes.json?.user?.id;
  record(
    authRegRes.status === 201 && !!jwtToken,
    "Auth Setup: Registered test user",
    `User ID: ${userId}, token acquired: ${jwtToken ? "YES" : "NO"}`
  );

  // Upgrade subscription tier to builder to provide ample credits (100 credits)
  const upgradeRes = await request(`${TARGET_URL}/api/subscription/webhook`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Stripe-Signature": "mock_signature_test",
    },
    body: JSON.stringify({
      id: `evt_burst_${TS}`,
      type: "checkout.session.completed",
      data: {
        object: {
          client_reference_id: userId,
          metadata: { userId: userId, tier: "builder", interval: "monthly" },
        },
      },
    }),
  });
  info(`Subscription tier upgraded to builder: HTTP ${upgradeRes.status}`);

  // Issue 10 concurrent project creation requests
  const PROJ_CONCURRENCY = 10;
  info(`Issuing ${PROJ_CONCURRENCY} concurrent project creation requests...`);
  const projectCreationReqs = Array.from({ length: PROJ_CONCURRENCY }, (_, i) =>
    request(`${TARGET_URL}/api/projects`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${jwtToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        idea: `Concurrent AI Project #${i} - ${TS}`,
        targetCustomer: `Enterprise B2B Sector #${i}`,
        categoryHint: "b2b_saas",
      }),
    })
  );

  const projectResults = await Promise.all(projectCreationReqs);
  const createdProjects = projectResults.filter((r) => r.status === 201 && r.json?.id).map((r) => r.json);
  const projectIds = new Set(createdProjects.map((p) => p.id));
  const proj500s = projectResults.filter((r) => r.status === 500).length;

  record(
    createdProjects.length === PROJ_CONCURRENCY,
    `Project Creation: All ${PROJ_CONCURRENCY} concurrent requests succeeded with 201 Created`,
    `Successfully created ${createdProjects.length}/${PROJ_CONCURRENCY} projects.`,
    createdProjects.length !== PROJ_CONCURRENCY ? `Only ${createdProjects.length} succeeded` : null
  );

  record(
    projectIds.size === PROJ_CONCURRENCY,
    `Project Creation: All ${PROJ_CONCURRENCY} projects have unique IDs (no ID collisions)`,
    `Unique IDs count: ${projectIds.size}/${PROJ_CONCURRENCY}. IDs: ${Array.from(projectIds).slice(0, 3).join(", ")}...`,
    projectIds.size !== PROJ_CONCURRENCY ? `Collision detected: ${projectIds.size} unique out of ${PROJ_CONCURRENCY}` : null
  );

  record(
    proj500s === 0,
    "Project Creation: Zero 500 errors and 0 concurrency locks/deadlocks",
    `Observed ${proj500s} errors. Latency stats: min=${getStats(projectResults.map(r=>r.durationMs)).min.toFixed(1)}ms, max=${getStats(projectResults.map(r=>r.durationMs)).max.toFixed(1)}ms`,
    proj500s > 0 ? `Encountered ${proj500s} 500 errors!` : null
  );

  // Concurrent Hypothesis Generation across created projects
  const HYP_CONCURRENCY = 20;
  info(`Issuing ${HYP_CONCURRENCY} concurrent hypothesis creation requests across created projects...`);
  const hypReqs = Array.from({ length: HYP_CONCURRENCY }, (_, i) => {
    const targetProject = createdProjects[i % createdProjects.length];
    return request(`${TARGET_URL}/api/projects/${targetProject.id}/hypotheses`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${jwtToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        category: "feasibility",
        statement: `Concurrent Hypothesis #${i}: Autonomous engine achieves >99.9% uptime for ${targetProject.name}`,
        targetCustomer: "Cloud Engineers",
        unresolvedQuestion: "Will integration overhead exceed 50ms?",
        initialStatus: "untested",
      }),
    });
  });

  const hypResults = await Promise.all(hypReqs);
  const createdHypotheses = hypResults.filter((r) => r.status === 201).map((r) => r.json);
  const hyp500s = hypResults.filter((r) => r.status === 500).length;

  record(
    createdHypotheses.length === HYP_CONCURRENCY,
    `Hypothesis Generation: All ${HYP_CONCURRENCY} concurrent requests succeeded with 201 Created`,
    `Successfully created ${createdHypotheses.length}/${HYP_CONCURRENCY} hypotheses.`,
    createdHypotheses.length !== HYP_CONCURRENCY ? `Only ${createdHypotheses.length} succeeded` : null
  );

  record(
    hyp500s === 0,
    "Hypothesis Generation: Zero 500 errors and 0 concurrency locks/deadlocks",
    `Observed ${hyp500s} errors during concurrent hypothesis creation.`,
    hyp500s > 0 ? `Encountered ${hyp500s} 500 errors!` : null
  );

  // ===================================================================
  // 3. CONCURRENT RAPID LEAD SUBMISSIONS TO /api/public/cta & LEDGER PERSISTENCE
  // ===================================================================
  info("\n--- TEST 3: Concurrent Rapid Lead Submissions to /api/public/cta & Ledger Verification ---");
  
  const leadProject = createdProjects[0];
  const landingPageId = `lp-burst-${TS}`;
  const customDomain = `cta-burst-${TS}.validation-live.net`;

  // 1. Configure and publish landing page
  await request(`${TARGET_URL}/api/projects/${leadProject.id}/landing-pages/${landingPageId}`, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${jwtToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      headline: "High-Throughput Concurrency Pilot",
      subheadline: "Tested under 25+ simultaneous requests",
      cta: "Join Private Pilot",
      pricingSignal: "$299/seat/mo",
      hypothesis: "Enterprises will convert on rapid validation",
      audience: "DevOps & SRE Leads",
    }),
  });

  const pubRes = await request(`${TARGET_URL}/api/projects/${leadProject.id}/landing-pages/${landingPageId}/publish`, {
    method: "POST",
    headers: { Authorization: `Bearer ${jwtToken}` },
  });
  info(`Landing page published: HTTP ${pubRes.status}`);

  // 2. Attach and simulate-verify custom domain
  const domainRes = await request(`${TARGET_URL}/api/projects/${leadProject.id}/domains`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${jwtToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ domain: customDomain, landingPageId }),
  });

  if (domainRes.status === 201 && domainRes.json?.id) {
    const domainId = domainRes.json.id;
    const simRes = await request(`${TARGET_URL}/api/projects/${leadProject.id}/domains/${domainId}/simulate-verify`, {
      method: "POST",
      headers: { Authorization: `Bearer ${jwtToken}` },
    });
    info(`Custom domain '${customDomain}' verified: HTTP ${simRes.status} (${simRes.json?.verificationStatus})`);
  } else {
    fail("Domain Setup", `Failed to add domain: HTTP ${domainRes.status} ${domainRes.text}`);
  }

  // 3. Fire concurrent rapid lead submissions
  const CTA_BURST_SIZE = 20;
  info(`Firing ${CTA_BURST_SIZE} concurrent rapid CTA lead submissions to /api/public/cta for domain '${customDomain}'...`);

  const expectedLeads = [];
  const ctaReqs = Array.from({ length: CTA_BURST_SIZE }, (_, i) => {
    const leadEmail = `burst.lead.${i}.${TS}@enterprise-pilot.com`;
    const leadName = `Pilot Prospect #${i}`;
    const leadAction = "join_private_beta";
    const leadNotes = `High-value enterprise lead from concurrent burst #${i}`;
    expectedLeads.push({ email: leadEmail, name: leadName });

    return request(`${TARGET_URL}/api/public/cta`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        domain: customDomain,
        email: leadEmail,
        name: leadName,
        action: leadAction,
        notes: leadNotes,
      }),
    });
  });

  const ctaResults = await Promise.all(ctaReqs);
  const ctaSuccessCount = ctaResults.filter((r) => r.status === 200 && r.json?.success === true).length;
  const cta500Count = ctaResults.filter((r) => r.status === 500).length;
  const ctaStats = getStats(ctaResults.map((r) => r.durationMs));

  info(`CTA Burst Statuses: ${ctaSuccessCount}/${CTA_BURST_SIZE} succeeded. Latency: min=${ctaStats.min.toFixed(1)}ms, max=${ctaStats.max.toFixed(1)}ms, avg=${ctaStats.avg.toFixed(1)}ms, p95=${ctaStats.p95.toFixed(1)}ms`);

  record(
    ctaSuccessCount === CTA_BURST_SIZE,
    `Public CTA: All ${CTA_BURST_SIZE} concurrent submissions returned HTTP 200 OK`,
    `${ctaSuccessCount}/${CTA_BURST_SIZE} returned 200 with {success: true}.`,
    ctaSuccessCount !== CTA_BURST_SIZE ? `Only ${ctaSuccessCount} succeeded` : null
  );

  record(
    cta500Count === 0,
    "Public CTA: Zero 500 errors during rapid concurrent lead ingestion",
    `Observed ${cta500Count}x 500 errors.`,
    cta500Count > 0 ? `CRITICAL: ${cta500Count} requests failed with 500!` : null
  );

  // 4. Verify Persistence in Submissions Ledger
  info("Querying landing page submissions ledger to verify full persistence...");
  const ledgerRes = await request(`${TARGET_URL}/api/projects/${leadProject.id}/landing-pages/${landingPageId}/submissions`, {
    method: "GET",
    headers: { Authorization: `Bearer ${jwtToken}` },
  });

  const submissions = Array.isArray(ledgerRes.json) ? ledgerRes.json : [];
  info(`Retrieved ${submissions.length} submissions from ledger.`);

  const persistedEmails = new Set(submissions.map((s) => s.email?.toLowerCase()));
  const allExpectedPersisted = expectedLeads.every((lead) => persistedEmails.has(lead.email.toLowerCase()));
  const missingCount = expectedLeads.filter((l) => !persistedEmails.has(l.email.toLowerCase())).length;

  record(
    ledgerRes.status === 200 && submissions.length >= CTA_BURST_SIZE,
    `Submissions Ledger: Contains all ${CTA_BURST_SIZE} burst submissions`,
    `Ledger count: ${submissions.length} (Expected >= ${CTA_BURST_SIZE})`,
    submissions.length < CTA_BURST_SIZE ? `Missing submissions in ledger! Count: ${submissions.length}` : null
  );

  record(
    allExpectedPersisted,
    "Submissions Ledger: Exact email integrity confirmed for all concurrent leads",
    `All ${expectedLeads.length} unique lead emails are atomically persisted and present in ledger.`,
    !allExpectedPersisted ? `${missingCount} leads missing from persistence ledger!` : null
  );

  // ===================================================================
  // 4. SECOND ADVERSARIAL REGISTRATION BURST (Normalized Upper Case & Idempotency)
  // ===================================================================
  info("\n--- TEST 4: Repeatability Burst with Mixed Case Email (25 parallel requests) ---");
  const mixedEmail = `MixedCase.Burst.${TS}@anlyzr.dev`;
  info(`Firing 25 concurrent requests with mixed case: ${mixedEmail}`);

  const mixedReqs = Array.from({ length: 25 }, (_, i) => {
    // Alternate cases: lower, upper, mixed
    const emailVariant = i % 3 === 0 ? mixedEmail.toLowerCase() : (i % 3 === 1 ? mixedEmail.toUpperCase() : mixedEmail);
    return request(`${TARGET_URL}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: `Case Racer #${i}`,
        email: emailVariant,
        password: "Password123!SecureMixed",
      }),
    });
  });

  const mixedResults = await Promise.all(mixedReqs);
  const mixedCounts = {};
  for (const r of mixedResults) {
    mixedCounts[r.status] = (mixedCounts[r.status] || 0) + 1;
  }
  info(`Mixed Case Burst Statuses: ${JSON.stringify(mixedCounts)}`);

  record(
    mixedCounts[201] === 1 && mixedCounts[409] === 24 && (mixedCounts[500] || 0) === 0,
    "Mixed Case Burst: Exactly 1x 201 Created, 24x 409 Conflict, 0x 500",
    `Observed: ${JSON.stringify(mixedCounts)}`,
    mixedCounts[201] !== 1 ? `Expected 1x 201, got ${mixedCounts[201]}` : null
  );

  // ===================================================================
  // 5. POST-STRESS TUNNEL HEALTH AUDIT
  // ===================================================================
  info("\n--- TEST 5: Post-Stress Tunnel Stability & Health Audit ---");
  const finalHealth = await request(`${TARGET_URL}/actuator/health`);
  record(
    finalHealth.status === 200 && finalHealth.json?.status === "UP",
    "Post-Stress Health: Tunnel & Spring Boot healthy",
    `Status: ${finalHealth.json?.status}, latency: ${finalHealth.durationMs.toFixed(1)}ms`
  );

  // Summary and Verdict
  console.log(`\n${colors.bold}${colors.magenta}================================================================${colors.reset}`);
  console.log(`${colors.bold}${colors.cyan}  SUMMARY OF CONCURRENCY STRESS RESULTS${colors.reset}`);
  console.log(`${colors.bold}${colors.magenta}================================================================${colors.reset}`);
  console.log(`Total tests executed : ${totalTests}`);
  console.log(`Passed               : ${colors.green}${passedCount}${colors.reset}`);
  console.log(`Failed               : ${failedCount > 0 ? colors.red + failedCount + colors.reset : "0"}`);
  console.log("================================================================");

  const verdict = failedCount === 0 ? "APPROVE" : "REQUEST_CHANGES";
  const verdictColor = failedCount === 0 ? colors.green : colors.red;
  console.log(`\nVERDICT: ${verdictColor}${colors.bold}${verdict}${colors.reset}\n`);

  if (failedCount > 0) {
    console.error("FAILURES DETECTED:");
    for (const rec of testRecords) {
      console.error(`- [${rec.title}]: ${rec.details} (${rec.err || "Unspecified error"})`);
    }
    process.exit(1);
  } else {
    process.exit(0);
  }
}

main().catch((err) => {
  console.error("Unhandled error in stress test harness:", err);
  process.exit(1);
});

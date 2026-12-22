---
name: business-validation
description: Guide startup and product builders through the 90-second hypothesis-driven business validation loop using Anlyzr. Use when validating new business concepts, running quick_triad or full_board critiques, launching live smoke-test landing pages, checking experiment pulse and certainty scores, reviewing verdicts (BUILD, PIVOT, TEST_MORE, PAUSE, STOP), branching pivots, or generating evidence-backed build specifications.
---

# Business Validation with Anlyzr ("90-Second Aha" Loop)

Anlyzr operates on a strict, evidence-gated verification loop:
`anlyzr_create_idea` -> `anlyzr_validate_hypothesis(mode="quick_triad")` -> `anlyzr_launch_smoke_test` -> `anlyzr_check_experiment_pulse` / `anlyzr_get_verdict` -> `anlyzr_export_build_spec` (or `anlyzr_branch_pivot`)

Use this skill whenever a founder, engineer, or team proposes building a new product, SaaS app, feature, or startup venture.

## Core Guardrail Rules

1. **Block Unvalidated Production Scaffolding**: Never scaffold production application code before validating core assumptions and launching a lightweight smoke test. Block full production app implementation until `anlyzr_check_experiment_pulse` and `anlyzr_get_verdict` confirm real-world `observed` evidence and an official `BUILD` verdict.
2. **Transparent Provenance (`synthetic` vs. `observed`)**: Explicitly distinguish synthetic AI persona critiques from verified real-world behavioral findings. Synthetic validation board output (`quick_triad` or `full_board`) is labeled `synthetic` and can **never** unlock a `BUILD` verdict on its own.
3. **Zero-Friction Browser Auth**: If `ANLYZR_API_KEY` is not set, call `anlyzr_auth_status` or directly invoke the first tool (`anlyzr_create_idea`) — the MCP bridge automatically triggers `/mcp-auth` browser device authorization, persists the scoped key to `~/.anlyzr/credentials.json`, and executes the tool call without restarting the IDE.
4. **Decisive Loops & Pivot Lineage**: Drive toward explicit verdicts (`BUILD`, `PIVOT`, `TEST_MORE`, `PAUSE`, `STOP`). Never silently overwrite invalidated thesis assumptions; use `anlyzr_branch_pivot`.

## Tool Orchestration Workflow

### 0. Authentication Status & Device Login (Optional Pre-Check)
- Call `anlyzr_auth_status`:
  - `login` (optional boolean, default `true`): Verifies whether MCP credentials (`ANLYZR_API_KEY` or `~/.anlyzr/credentials.json`) are configured and valid, or initiates browser device-code login at `/mcp-auth?code=<userCode>` if unauthenticated.

### 1. New Concept Ingestion & Specific Hypotheses
When the user proposes a business idea, problem statement, or startup hypothesis:
- Call `anlyzr_create_idea`:
  - `name`: Short, clear project title.
  - `originalIdea`: Problem, proposed solution, and core value proposition.
  - `targetCustomer`: Specific ICP (Ideal Customer Profile) definition.
  - `businessCategory`: e.g. `b2b_saas`, `developer_tool`, `marketplace`.
  - `hypotheses` (optional array, up to 6): Agent-authored, domain-specific falsifiable hypotheses covering `customer_problem`, `differentiation`, `willingness_to_pay`, and `channel` (each with `category`, `statement`, `targetCustomer`, `unresolvedQuestion`). If omitted, Anlyzr generates 4 domain-specific falsifiable hypotheses anchored to the idea and target customer.

### 2. 90-Second Fast Triad Critique (`quick_triad`)
Immediately stress-test the riskiest assumptions:
- Call `anlyzr_validate_hypothesis`:
  - `projectId`: Target project ID.
  - `mode`: `"quick_triad"` (default; runs the fast 3-role triad: `customer_skeptic`, `prosecutor`, `chief_strategist` on pipeline `"validation-board-triad-v1"`) or `"full_board"` (deep 10-role courtroom on `"validation-board-v1"`).
  - `waitSeconds`: Integer `0..25` (default `15`). Waits for run completion and returns the structured critique, top blind spots, prosecutor objections, synthetic certainty score (`evidenceType: "synthetic"`), and recommended first experiment in the same tool response.
- If a board run is still processing after `waitSeconds` (or for deep `"full_board"` runs), call `anlyzr_get_board_run`:
  - `projectId`: Target project ID.
  - `runId` (optional): Specific validation run ID (defaults to latest run for the project).
  - Returns durable run status, `pipelineVersion`, completed role arguments, prosecutor objections, synthetic certainty score, and recommended experiment designs.

### 3. Instant First Experiment (Live Smoke Test)
Turn the synthetic critique's recommended experiment into a live demand test in one tool call:
- Call `anlyzr_launch_smoke_test`:
  - `projectId`: Target project ID.
  - `hypothesisId` (optional): Target hypothesis ID (defaults to the riskiest untested hypothesis).
  - `headline`: Compelling value-proposition headline for the validation landing page.
  - `subheadline`: Clear subheadline addressing the target customer's acute pain.
  - `bullets` (optional array of strings): Key value-proposition proof points or benefits.
  - `ctaLabel`: Call-to-action button label (e.g., `"Request Early Access"`, `"Join Pilot Waitlist"`).
  - `minimumSampleSize` (optional integer, default `50`, minimum `5`): Minimum visitor sample size required before evaluating verdict.
  - `successThreshold` (optional number/string, default `10`): Target CTA conversion rate threshold.
  - `slug` (optional): Custom URL slug for the hosted validation page.
- Atomically creates/updates a running smoke-test `Experiment`, configures and publishes the project's `LandingPage`, and returns the live public URL (`/v/{slug}`), `experimentId`, `hypothesisId`, `minimumSampleSize`, and `successThreshold`.

### 4. Checking Experiment Pulse & Official Verdict
Before writing production application code, inspect real-world traction:
- Call `anlyzr_check_experiment_pulse`:
  - `projectId`: Target project ID.
  - `experimentId` (optional): Specific experiment ID.
  - Returns live landing-page telemetry (`visitors`, `ctaSubmissions`, `conversionRate`), outreach reply counts, `observed` vs. `synthetic` evidence breakdown, updated certainty score, current verdict, and whether `observed` sample size and threshold justify `BUILD`, `PIVOT`, or continued testing (`TEST_MORE`).
- Call `anlyzr_get_verdict` and `anlyzr_inspect_project`:
  - Returns certainty score (`0-100`), official verdict, and decision provenance (`strongestSupport`, `strongestContradiction`, `biggestUnknown`).
- Enforce the official verdict gate:
  - `BUILD`: Supported by `observed` evidence meeting sample size and conversion threshold. Unlock production scaffolding and proceed to Step 6.
  - `PIVOT`: Core hypothesis contradicted or customer segment mismatched. Proceed to Step 5.
  - `TEST_MORE`: Insufficient `observed` evidence. Share the live `/v/{slug}` smoke-test URL and wait for real visitor signups or outreach replies before scaffolding production code.
  - `STOP` / `PAUSE`: Critical dealbreaker identified.

### 5. Branching Pivots
If `anlyzr_check_experiment_pulse` or `anlyzr_get_verdict` recommends `PIVOT`:
- Call `anlyzr_branch_pivot`:
  - `projectId`: Current project ID.
  - `name`: Name for the pivot branch (e.g., `"Veterinary Clinics Vertical Pivot"`).
  - `reason`: Specific observed contradiction or finding that triggered the pivot.
  - `changedTargetCustomer`: Refined ICP.
  - `changedValueProposition`: Adapted messaging or solution.
- Preserves versioned lineage so past learnings are never lost.

### 6. Handoff to Implementation
Once `anlyzr_check_experiment_pulse` and `anlyzr_get_verdict` confirm `observed` evidence and a `BUILD` verdict (or when `force: true` is explicitly requested for a draft prototype brief):
- Call `anlyzr_export_build_spec`:
  - `projectId`: Target project ID.
  - `format`: `"markdown"` or `"json"`.
  - `force` (optional boolean, default `false`): Exports a draft project brief even if verdict is not yet `BUILD`.

# Backend Requirements & API Specification for Anlyzr

> **Status:** Contract reference; production acceptance and release-candidate verification remain open
> **Implementation references:** `backend/src`, `src/domain/*`, and `src/services/contracts.ts`; mock services are development fixtures

This document records the backend requirements, database schemas, REST endpoints, asynchronous pipelines, and business rules. Current implementation is authoritative in `backend/src` and the typed frontend contracts; this reference is not proof that a frozen release candidate or production deployment has passed acceptance. See `docs/RELEASE_READINESS.md` for the dated verification scope and open gates.

---

## 1. Primary Product Architecture & Domain Loop

Anlyzr is an autonomous business validation operating system designed around a closed-loop validation engine:

```
                  ┌──────────────────────┐
                  │      Hypothesis      │
                  └──────────┬───────────┘
                             │
                             ▼
                  ┌──────────────────────┐
                  │       Evidence       │
                  │ (7 Dimensions Ledger)│
                  └──────────┬───────────┘
                             │
                             ▼
                  ┌──────────────────────┐
                  │      Experiment      │
                  │ (Outreach, Page, POC)│
                  └──────────┬───────────┘
                             │
                             ▼
                  ┌──────────────────────┐
                  │        Result        │
                  │ (Telemetry / Replies)│
                  └──────────┬───────────┘
                             │
                             ▼
                  ┌──────────────────────┐
                  │       Decision       │
                  │ (Engine vs User Rec) │
                  └──────────┬───────────┘
                             │
              ┌──────────────┴──────────────┐
              ▼                             ▼
       ┌──────────────┐              ┌──────────────┐
       │ Branch/Pivot │              │  Build / Stop│
       └──────────────┘              └──────────────┘
```

### Core Business Invariants:
1. **Deterministic Separation of Recommendation vs Explicit Decision**:
   - The engine continuously computes `recommendedDecision` (`"research_more" | "test_demand" | "build" | "pivot" | "pause" | "stop"`) and `recommendedProvenance`.
   - `userDecision` and `userDecisionProvenance` are explicitly set by founders. The active project decision (`decision`) defaults to `userDecision` when present, or `recommendedDecision` when absent.
2. **Evidence Ledger Integrity**:
   - Evidence belongs to 1 of 7 standard dimensions:
     - `market`: Market Size & Growth
     - `customer_problem`: Customer Problem Urgency
     - `demand`: Market Demand Signal
     - `willingness_to_pay`: Willingness to Pay
     - `differentiation`: Competitive Differentiation
     - `acquisition`: Customer Acquisition
     - `economics`: Unit Economics
   - Evidence status follows strict lifecycle transitions: `synthetic` | `discovered` | `retrieved` | `user_supplied` | `verified` | `contradictory` | `stale` | `failed` | `unverified`.
3. **Experiment State Machine & Immutable Completed Provenance**:
   - Valid state transitions:
     - `draft` → `running`
     - `recommended` → `running`
     - `running` → `paused` | `needs_review` | `complete`
     - `paused` → `running`
     - `needs_review` → `complete`
   - `complete` is terminal. Overwriting `actualOutcome` or `interpretation` on a completed experiment is disallowed; immutable evidence provenance is preserved.
   - Generic experiment updates (`UpdateExperimentPayload`) update only mutable test parameters (`hypothesis`, `method`, `audience`, `expectedOutcome`, `targetMetricLabel`, `targetMetricValue`) and can never modify `id`, `projectId`, `status`, `actualOutcome`, `interpretation`, or `evidenceGenerated`.
4. **Outreach Message Lifecycle & Campaign Readiness**:
   - Review states: `draft`, `needs_review`, `approved`, `rejected` (with legacy compatibility for `ready`).
   - Adding a prospect to a campaign does NOT automatically place them in `readyProspectIds`.
   - A prospect only enters `readyProspectIds` when their outreach message is in state `approved` (or `ready`).
   - Campaign batch approval requires at least one prospect with an `approved` (or `ready`) outreach message. Campaigns with zero approved messages must be rejected at the service level.
5. **Reply-to-Prospect Provenance**:
   - Outreach replies include `prospectId?: string`.
   - Ingesting a reply mutates ONLY the specific linked prospect matching `reply.prospectId`. Unrelated prospects remain unchanged.
   - If `prospectId` is missing/unlinked, no prospect is mutated, while the reply signal and evidence ledger items are still recorded.
6. **Dedicated Public Validation Service Boundary**:
   - Public hosted landing pages (`/v/:slug`) work through an isolated public contract (`IPublicValidationService`) resolved strictly by `slug`.
   - Public pages load only public-safe metadata (`PublicValidationPageDto`) and do NOT require private project entities or IDs.
7. **Validation Strategies for 9 Business Categories**:
   - `b2b_saas` | `b2b_service` | `b2c_application` | `marketplace` | `local_business` | `ecommerce` | `developer_tool` | `creator_product` | `platform`.
   - Strategy profiles govern primary method, key signal, default CTA, pricing model, and prospect workflow enablement.
8. **Branch Isolation**:
   - Branches represent parallel strategic directions with their own assumptions, target customers, value propositions, and experiments.
   - Promoting a branch updates the project's primary direction while archiving the previous baseline without data loss.

---

## 2. Authentication & Entitlement Tiers

### Subscription Tiers & Canonical Billing Intervals
- **Tiers**: `free` | `builder` | `pro` | `team`
- **Billing Intervals**: Strictly standardized across all interfaces and endpoints to `"monthly" | "yearly"`.

| Tier | Daily Credits | Target Users | Allowed Key Capabilities |
| :--- | :--- | :--- | :--- |
| **`free`** | 25 credits | Exploring founders | View overview, single draft experiment, synthetic evidence preview |
| **`builder`** | 100 credits/day | Solo builders | Public hosted `/v/:slug` pages, multi-experiment concurrency, branch creation |
| **`pro`** | 500 credits/day | Growth & validation | Prospect matrix qualification, outreach batch approval, reply ingestion & classification |
| **`team`** | 2,500 credits/day | Studios & accelerators | Pro capabilities, owner-managed multi-seat workspaces, and shared project editing |

Team workspaces are backed by one-time, email-bound invitations. A member can join multiple workspaces, view and edit shared projects, and use validation runs; the owner controls invitations, membership, billing, domains, archive, restore, and project deletion. Membership is checked on each request and stops granting access if revoked or if the owner's Team tier lapses. Credits and feature limits for shared projects belong to the owner. Research and experiment run counts have no separate quota on paid tiers, but every run is still subject to the daily credit balance and configured provider availability.

### Feature Entitlement Keys (`src/domain/entitlements.ts`)
- `research_unlimited` (`builder`)
- `experiments_unlimited` (`builder`)
- `landing_pages_publish` (`builder`)
- `branches_unlimited` (`builder`)
- `prospect_qualification` (`pro`)
- `outreach_campaign_approval` (`pro`)
- `reply_ingestion` (`pro`)
- `team_collaboration` (`team`)

Team API: `GET /api/team`, `GET /api/team?ownerId=...`, and `GET /api/team/workspaces` expose workspaces; owners use `POST /api/team/invitations` and `DELETE /api/team/invitations/{id}` or `DELETE /api/team/members/{id}`. Invited users accept via `POST /api/team/invitations/accept` with the secret delivered in the `/team/invite#token=...` email link. API responses do not include the secret. Invite creation is limited to 10 per owner per hour, with additional request rate limits of 5/minute for creation and 10/minute for acceptance per client IP.

---

## 3. REST API Specification

All endpoints accept and return `application/json` with `Authorization: Bearer <jwt-token>` (except public validation routes).

### 3.1 Authentication & Profile (`/api/auth`)

| Method | Endpoint | Description | Request Body | Response |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/login` | Authenticate user | `{ email: string, password?: string }` | `{ user: AuthUser, token: string, expiresAt: string }` |
| `POST` | `/api/auth/register` | Register new user | `{ name: string, email: string, password?: string }` | `{ user: AuthUser, token: string, expiresAt: string }` |
| `GET` | `/api/auth/session` | Validate session | *None* | `{ user: AuthUser, token: string, expiresAt: string }` |
| `POST` | `/api/auth/logout` | Invalidate session | *None* | `{ success: true }` |

---

### 3.2 Subscription & Checkout (`/api/subscription`)

| Method | Endpoint | Description | Request Body | Response |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/subscription` | Fetch active tier & credits | *None* | `Subscription` |
| `POST` | `/api/subscription/checkout` | Create Stripe checkout session | `{ tier: SubscriptionTier, interval?: "monthly" \| "yearly" }` | `{ checkoutUrl: string, sessionId: string }` |
| `POST` | `/api/subscription/webhook` | Stripe webhook handler | *Stripe Event* | `{ received: true }` |

---

### 3.3 Projects & Lifecycle (`/api/projects`)

| Method | Endpoint | Description | Request Body | Response |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/projects` | List all non-archived projects | Query: `?includeArchived=true` | `BusinessProject[]` |
| `POST` | `/api/projects` | Create project from draft | `{ idea: string, targetCustomer: string, categoryHint?: string }` | `BusinessProject` |
| `GET` | `/api/projects/:id` | Get project by ID | *None* | `BusinessProject` |
| `PATCH` | `/api/projects/:id` | Update name, original idea, customer, or stage | `UpdateProjectPayload: { name?: string, originalIdea?: string, targetCustomer?: string, stage?: ProjectStage }` | `BusinessProject` |
| `POST` | `/api/projects/:id/archive` | Archive project | *None* | `BusinessProject` |
| `POST` | `/api/projects/:id/restore` | Restore archived project | *None* | `BusinessProject` |
| `DELETE` | `/api/projects/:id` | Permanently delete project | *None* | `{ success: true }` |

---

### 3.4 Hypotheses & Explicit Decisions (`/api/projects/:id/hypotheses` & `/api/projects/:id/decision`)

| Method | Endpoint | Description | Request Body | Response |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/projects/:id/hypotheses` | Create new hypothesis | `CreateHypothesisPayload: { category: "problem" \| "demand" \| "willingness_to_pay" \| "acquisition" \| "positioning", statement: string, targetCustomer: string, unresolvedQuestion: string, initialStatus?: HypothesisStatus }` | `BusinessProject` |
| `PATCH` | `/api/projects/:id/hypotheses/:hypId` | Update statement or status | `UpdateHypothesisPayload: { category?: HypothesisCategory, statement?: string, targetCustomer?: string, unresolvedQuestion?: string, status?: HypothesisStatus }` | `BusinessProject` |
| `POST` | `/api/projects/:id/hypotheses/:hypId/set-current` | Set active primary hypothesis | *None* | `BusinessProject` |
| `PATCH` | `/api/projects/:id/hypotheses/:hypId/status` | Update hypothesis status directly | `{ status: HypothesisStatus }` | `BusinessProject` |
| `POST` | `/api/projects/:id/decision` | Record explicit user decision | `RecordDecisionPayload: { decision: "research_more" \| "test_demand" \| "build" \| "pivot" \| "pause" \| "stop", reason: string, strongestSupport?: string, strongestContradiction?: string, biggestUnknown?: string, nextRecommendedAction?: string }` | `BusinessProject` |

---

### 3.5 Evidence Ledger (`/api/projects/:id/evidence`)

| Method | Endpoint | Description | Request Body | Response |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/projects/:id/evidence` | List all evidence items | *None* | `Evidence[]` |
| `POST` | `/api/projects/:id/evidence` | Add evidence item | `AddEvidencePayload: { claimText: string, dimension: EvidenceDimension, summary: string, sourceTitle: string, sourceType: SourceType, sourcePublisher?: string, sourceUrl?: string, status: EvidenceStatus, strength: "weak" \| "medium" \| "strong", hypothesisId?: string, relationship?: "supports" \| "contradicts" }` | `BusinessProject` |
| `POST` | `/api/projects/:id/evidence/:evId/attach` | Link evidence to hypothesis | `{ hypothesisId: string, relationship: "supports" \| "contradicts" }` | `BusinessProject` |
| `POST` | `/api/projects/:id/research` | Trigger AI market research pass | *None* | `BusinessProject` |

---

### 3.6 Validation, Prospects & Outreach (`/api/projects/:id/validation`)

| Method | Endpoint | Description | Request Body | Response |
| :--- | :--- | :--- | :--- | :--- |
| `PATCH` | `/api/projects/:id/icp` | Update ICP parameters | `Partial<IcpProfile>` | `BusinessProject` |
| `PATCH` | `/api/projects/:id/category` | Update validation category (9 types) | `{ category: BusinessCategory }` | `BusinessProject` |
| `PATCH` | `/api/projects/:id/prospects/:pId` | Update single prospect status | `{ state: ProspectState, verificationState?: "synthetic" \| "needs_review" \| "verified" \| "failed" }` | `BusinessProject` |
| `POST` | `/api/projects/:id/prospects/bulk` | Bulk qualify / reject / add to campaign | `BulkUpdateProspectsPayload: { prospectIds: string[], action: "approve" \| "reject" \| "needs_review" \| "add_to_campaign", campaignId?: string }` | `BusinessProject` |
| `POST` | `/api/projects/:id/outreach-messages` | Save custom message draft | `SaveOutreachMessagePayload: { id?: string, prospectId: string, campaignId?: string, subject: string, body: string, reviewState: OutreachMessageReviewState, riskReason?: string }` | `BusinessProject` |
| `PATCH` | `/api/projects/:id/outreach-messages/:msgId` | Update review state | `{ reviewState: OutreachMessageReviewState }` | `BusinessProject` |
| `POST` | `/api/projects/:id/campaigns/:cId/approve` | Transmit approved outreach campaign | *None* | `BusinessProject` |
| `POST` | `/api/projects/:id/campaigns/:cId/replies` | Ingest email replies | `{ replies: Array<ReplyPayload> }` where `ReplyPayload: { label: "positive" \| "negative" \| "objection" \| "interview_accepted" \| "pilot_interest" \| "wrong_person" \| "price_concern" \| "timing_concern", quote?: string, prospectId?: string }` | `BusinessProject` |

---

### 3.7 Hosted Landing Pages & Public Telemetry (`/api/projects/:id/landing-pages` & `/api/public/v/:slug`)

| Method | Endpoint | Description | Request Body | Response |
| :--- | :--- | :--- | :--- | :--- |
| `PATCH` | `/api/projects/:id/landing-pages/:pageId` | Edit landing copy / pricing | `Partial<ValidationLandingPage>` | `BusinessProject` |
| `POST` | `/api/projects/:id/landing-pages/:pageId/publish` | Generate public slug & publish | *None* | `BusinessProject` |
| `POST` | `/api/projects/:id/landing-pages/:pageId/metrics` | Record batch metrics | `LandingMetricsPayload: { visitors: number, signups: number, claimText?: string, status?: EvidenceStatus, dimension?: EvidenceDimension, notes?: string }` | `BusinessProject` |
| `GET` | `/api/public/v/:slug` | Public hosted page content | *None* | `PublicValidationPageDto: { page: ValidationLandingPage, projectName: string, targetCustomer: string }` |
| `POST` | `/api/public/v/:slug/view` | Public pageview tracker | *None* | `{ success: boolean }` / `204 No Content` |
| `POST` | `/api/public/v/:slug/conversion` | Public CTA submission / waitlist signup | `PublicCtaSubmissionPayload: { email?: string, name?: string, action: string, notes?: string }` | `{ success: boolean }` / `204 No Content` |

---

### 3.8 Experiments & Marketing Iterations (`/api/projects/:id/experiments`)

| Method | Endpoint | Description | Request Body | Response |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/projects/:id/experiments` | Create experiment | `CreateExperimentPayload: { hypothesisId?: string, type: ExperimentType, hypothesis: string, method: string, audience: string, expectedOutcome: string, targetMetricLabel?: string, targetMetricValue?: string, status?: ExperimentStatus }` | `BusinessProject` |
| `PATCH` | `/api/projects/:id/experiments/:expId` | Update mutable experiment details | `UpdateExperimentPayload: { hypothesis?: string, method?: string, audience?: string, expectedOutcome?: string, targetMetricLabel?: string, targetMetricValue?: string }` | `BusinessProject` |
| `PATCH` | `/api/projects/:id/experiments/:expId/status` | Update status (enforces state machine) | `{ status: ExperimentStatus }` | `BusinessProject` |
| `POST` | `/api/projects/:id/experiments/:expId/duplicate` | Duplicate experiment as draft | *None* | `BusinessProject` |
| `POST` | `/api/projects/:id/experiments/:expId/record-result` | Record outcome and generate evidence | `RecordExperimentPayload: { actualOutcome: string, status: "complete" \| "needs_review", interpretation: string, generatedClaimText?: string, dimension?: EvidenceDimension, evidenceStrength?: "weak" \| "medium" \| "strong" }` | `BusinessProject` |
| `POST` | `/api/projects/:id/marketing-iterations` | Launch positioning experiment | `CreateMarketingIterationPayload: { headline: string, newHypothesis: string, newPositioning?: string, previousMessage?: string, valueProposition?: string, cta?: string, channel?: string, expectedEffect?: string, createExperiment?: boolean }` | `BusinessProject` |

---

### 3.9 Branches & Strategic Pivots (`/api/projects/:id/branches`)

| Method | Endpoint | Description | Request Body | Response |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/projects/:id/branches` | Create pivot / hypothesis branch | `CreateBranchPayload: { name: string, parentBranchId?: string, reason: string, assumptionsChanged: string[], changedTargetCustomer?: string, changedValueProposition?: string, unresolvedQuestion?: string, intendedExperiment?: string }` | `BusinessProject` |
| `PATCH` | `/api/projects/:id/branches/:bId` | Update branch assumptions | `UpdateBranchPayload: { name?: string, reason?: string, assumptionsChanged?: string[], changedTargetCustomer?: string, changedValueProposition?: string, unresolvedQuestion?: string, intendedExperiment?: string }` | `BusinessProject` |
| `PATCH` | `/api/projects/:id/branches/:bId/status` | Pause, resume, or reject branch | `{ status: "active" \| "testing" \| "promoted" \| "rejected" \| "paused" }` | `BusinessProject` |
| `POST` | `/api/projects/:id/branches/:bId/promote` | Promote branch to main project direction | *None* | `BusinessProject` |

---

### 3.10 Metrics & Autonomous Engine (`/api/projects/:id/metrics` & `/api/projects/:id/autonomous`)

| Method | Endpoint | Description | Request Body | Response |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/projects/:id/metrics` | Record custom performance metric | `{ label: string, value: string, state: "healthy" \| "weak" \| "unknown" }` | `BusinessProject` |
| `DELETE` | `/api/projects/:id/metrics/:label` | Delete metric | *None* | `BusinessProject` |
| `POST` | `/api/projects/:id/autonomous/start` | Start autonomous validation loop | `StartAutonomousValidationPayload: { goal: "validate_current_idea" \| "find_strongest_positioning" \| "stress_test_business_model" \| "explore_pivot_options", maxIterations: 1 \| 3 \| 5, constraints?: string }` | `BusinessProject` |
| `GET` | `/api/projects/:id/autonomous/status` | Polling / SSE run status | *None* | `AutonomousValidationRun` |

---

## 4. Background Job Pipelines & Worker Specs

1. **AI Market Research Worker**:
   - Executes LLM synthesis passes with live search tools.
   - Extracts structured competitors, customer pain points, initial hypotheses, and risk vectors.
   - Appends discovered evidence to the evidence ledger with status `discovered` and source metadata.
2. **Outbound Campaign Dispatcher**:
   - Integrates with transactional email providers (e.g. Resend, SendGrid).
   - Rate limits outbound emails per day per domain.
   - Tracks open and click events, appending telemetry metrics to the campaign.
3. **Inbound Reply Sentiment Classifier**:
   - Parses incoming email webhook payloads.
   - Runs fast classification for objection reasons, pilot interest, and interview confirmations.
   - Automatically generates structured `outreach_reply` evidence linked to active hypotheses with explicit prospect provenance.
4. **Autonomous Validation Loop Engine**:
   - Orchestrates multi-step validation passes based on `maxIterations` budget.
   - Executes research -> creates targeted experiment -> ingests signals -> generates recommendation report.

---

## 5. Security & Multi-Tenancy

- **Row-Level Security (RLS)**: Every project, evidence item, experiment, prospect, and branch must be scoped by `workspace_id` and `user_id`.
- **Public Rate Limiting**: The public routes (`/api/public/v/:slug/*`) must have IP-based rate limiting (max 60 req/min for pageviews, 5 req/min for CTA conversions) to prevent spam signups.
- **Audit Logging**: Project lifecycle actions (archive, delete, branch promotion, explicit decision records) must emit structured audit logs.

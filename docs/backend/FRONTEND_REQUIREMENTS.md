# Backend Requirements & API Specification for Analyzr

> **Status:** Production-Ready Frontend Contract Specification  
> **Source of Truth:** `src/domain/*`, `src/services/contracts.ts`, and `src/services/mock/projectService.ts`

This document defines the complete backend requirements, database schemas, REST endpoints, asynchronous pipelines, and business logic rules required to replace the mock service layer (`src/services/mock/*`) with a production backend.

---

## 1. Primary Product Architecture & Domain Loop

Analyzr is an autonomous business validation operating system designed around a closed-loop validation engine:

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
   - The engine continuously computes `recommendedDecision` and `recommendedProvenance`.
   - `userDecision` and `userDecisionProvenance` are explicitly set by founders. The active project decision (`decision`) defaults to `userDecision` when present, or `recommendedDecision` when absent.
2. **Evidence Ledger Integrity**:
   - Evidence belongs to 1 of 7 standard dimensions: `market`, `customer_problem`, `demand`, `willingness_to_pay`, `differentiation`, `acquisition`, `economics`.
   - Evidence status follows strict lifecycle transitions: `synthetic` -> `discovered` -> `verified` | `contradictory` | `stale`.
3. **Branch Isolation**:
   - Branches represent parallel strategic directions with their own assumptions, target customers, value propositions, and experiments.
   - Promoting a branch updates the project's primary direction while archiving the previous baseline without data loss.

---

## 2. Authentication & Entitlement Tiers

### Subscription Tiers
| Tier | Monthly Credits | Target Users | Allowed Key Capabilities |
| :--- | :--- | :--- | :--- |
| **`free`** | 25 credits | Exploring founders | View overview, single draft experiment, synthetic evidence preview |
| **`builder`** | 100 credits/mo | Solo builders | Public hosted `/v/:slug` pages, multi-experiment concurrency, branch creation |
| **`pro`** | 500 credits/mo | Growth & validation | Prospect matrix qualification, outreach batch approval, reply ingestion & classification |
| **`team`** | 2,500 credits/mo | Studios & accelerators | Multi-seat workspaces, custom autonomous validation runs |

### Feature Entitlement Keys (`src/domain/entitlements.ts`)
- `research_unlimited` (`builder`)
- `experiments_unlimited` (`builder`)
- `landing_pages_publish` (`builder`)
- `branches_unlimited` (`builder`)
- `prospect_qualification` (`pro`)
- `outreach_campaign_approval` (`pro`)
- `reply_ingestion` (`pro`)
- `team_collaboration` (`team`)

---

## 3. REST API Specification

All endpoints accept and return `application/json` with `Authorization: Bearer <jwt-token>`.

### 3.1 Authentication & Profile (`/api/auth`)

| Method | Endpoint | Description | Request Body | Response |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/login` | Authenticate user | `{ email, password }` | `{ user: AuthUser, token, expiresAt }` |
| `POST` | `/api/auth/register` | Register new user | `{ name, email, password }` | `{ user: AuthUser, token, expiresAt }` |
| `GET` | `/api/auth/session` | Validate session | *None* | `{ user: AuthUser, token, expiresAt }` |
| `POST` | `/api/auth/logout` | Invalidate session | *None* | `{ success: true }` |

---

### 3.2 Subscription & Checkout (`/api/subscription`)

| Method | Endpoint | Description | Request Body | Response |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/subscription` | Fetch active tier & credits | *None* | `Subscription` |
| `POST` | `/api/subscription/checkout` | Create Stripe checkout session | `{ tier, interval: "monthly" \| "annual" }` | `{ checkoutUrl, sessionId }` |
| `POST` | `/api/subscription/webhook` | Stripe webhook handler | *Stripe Event* | `{ received: true }` |

---

### 3.3 Projects & Lifecycle (`/api/projects`)

| Method | Endpoint | Description | Request Body | Response |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/projects` | List all non-archived projects | Query: `?includeArchived=true` | `BusinessProject[]` |
| `POST` | `/api/projects` | Create project from draft | `{ idea: string, targetCustomer: string }` | `BusinessProject` |
| `GET` | `/api/projects/:id` | Get project by ID | *None* | `BusinessProject` |
| `PATCH` | `/api/projects/:id` | Update name, idea, or customer | `{ name?, idea?, targetCustomer? }` | `BusinessProject` |
| `POST` | `/api/projects/:id/archive` | Archive project | *None* | `BusinessProject` |
| `POST` | `/api/projects/:id/restore` | Restore archived project | *None* | `BusinessProject` |
| `DELETE` | `/api/projects/:id` | Permanently delete project | *None* | `{ success: true }` |

---

### 3.4 Hypotheses & Explicit Decisions (`/api/projects/:id/hypotheses` & `/api/projects/:id/decision`)

| Method | Endpoint | Description | Request Body | Response |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/projects/:id/hypotheses` | Create new hypothesis | `{ statement, category, targetCustomer?, unresolvedQuestion?, initialStatus? }` | `BusinessProject` |
| `PATCH` | `/api/projects/:id/hypotheses/:hypId` | Update statement or status | `{ statement?, status?, unresolvedQuestion? }` | `BusinessProject` |
| `POST` | `/api/projects/:id/hypotheses/:hypId/set-current` | Set active primary hypothesis | *None* | `BusinessProject` |
| `POST` | `/api/projects/:id/decision` | Record explicit user decision | `{ decision: "build" \| "test_demand" \| "pivot" \| "stop", reason, strongestSupport, strongestContradiction, biggestUnknown, nextRecommendedAction }` | `BusinessProject` |

---

### 3.5 Evidence Ledger (`/api/projects/:id/evidence`)

| Method | Endpoint | Description | Request Body | Response |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/projects/:id/evidence` | List all evidence items | *None* | `Evidence[]` |
| `POST` | `/api/projects/:id/evidence` | Add evidence item | `{ dimension, claimText, summary, sourceTitle, sourceType, sourcePublisher?, sourceUrl?, status, strength, hypothesisId?, relationship? }` | `BusinessProject` |
| `POST` | `/api/projects/:id/evidence/:evId/attach` | Link evidence to hypothesis | `{ hypothesisId, relationship: "supports" \| "contradicts" }` | `BusinessProject` |

---

### 3.6 Validation, Prospects & Outreach (`/api/projects/:id/validation`)

| Method | Endpoint | Description | Request Body | Response |
| :--- | :--- | :--- | :--- | :--- |
| `PATCH` | `/api/projects/:id/icp` | Update ICP parameters | `Partial<IcpProfile>` | `BusinessProject` |
| `PATCH` | `/api/projects/:id/category` | Update validation category (9 types) | `{ category: BusinessCategory }` | `BusinessProject` |
| `PATCH` | `/api/projects/:id/prospects/:pId` | Update single prospect status | `{ state: ProspectState, verificationState? }` | `BusinessProject` |
| `POST` | `/api/projects/:id/prospects/bulk` | Bulk qualify / reject / add to campaign | `{ prospectIds: string[], action: "approve" \| "reject" \| "mark_needs_review" \| "add_to_campaign" }` | `BusinessProject` |
| `POST` | `/api/projects/:id/outreach-messages` | Save custom message draft | `{ prospectId, subject, body, reviewState }` | `BusinessProject` |
| `PATCH` | `/api/projects/:id/outreach-messages/:msgId` | Update review state | `{ reviewState: "ready" \| "needs_review" \| "rejected" \| "approved" }` | `BusinessProject` |
| `POST` | `/api/projects/:id/campaigns/:cId/approve` | Transmit approved outreach campaign | *None* | `BusinessProject` |
| `POST` | `/api/projects/:id/campaigns/:cId/replies` | Ingest email replies | `{ replies: Array<{ label, quote, prospectName?, company? }> }` | `BusinessProject` |

---

### 3.7 Hosted Landing Pages & Public Telemetry (`/api/projects/:id/landing-pages` & `/api/public/v/:slug`)

| Method | Endpoint | Description | Request Body | Response |
| :--- | :--- | :--- | :--- | :--- |
| `PATCH` | `/api/projects/:id/landing-pages/:pageId` | Edit landing copy / pricing | `Partial<ValidationLandingPage>` | `BusinessProject` |
| `POST` | `/api/projects/:id/landing-pages/:pageId/publish` | Generate public slug & publish | *None* | `BusinessProject` |
| `POST` | `/api/projects/:id/landing-pages/:pageId/metrics` | Record batch metrics | `{ visitorCountDelta, ctaClickCountDelta, signupCountDelta }` | `BusinessProject` |
| `GET` | `/api/public/v/:slug` | Public hosted page content | *None* | `{ page: ValidationLandingPage, projectName, targetCustomer }` |
| `POST` | `/api/public/v/:slug/view` | Public pageview tracker | *None* | `{ recorded: true }` |
| `POST` | `/api/public/v/:slug/conversion` | Public CTA submission / waitlist signup | `{ email?, name?, action, notes? }` | `{ success: true }` |

---

### 3.8 Experiments & Marketing Iterations (`/api/projects/:id/experiments`)

| Method | Endpoint | Description | Request Body | Response |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/projects/:id/experiments` | Create experiment | `CreateExperimentPayload` | `BusinessProject` |
| `PATCH` | `/api/projects/:id/experiments/:expId` | Update experiment details | `Partial<Experiment>` | `BusinessProject` |
| `PATCH` | `/api/projects/:id/experiments/:expId/status` | Update status (draft, running, paused, complete) | `{ status: ExperimentStatus }` | `BusinessProject` |
| `POST` | `/api/projects/:id/experiments/:expId/duplicate` | Duplicate experiment as draft | *None* | `BusinessProject` |
| `POST` | `/api/projects/:id/experiments/:expId/record-result` | Record outcome and generate evidence | `{ status: "complete" \| "failed", actualOutcome, interpretation }` | `BusinessProject` |
| `POST` | `/api/projects/:id/marketing-iterations` | Launch positioning experiment | `CreateMarketingIterationPayload` | `BusinessProject` |

---

### 3.9 Branches & Strategic Pivots (`/api/projects/:id/branches`)

| Method | Endpoint | Description | Request Body | Response |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/projects/:id/branches` | Create pivot / hypothesis branch | `CreateBranchPayload` | `BusinessProject` |
| `PATCH` | `/api/projects/:id/branches/:bId` | Update branch assumptions | `UpdateBranchPayload` | `BusinessProject` |
| `PATCH` | `/api/projects/:id/branches/:bId/status` | Pause, resume, or reject branch | `{ status: "active" \| "testing" \| "promoted" \| "rejected" \| "paused" }` | `BusinessProject` |
| `POST` | `/api/projects/:id/branches/:bId/promote` | Promote branch to main project direction | *None* | `BusinessProject` |

---

### 3.10 Metrics & Autonomous Engine (`/api/projects/:id/metrics` & `/api/projects/:id/autonomous`)

| Method | Endpoint | Description | Request Body | Response |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/projects/:id/metrics` | Record custom performance metric | `{ label: string, value: string, state: "healthy" \| "warning" \| "critical" }` | `BusinessProject` |
| `DELETE` | `/api/projects/:id/metrics/:label` | Delete metric | *None* | `BusinessProject` |
| `POST` | `/api/projects/:id/autonomous/start` | Start autonomous validation loop | `{ goal, maxIterations: 1 \| 3 \| 5, constraints? }` | `BusinessProject` |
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
   - Automatically generates structured `outreach_reply` evidence linked to active hypotheses.
4. **Autonomous Validation Loop Engine**:
   - Orchestrates multi-step validation passes based on `maxIterations` budget.
   - Executes research -> creates targeted experiment -> ingests signals -> generates recommendation report.

---

## 5. Security & Multi-Tenancy

- **Row-Level Security (RLS)**: Every project, evidence item, experiment, prospect, and branch must be scoped by `workspace_id` and `user_id`.
- **Public Rate Limiting**: The public routes (`/api/public/v/:slug/*`) must have IP-based rate limiting (max 60 req/min for pageviews, 5 req/min for CTA conversions) to prevent spam signups.
- **Audit Logging**: Project lifecycle actions (archive, delete, branch promotion, explicit decision records) must emit structured audit logs.

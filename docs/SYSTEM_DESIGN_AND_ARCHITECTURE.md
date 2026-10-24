# Anlyzr — System Design & Architecture Documentation

> **System Version:** 2.0 (Alpha)  
> **Repository:** `anlyzr2`  
> **Core Thesis:** Business validation and iteration operating system designed around the strict loop: `Hypothesis -> Evidence -> Experiment -> Result -> Decision -> Branch/Pivot`.  
> **Safety Invariant:** Deterministic validation scoring and human-in-the-loop release gates. AI supplies research and adversarial critiques, but never fabricates scores or approves implementation handoffs.

---

## Table of Contents
1. [Executive Summary](#1-executive-summary)
2. [High-Level System Design & Architecture](#2-high-level-system-design--architecture)
   - [2.1 Context & Tier Architecture](#21-context--tier-architecture)
   - [2.2 Container & Service Breakdown](#22-container--service-breakdown)
   - [2.3 Dual Runtime Mode (Demo vs Production)](#23-dual-runtime-mode-demo-vs-production)
3. [Core Domain Model & Business Invariants](#3-core-domain-model--business-invariants)
   - [3.1 The 7-Dimension Evidence Ledger](#31-the-7-dimension-evidence-ledger)
   - [3.2 Deterministic Scoring Engine (ValidationScorer)](#32-deterministic-scoring-engine-validationscorer)
   - [3.3 Experiment Lifecycle & State Machine](#33-experiment-lifecycle--state-machine)
   - [3.4 Project Lifecycle Stages & Branching](#34-project-lifecycle-stages--branching)
4. [Control Plane & Autonomous Multi-Agent Validation Board](#4-control-plane--autonomous-multi-agent-validation-board)
   - [4.1 Multi-Agent DAG Pipeline](#41-multi-agent-dag-pipeline)
   - [4.2 Worker Lease Management & Resiliency](#42-worker-lease-management--resiliency)
   - [4.3 Evidence Provenance & Cryptographic Artifacts](#43-evidence-provenance--cryptographic-artifacts)
5. [Demand Validation & Experimentation Subsystems](#5-demand-validation--experimentation-subsystems)
   - [5.1 Nine Business Category Strategies](#51-nine-business-category-strategies)
   - [5.2 Public Validation Pages & Hosted Landings](#52-public-validation-pages--hosted-landings)
   - [5.3 Custom Domains & Reverse-Proxy Routing](#53-custom-domains--reverse-proxy-routing)
   - [5.4 Cold Outreach Pipeline & Inbound Webhooks](#54-cold-outreach-pipeline--inbound-webhooks)
6. [Market Research Engine & Integrations](#6-market-research-engine--integrations)
   - [6.1 Tavily Search Integration](#61-tavily-search-integration)
   - [6.2 Synthetic vs Observed Source Classification](#62-synthetic-vs-observed-source-classification)
7. [Model Context Protocol (MCP) Server](#7-model-context-protocol-mcp-server)
   - [7.1 SSE Stream & Message Handler](#71-sse-stream--message-handler)
   - [7.2 Tool Registry & Scope Permissions](#72-tool-registry--scope-permissions)
8. [Billing, Entitlements & Stripe Integration](#8-billing-entitlements--stripe-integration)
9. [Frontend Architecture & UI System](#9-frontend-architecture--ui-system)
   - [9.1 Apple Light Silver & VisionOS Design System](#91-apple-light-silver--visionos-design-system)
   - [9.2 Feature Views & Navigation Layout](#92-feature-views--navigation-layout)
10. [Deployment & Infrastructure](#10-deployment--infrastructure)

---

## 1. Executive Summary

Anlyzr is an autonomous business-validation control plane and operating system. Rather than generating generic business plans or relying on ungrounded LLM optimism, Anlyzr treats idea validation as a scientific discipline:

1. **Explicit Hypotheses**: Decomposes ideas into testable assumptions across problem urgency, willingness to pay, channel viability, and competitive advantage.
2. **Strict Evidence Provenance**: Categorizes evidence into 7 standardized dimensions with rigorous states (`candidate`, `discovered`, `retrieved`, `user_supplied`, `verified`, `contradictory`, `observed`).
3. **Behavioral Experimentation**: Runs real-world experiments (cold email outreach with deliverability safeguards, public waitlist landing pages, custom domains, interviews, and ad prototypes).
4. **Deterministic Gatekeeper**: Validation scoring is calculated using strict mathematical formulas (`ValidationScorer.java`), requiring observed behavioral evidence before any project can earn a `validated_pending_approval` verdict.
5. **Durable Multi-Agent DAG**: An asynchronous 10-agent control plane (`ValidationBoardService.java`) runs parallel investigators, adversarial prosecutor vs defender trials, and an impartial judge to stress-test business viability.

---

## 2. High-Level System Design & Architecture

### 2.1 Context & Tier Architecture

The following diagram illustrates the system boundaries, users, protocols, external services, and data stores:

```mermaid
flowchart TD
    subgraph Clients["Clients & External Actors"]
        User["Founder / Builder (Browser)"]
        Visitor["Public Visitor / Target Prospect"]
        AiClient["External AI Agent (MCP Client)"]
        StripeWebhook["Stripe Billing Webhook"]
        EmailWebhook["Inbound Email Webhook (Resend / SendGrid)"]
    end

    subgraph Edge["Edge / Reverse Proxy Layer"]
        Nginx["Nginx Reverse Proxy (:80 / :443)"]
    end

    subgraph Frontend["Frontend Client (React 19 + TypeScript + Vite)"]
        SPA["React SPA (AppShell, ProjectPage, Views)"]
        ServiceFactory["Service Factory (Dual Mode Resolver)"]
        MockTransport["In-Memory Mock Transport (Demo Mode)"]
        HttpClient["HTTP Client / Axios (Bearer Auth)"]
    end

    subgraph Backend["Spring Boot 3 API (:8080)"]
        SecurityFilter["Security Filter & HostDomainRoutingFilter"]
        
        subgraph Controllers["REST & Protocol Controllers"]
            AuthController["AuthController (/api/auth)"]
            ProjectController["ProjectController (/api/projects)"]
            BoardController["ValidationBoardController (/api/projects/.../board)"]
            CustomDomainController["CustomDomain & Public Controllers"]
            SubscriptionController["SubscriptionController (/api/subscriptions)"]
            OutreachController["Campaign & Webhook Controllers"]
            McpController["McpController (/api/mcp/sse, /messages)"]
        end

        subgraph CoreServices["Domain & Pipeline Services"]
            ProjectService["ProjectService"]
            BoardService["ValidationBoardService (DAG Orchestrator)"]
            Scorer["ValidationScorer (Deterministic Engine)"]
            ResearchEngine["MarketResearchEngine"]
            Dispatcher["CampaignDispatcherService"]
            DomainService["CustomDomainService & DnsVerification"]
            McpRegistry["McpToolRegistry & ProtocolHandler"]
        end

        subgraph Workers["Asynchronous Workers & Queues"]
            BoardWorker["ValidationBoardWorker (Polling / SQS)"]
            OutreachWorker["OutreachDispatchExecutor (ThreadPool)"]
            LeaseReclaimer["Lease Recovery Scheduler"]
        end
    end

    subgraph Storage["Persistence & External Integrations"]
        Postgres[(PostgreSQL 16 Database)]
        OpenAI["OpenAI API (GPT-4o / Reasoning)"]
        Tavily["Tavily Search API"]
        Stripe["Stripe Payments API"]
        SMTP["Resend / SMTP Gateway"]
        SQS["AWS SQS (Optional Cloud Queue)"]
    end

    User -->|HTTPS| Nginx
    Visitor -->|HTTPS / Custom Domain| Nginx
    AiClient -->|MCP SSE / HTTP| Nginx
    StripeWebhook -->|POST /api/subscriptions/webhook| Nginx
    EmailWebhook -->|POST /api/webhooks/email/*| Nginx

    Nginx -->|Static Assets| SPA
    Nginx -->|/api/*| SecurityFilter

    SPA --> ServiceFactory
    ServiceFactory -->|Demo Mode| MockTransport
    ServiceFactory -->|Production Mode| HttpClient
    HttpClient -->|REST JSON + JWT| SecurityFilter

    SecurityFilter --> Controllers
    Controllers --> CoreServices
    CoreServices --> Postgres
    CoreServices --> Workers
    Workers --> Postgres
    Workers --> SQS
    Workers --> OpenAI
    ResearchEngine --> Tavily
    Dispatcher --> SMTP
    SubscriptionController --> Stripe
    BoardService --> Scorer
```

---

### 2.2 Container & Service Breakdown

The production deployment consists of containerized services orchestrated via `docker-compose.production.yml`:

| Container | Image / Tech | Ports | Responsibility |
| :--- | :--- | :--- | :--- |
| **Reverse Proxy** | Nginx Alpine | `80`, `443` | SSL termination, static file serving, API path routing, Host header forwarding for custom domains. |
| **Frontend** | Static Vite Build (Nginx) | Internal | Delivers React 19 UI, Apple-crafted design tokens, interactive simulators, client-side route parsing. |
| **Backend API** | Spring Boot 3.3 (Java 21 JRE) | `8080` (Internal) | Core REST API, JWT auth, business validation invariants, background task workers, MCP SSE endpoint. |
| **Database** | PostgreSQL 16 Alpine | `5432` (Internal) | ACID persistence for projects, hypotheses, evidence ledger, runs, artifacts, prospects, and audit logs. |

---

### 2.3 Dual Runtime Mode (Demo vs Production)

Anlyzr incorporates a unified service architecture governed by `src/services/serviceFactory.ts`:

```mermaid
flowchart LR
    AppMode{"Runtime Mode Check\n(VITE_APP_MODE)"}
    
    AppMode -->|"demo" or "test"| MockBranch["Mock Service Suite"]
    AppMode -->|"production" (default)| HttpBranch["HTTP Service Suite"]

    subgraph Mock["In-Memory Mock Transport"]
        MockBranch --> mockAuthService
        MockBranch --> mockProjectService
        MockBranch --> mockPublicValidationService
        MockBranch --> mockSubscriptionService
        MockBranch --> mockCustomDomainService
    end

    subgraph HTTP["Live Spring Boot HTTP API"]
        HttpBranch --> httpAuthService
        HttpBranch --> httpProjectService
        HttpBranch --> httpPublicValidationService
        HttpBranch --> httpSubscriptionService
        HttpBranch --> httpCustomDomainService
    end
```

- **Demo Mode (`VITE_APP_MODE=demo`)**: Uses `mockTransport.ts` with artificial latency (120–300ms) and rich pre-seeded fixtures across multiple business categories (`B2B SaaS`, `DevTool`, `Marketplace`). Ideal for isolated UI design and testing without database setup.
- **Production Mode (`VITE_APP_MODE=production`)**: Connects over HTTP with Bearer JWT tokens via `httpClient.ts`, enforcing server-side authorization, real database queries, and external API integrations.

---

## 3. Core Domain Model & Business Invariants

### 3.1 The 7-Dimension Evidence Ledger

Evidence in Anlyzr is not free-form text. Every piece of intelligence is cataloged under one of seven fundamental dimensions in `src/domain/evidence.ts`:

1. **`market`**: Market Size, CAGR, macroeconomic trends, and market tailwinds.
2. **`customer_problem`**: Problem severity, urgency, user pain intensity, and current workarounds.
3. **`demand`**: Active search interest, inbound inquiry signals, and traffic indicators.
4. **`willingness_to_pay`**: Commercial budget, pricing benchmark data, and willingness to pay interviews.
5. **`differentiation`**: Competitor analysis, substitute weaknesses, and unique positioning moat.
6. **`acquisition`**: Channels, CAC dynamics, distribution feasibility, and referral loops.
7. **`economics`**: Gross margin structure, unit economics, LTV/CAC viability, and operational costs.

#### Evidence Lifecycle & Epistemic Hierarchy

```mermaid
stateDiagram-v2
    [*] --> candidate: AI Inferred / Suggested
    [*] --> discovered: Web Search / Tavily
    [*] --> user_supplied: Founder Manual Input

    candidate --> discovered: Verified with Source URL
    discovered --> retrieved: Content Crawled
    retrieved --> verified: Multi-Source Corroboration
    user_supplied --> verified: Proven by External Artifact
    
    discovered --> contradictory: Refuted by Contradicting Facts
    verified --> contradictory: Counter-evidence Discovered
    
    discovered --> stale: Time-decay / Outdated
    verified --> stale: Market conditions shifted

    verified --> observed: Direct Commercial Behavior
    observed --> committed_value: Paid Pre-order / Deposit / LOI
```

- **`observed` & `committed_value`**: Represents ground-truth human action (landing page button clicks, verified email replies, deposits, pilot agreements). Only these behavioral signals can unlock top validation verdicts.

---

### 3.2 Deterministic Scoring Engine (ValidationScorer)

Validation confidence is **never** generated as a hallucinated number by an LLM. It is calculated deterministically by `ValidationScorer.java`:

$$\text{Total Score} = 0.20 \cdot P + 0.25 \cdot D + 0.20 \cdot W + 0.15 \cdot C + 0.10 \cdot E + 0.10 \cdot Q$$

Where:
- $P$ = `problemSeverity` (20%)
- $D$ = `demandBehavior` (25%)
- $W$ = `willingnessToPay` (20%)
- $C$ = `distribution` / Acquisition (15%)
- $E$ = `feasibilityEconomics` (10%)
- $Q$ = `evidenceQuality` (10%)

#### Release Gates & Decision Rules:
```mermaid
flowchart TD
    Start["Evaluate Inputs (0-100 per dimension)"] --> CheckContradiction{"Unresolved Critical\nContradiction?"}
    CheckContradiction -->|Yes| VerdictBlocked["Verdict: BLOCKED\nGate: Resolve critical contradictions"]
    CheckContradiction -->|No| CheckFloor{"Any dimension < 40%?"}
    
    CheckFloor -->|Yes| VerdictFloor["Verdict: RESEARCH_MORE\nGate: Every dimension must reach >= 40%"]
    CheckFloor -->|No| CheckTotal{"Total Score < 60%?"}
    
    CheckTotal -->|Yes| VerdictScore["Verdict: RESEARCH_MORE\nGate: Overall score below 60% threshold"]
    CheckTotal -->|No| CheckObserved{"hasObservedEvidence\nis true?"}
    
    CheckObserved -->|No| VerdictTest["Verdict: READY_TO_TEST\nGate: Observed behavioral evidence required"]
    CheckObserved -->|Yes| VerdictApproval["Verdict: VALIDATED_PENDING_APPROVAL\nGate: Human approval required for handoff"]
```

---

### 3.3 Experiment Lifecycle & State Machine

Experiments test specific hypotheses against measurable targets with immutable provenance:

```mermaid
stateDiagram-v2
    [*] --> draft
    [*] --> recommended: Auto-suggested by Judge / Designer

    draft --> running: Founder Launches
    recommended --> running: Founder Launches

    running --> paused: Test Suspended
    paused --> running: Test Resumed

    running --> needs_review: Target Sample / Date Reached
    running --> complete: Manual Early Completion
    needs_review --> complete: Founder Reviews & Approves

    state complete {
        [*] --> ImmutableEvidenceGenerated
        note right of ImmutableEvidenceGenerated: Outcome & interpretation are frozen.\nEvidence links become permanent.
    }
```

---

### 3.4 Project Lifecycle Stages & Branching

Projects progress through 9 well-defined lifecycle stages:

```
Idea ──► Research ──► Validation ──► Demand Testing ──► Building ──► Launch ──► Growth/Learning
  │          │             │                 │
  └──────────┴─────────────┴─────────────────┴──────► Repositioning (Pivot) ──► Archived
```

When market research or experiment results invalidate a core hypothesis, founders create a **Branch** (`Branch.java`). The branch inherits the evidence ledger while enabling isolated testing of:
- A new Ideal Customer Profile (ICP)
- An adjusted value proposition or pricing model
- A different acquisition channel

When a branch succeeds, the founder **promotes** the branch to become the main project baseline, preserving the full audit trail.

---

## 4. Control Plane & Autonomous Multi-Agent Validation Board

### 4.1 Multi-Agent DAG Pipeline

The Validation Board (`ValidationBoardService.java`) coordinates a 10-role multi-agent investigation and adversarial debate structured as a Directed Acyclic Graph (DAG):

```mermaid
flowchart TD
    subgraph Phase1["Phase 1: Specialized Investigation (Parallel Execution)"]
        T1["problem_investigator"]
        T2["icp_investigator"]
        T3["market_investigator"]
        T4["competitive_investigator"]
        T5["distribution_investigator"]
        T6["economics_investigator"]
    end

    subgraph Phase2["Phase 2: Adversarial Debate"]
        T7["prosecutor\n(Synthesizes Flaws, Risks & Contradictions)"]
        T8["defender\n(Rebuts Prosecutor, Mounts Defense)"]
    end

    subgraph Phase3["Phase 3: Adjudication"]
        T9["judge\n(Weighs Claims, Issues Legal-grade Verdict)"]
    end

    subgraph Phase4["Phase 4: Experiment Design"]
        T10["experiment_designer\n(Generates Targeted Validation Experiments)"]
    end

    T1 & T2 & T3 & T4 & T5 & T6 --> T7
    T7 --> T8
    T8 --> T9
    T9 --> T10
```

---

### 4.2 Worker Lease Management & Resiliency

To prevent stalled pipelines in distributed environments:
- Tasks are leased for 10 minutes (`leaseUntil = now + 10m`).
- Workers (`ValidationBoardWorker.java`) use atomic CAS updates (`claimIfQueued`) to claim tasks.
- If a worker crashes, the `LeaseReclaimer` invokes `recoverExpiredLeases()`:
  - If `attemptCount < maxAttempts` (default 3), the task is requeued.
  - If retry limits are exceeded, the task and run fail gracefully with actionable error logs.

---

### 4.3 Evidence Provenance & Cryptographic Artifacts

Every completed agent task produces a `RunArtifact`:
- `contentJson`: The structured JSON payload containing claims, evidence items, arguments, and experiments.
- `contentHash`: Cryptographic SHA-256 digest of the output, guaranteeing data immutability.
- `provenanceJson`: Records the agent role, model identifier, and token consumption (`inputTokens`, `outputTokens`, `latencyMs`).

---

## 5. Demand Validation & Experimentation Subsystems

### 5.1 Nine Business Category Strategies

Anlyzr supports 9 tailored validation archetypes with distinct default experiments, metrics, and channels:

| Category | Primary Test Method | Key Signal Metric | Default Call-to-Action |
| :--- | :--- | :--- | :--- |
| **B2B SaaS** | Cold Email Outreach & Discovery Interviews | Positive Reply Rate & Interview Booking | "Schedule 15-min Discovery Call" |
| **B2B Service / Agency** | LinkedIn Outreach & Diagnostic Audits | Audit Request Rate & Proposal Acceptance | "Request Free Workflow Audit" |
| **B2C Mobile / Web App** | Pre-launch Waitlist & Social Ads | Cost Per Waitlist Signup (CPA) | "Join Early Access Waitlist" |
| **Marketplace** | Dual-Sided Concierge Matching | Supply-Side Listing Commitments | "List Your Space / Service" |
| **Local Business** | Geofenced Promo & Phone Inquiries | Inbound Calls & Coupon Redemptions | "Claim Opening Offer" |
| **E-Commerce / D2C** | Crowdfunding / Smoke Test Pre-order | Pre-order Conversion Rate | "Pre-order with 30% Discount" |
| **Developer Tool** | Open Source Waitlist & CLI Alpha | GitHub Stars / Repo Clone / CLI Installs | "Request CLI Early Access" |
| **Creator Product** | Audience Polls & Content Smoke Test | Paid Presale / Gumroad Clicks | "Reserve Founder Edition" |
| **Platform / API** | Design Partner Outreach & Sandbox Tokens | Developer Signups & API Key Requests | "Request Sandbox API Keys" |

---

### 5.2 Public Validation Pages & Hosted Landings

- Hosted at `/v/:slug` via `PublicValidationPage.tsx`.
- Serves lightweight, public-safe DTOs (`PublicValidationPageDto`) completely decoupled from private project details.
- Features:
  - Dynamic value proposition display
  - Interactive product mockups & feature teasers
  - Waitlist capture form with rate-limiting and honeypot validation
  - Submissions are recorded directly in `PublicCtaSubmissionRepository` and linked to the project's behavioral evidence ledger.

---

### 5.3 Custom Domains & Reverse-Proxy Routing

Anlyzr allows founders to attach white-label custom domains (e.g., `validate.mycoolidea.com`) to their validation landing pages:

```mermaid
sequenceDiagram
    autonumber
    actor Visitor as Public Visitor
    participant DNS as Public DNS
    participant Proxy as HostDomainRoutingFilter
    participant DB as CustomDomainRepository
    participant Controller as PublicCustomDomainController

    Visitor->>DNS: Resolves validate.mycoolidea.com -> Anlyzr Server
    Visitor->>Proxy: GET / (Host: validate.mycoolidea.com)
    Proxy->>DB: findByDomainAndVerificationStatus("validate.mycoolidea.com", "verified")
    alt Domain Not Verified or Unknown
        Proxy-->>Visitor: 404 / Pass through to Main App
    else Domain Verified
        Proxy->>Controller: Forward to /api/public/custom-domain/{domain}
        Controller->>DB: Fetch associated LandingPage DTO
        Controller-->>Visitor: 200 OK (Render Hosted Landing Page)
    end
```

- **Verification**: `DnsVerificationService.java` checks CNAME or TXT verification records before activating custom routing.

---

### 5.4 Cold Outreach Pipeline & Inbound Webhooks

Designed for B2B validation campaigns:

```mermaid
flowchart LR
    subgraph CampaignPipeline["Outreach Campaign Flow"]
        P1["Prospect Generation\n(ICP Matching)"] --> P2["Personalized Message\nGeneration"]
        P2 --> P3["Founder Review &\nManual Approval"]
        P3 --> P4["CampaignDispatcherService\n(Rate-limited Batching)"]
        P4 --> P5["SMTP / Resend API\n(Outbound Dispatch)"]
    end

    subgraph ReplyPipeline["Inbound Reply Webhook Flow"]
        R1["Prospect Replies to Email"] --> R2["Resend / SendGrid Inbound Parse"]
        R2 -->|POST with Svix HMAC| R3["ResendInboundWebhookController"]
        R3 --> R4["InboundEmailWebhookController\n(Deduplication & Extraction)"]
        R4 --> R5["Extract Intent & Sentiment\n(Interested, Meeting, Unsubscribe)"]
        R5 --> R6["Link to Specific Prospect\n(Reply-to-Prospect Provenance)"]
        R6 --> R7["Log Observed Behavioral Evidence\n& Recompute Project Stage"]
    end
```

- **Safety Invariant**: Outbound emails are never sent automatically without founder review (`approved` status required).
- **Provenance Invariant**: An inbound email mutates strictly the specific prospect matched by message ID/email, preventing cross-tenant or cross-prospect data contamination.

---

## 6. Market Research Engine & Integrations

### 6.1 Tavily Search Integration

- Real-time market data retrieval via `TavilySearchClient.java`.
- Formulates optimized search queries across competitors, market size, customer grievances on forums (Reddit, G2, Hacker News), and pricing benchmarks.
- Extracts clean markdown content, source URLs, publication timestamps, and site authority metrics.

### 6.2 Synthetic vs Observed Source Classification

Anlyzr strictly tags every finding:
- `isSynthetic = true`: Mock research or model hallucinations generated during demo mode or when providers are unreachable.
- `isSynthetic = false`: Grounded search results tied to verifiable HTTP URLs.
- The UI highlights source URLs with explicit badges, ensuring users never confuse AI conjectures with verified market facts.

---

## 7. Model Context Protocol (MCP) Server

Anlyzr implements an MCP Server (`/api/mcp`) supporting JSON-RPC 2.0 over Server-Sent Events (SSE), enabling external agents (such as Claude Desktop, Cursor, or Antigravity) to inspect projects, run validations, and receive real-time streams.

### 7.1 Architecture & Endpoints

- `GET /api/mcp/sse`: Establishes long-lived SSE stream, returning a unique `sessionId`.
- `POST /api/mcp/messages?sessionId=<id>`: Receives JSON-RPC requests, executed via Java 21 Virtual Threads (`Executors.newVirtualThreadPerTaskExecutor()`).

### 7.2 Registered MCP Tools

```mermaid
classDiagram
    class McpToolRegistry {
        +anlyzr_inspect_project(projectId)
        +anlyzr_validate_hypothesis(projectId, hypothesisId, provider)
        +anlyzr_run_board_critique(projectId)
        +anlyzr_stream_analysis(projectId)
        +anlyzr_get_verdict(projectId)
        +anlyzr_create_idea(name, originalIdea, targetCustomer, businessCategory)
        +anlyzr_branch_pivot(projectId, name, reason, changedTargetCustomer, changedValueProposition)
        +anlyzr_export_build_spec(projectId, format, force)
    }
```

- **Security & Scopes**: Controlled by `McpApiToken.java`:
  - `mcp:read`: Required for inspection, metrics, and verdicts.
  - `mcp:write`: Required for idea creation, launching board runs, and branching/pivoting.

---

## 8. Billing, Entitlements & Stripe Integration

Subscription tiers govern project quotas, AI validation credits, and custom domain allowances:

| Tier | Price (Monthly / Annual) | Active Projects | Monthly Board Credits | Custom Domains | Features |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Free** | \$0 | 1 | 3 | 0 | Basic hypothesis decomposition, manual evidence logging. |
| **Builder** | \$29 / \$290 | 3 | 25 | 1 | Market research engine, landing page generation, waitlist capture. |
| **Pro** | \$79 / \$790 | 10 | 100 | 5 | Multi-agent validation board, outreach dispatcher, webhooks. |
| **Team** | \$199 / \$1990 | Unlimited | 500 | Unlimited | MCP Server access, priority workers, exportable build briefs. |

- **Integration**:
  - `StripeClient.java` creates Stripe Checkout and Customer Portal sessions.
  - `SubscriptionController.java` validates webhook signatures via HMAC-SHA256.
  - In demo mode, `MockStripeClient.java` simulates instant upgrades and portal redirects without network requests.

---

## 9. Frontend Architecture & UI System

### 9.1 Apple Light Silver & VisionOS Design System

The frontend is styled in accordance with `DESIGN.md`:
- **Canvas (`--bg`)**: Crisp silver aluminum `#eef2f9` with subtle multi-node chromatic mesh glows.
- **Surfaces (`--surface`)**: Translucent frosted glass (`rgba(255, 255, 255, 0.78)`) with `backdrop-filter: blur(24px) saturate(200%)`.
- **Typography**: San Francisco (`-apple-system`, `SF Pro Display`, `SF Pro Text`) with optical tracking and tabular numeric alignment for metrics.
- **Interactions**: Fluid micro-animations, Apple-style segmented tab controls, and high-visibility status pills.

### 9.2 Feature Views & Navigation Layout

The UI is organized into structured feature views under `src/features/`:

```
src/features/
├── workspace/      # WorkspaceHomeView: Portfolio overview & stats
├── projects/       # ProjectsListView, ProjectOverviewView, ProjectSettingsModal
├── board/          # ValidationBoardView: 10-agent DAG telemetry & debate transcript
├── research/       # ResearchView: Market research query runner & source viewer
├── evidence/       # EvidenceLedgerView: 7-dimension table & corroboration links
├── validation/     # ValidationView: Outreach campaigns & hosted landing generator
├── branches/       # BranchesView: Strategic pivots & lineage tree
├── diagnosis/      # DiagnosisView: 5-pillar friction & readiness gap analysis
├── dossier/        # ValidationDossierView: Production build specification export
├── settings/       # SettingsView: Integrations (Tavily, Resend, Stripe, MCP)
└── public/         # PublicLandingPage, PublicValidationPage, Mockup Simulators
```

---

## 10. Deployment & Infrastructure

### 10.1 Quick Start (Local Docker Stack)

1. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
2. Generate secure credentials:
   - `JWT_SECRET`: Random 256-bit hexadecimal or Base64 string (minimum 32 bytes).
   - `POSTGRES_PASSWORD`: Strong database password.
3. Build and run:
   ```bash
   docker compose up --build
   ```
4. Access services:
   - **Frontend UI**: `http://localhost:5173`
   - **Backend API**: `http://localhost:8080`
   - **Health Check**: `http://localhost:8080/actuator/health`

### 10.2 Continuous Integration & Verification

The project enforces strict automated quality gates:
```bash
# Frontend Verification
npm run typecheck
npm run lint
npm test
npm run build

# Backend Verification
cd backend
mvn verify
```
All tests pass in both standalone environments and integrated CI runs.

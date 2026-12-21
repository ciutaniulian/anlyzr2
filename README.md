# Anlyzr

**A business-validation control plane and operating system for founders, developers, and product teams.**

Anlyzr turns uncertain startup and product ideas into explicit, falsifiable hypotheses, stress-tests them with an adversarial multi-agent validation board, launches live smoke-test landing pages and outreach experiments, and enforces a **deterministic, evidence-gated verdict** before any production code is scaffolded.

> **Core Loop:** `Hypothesis -> Evidence -> Experiment -> Result -> Decision -> Branch/Pivot`

---

## Why Anlyzr?

Most AI tools generate optimistic business plans or let builders jump straight into coding on unverified assumptions. Anlyzr treats idea validation as a disciplined engineering workflow:

- **Evidence Over Instinct:** Every evidence item carries explicit provenance (`candidate`, `sourced`, `corroborated`, `observed`). Synthetic AI critiques can *never* unlock a `BUILD` verdict — only real-world behavioral signals (landing-page CTA conversions, outreach replies, interviews, or payments) do.
- **Deterministic Verdict Gate:** AI supplies research and adversarial critiques, but scoring and release gates are deterministic. A human must approve any versioned implementation handoff.
- **90-Second Validation Loop:** Start from the web UI or directly from your IDE/AI agent via the **Model Context Protocol (MCP)** — decompose an idea, run a fast 3-role triad critique, and publish a live smoke-test page at `/v/{slug}` in seconds.
- **Auditable Pivot Lineage:** When assumptions fail, Anlyzr branches a new positioning/ICP iteration (`Branch / Pivot`) while preserving full historical context and learning provenance.

---

## How It Works (Validation Loop)

```mermaid
flowchart LR
    A["1. Idea &amp; ICP"] --> B["2. Falsifiable Hypotheses<br/>(Problem, Differentiation, WTP, Channel)"]
    B --> C["3. Validation Board<br/>quick_triad (3 roles) or full_board (10 roles)"]
    C --> D["4. Real-World Experiments<br/>Smoke Test (/v/{slug}) &amp; Outreach"]
    D --> E["5. Observed Evidence Pulse<br/>Visitors, CTA Conversions, Replies"]
    E --> F{"6. Deterministic Verdict"}
    F -- "Observed evidence meets threshold" --> G["BUILD<br/>Export Build Spec"]
    F -- "Needs more signal" --> H["TEST_MORE"]
    F -- "Assumptions invalidated" --> I["PIVOT<br/>Branch New Positioning"]
    F -- "Hold / Abandon" --> J["PAUSE / STOP"]
    H --> D
    I --> B
```

---

## System Architecture

Anlyzr is a full-stack application with a React 19 SPA frontend, a Spring Boot 3.5 control-plane backend, PostgreSQL 16 persistence with Flyway migrations, asynchronous multi-agent workers, an integrated MCP server, and an AWS cloud deployment (`eu-central-1`).

![Anlyzr System & AWS Cloud Architecture](docs/images/system-architecture.svg)

### AWS &amp; Cloud Services Used

| Icon | Service | Role in Anlyzr |
| :---: | :--- | :--- |
| <img src="docs/images/icons/aws-bedrock.svg" width="24" height="24" alt="Amazon Bedrock" /> | **Amazon Bedrock** | Converse API (`eu.amazon.nova-lite-v1:0`, `eu.amazon.nova-micro-v1:0`) for board critiques &amp; research |
| <img src="docs/images/icons/aws-ec2.svg" width="24" height="24" alt="Amazon EC2" /> | **Amazon EC2 (ARM64)** | `t4g.small` compute host running Docker Compose &amp; Spring Boot control plane |
| <img src="docs/images/icons/aws-ecr.svg" width="24" height="24" alt="Amazon ECR" /> | **Amazon ECR** | Immutable container image registry (`:test-v2` / release tags) |
| <img src="docs/images/icons/aws-sqs.svg" width="24" height="24" alt="Amazon SQS" /> | **Amazon SQS** | Asynchronous validation-board task queue &amp; dead-letter handling (`infra/board-queue.yml`) |
| <img src="docs/images/icons/aws-s3.svg" width="24" height="24" alt="Amazon S3" /> | **Amazon S3** | PostgreSQL backups &amp; deployment artifact bundles |
| <img src="docs/images/icons/aws-ssm.svg" width="24" height="24" alt="AWS SSM" /> | **AWS Systems Manager (SSM)** | Session Manager private access tunnel &amp; Parameter Store secrets |
| <img src="docs/images/icons/aws-cloudwatch.svg" width="24" height="24" alt="Amazon CloudWatch" /> | **Amazon CloudWatch** | Log groups, operational metrics, dashboards &amp; alarms |
| <img src="docs/images/icons/aws-elb.svg" width="24" height="24" alt="AWS ELB / ALB" /> | **AWS ELB / ALB** | Application Load Balancer listener rules &amp; custom domain TLS certificates |
| <img src="docs/images/icons/aws-cloudformation.svg" width="24" height="24" alt="AWS CloudFormation" /> | **AWS CloudFormation &amp; Budgets** | Infrastructure-as-Code templates (`infra/`) &amp; SNS cost/health alerts |

---

## Key Functionalities

### 1. Project Lifecycle & Branching (`Workspace -> Project -> Branch`)
- Manage business concepts across explicit lifecycle stages: **Idea**, **Research**, **Validation**, **Demand Testing**, **Building**, **Launch**, **Growth/Learning**, **Repositioning**, and **Archived**.
- Create isolated positioning/ICP branches when pivoting without overwriting earlier hypotheses or evidence.
- Export validated, evidence-backed specifications (`anlyzr_export_build_spec`) in Markdown or JSON once a project earns a `BUILD` verdict.

### 2. Multi-Agent Validation Board (`/boards`)
A durable, asynchronous control plane that stress-tests your business idea from multiple adversarial perspectives:

```mermaid
flowchart LR
    Input["Idea + Target Customer + Hypotheses"] --> Mode{"Board Mode"}
    Mode -- "quick_triad (~90s)" --> Triad["Customer Skeptic<br/>Prosecutor<br/>Chief Strategist"]
    Mode -- "full_board (10-Role DAG)" --> Investigators["Parallel Investigators<br/>(Market, Customer, Channel, Tech, Finance)"]
    Investigators --> Courtroom["Adversarial Trial<br/>Prosecutor vs. Defender"]
    Courtroom --> Judge["Chief Strategist / Judge<br/>Verdict &amp; Recommended Experiments"]
    Triad --> Output["Structured Critiques,<br/>Objections &amp; Next Experiments"]
    Judge --> Output
```

- **`quick_triad`**: Fast 3-role adversarial critique (`customer_skeptic`, `prosecutor`, `chief_strategist`) designed to surface fatal flaws in under 90 seconds.
- **`full_board`**: Deep 10-role courtroom-style review with bounded rounds (1, 3, or 5 rounds), worker lease recovery, and durable state persisted in PostgreSQL.

### 3. Live Smoke Tests & Custom Domains (`/v/{slug}`)
- **One-Call Landing Pages:** Publish hosted validation landing pages linked directly to a running experiment (`anlyzr_launch_smoke_test`).
- **Custom Domains:** Connect custom domains via `CNAME` verification and host-based reverse-proxy routing.
- **Real-Time Telemetry:** Track unique visitors, CTA form submissions, and conversion rates to measure real behavioral demand.

### 4. Market Research & 7-Dimension Evidence Ledger
- **Multi-Stage Research Engine:** Queries AWS Bedrock / OpenAI and Tavily web search with graceful fallback so external search failures never break the workflow.
- **Strict Provenance:** Distinguishes `synthetic` AI findings from `observed` real-world evidence (`candidate`, `sourced`, `corroborated`, `observed`).
- **Diagnosis & Dossier:** Dedicated **SWOT Diagnosis** (`/diagnosis`) with evidence linking and optimistic concurrency control, plus a consolidated **Validation Dossier** (`/dossier`).

### 5. Cold Outreach & Demand Testing
- **Campaign Dispatch:** Structured outbound email campaigns with suppression lists, rate reservations, and explicit retry controls for confirmed-unsent deliveries.
- **Privacy-First Tracking:** Opt-in open and click tracking using signed opaque HMAC tokens — zero recipient PII is written to audit logs.

### 6. Model Context Protocol (MCP) & IDE Plugin
Anlyzr includes a built-in MCP server (`plugins/anlyzr` & `scripts/anlyzr-mcp.ts`) so AI agents can run the 90-second validation loop directly from your IDE:

- **Zero-Friction Browser Device Auth:** Invoking any tool opens `/mcp-auth?code=XXXX-XXXX` in the browser and saves a scoped, hashed, revocable `anlyzr_...` token to `~/.anlyzr/credentials.json` (`0600`).
- **Core MCP Tools:**
  - `anlyzr_auth_status` — Verify authentication or trigger browser device login
  - `anlyzr_create_idea` — Decompose a concept into falsifiable hypotheses
  - `anlyzr_validate_hypothesis` — Run `quick_triad` or `full_board` critique
  - `anlyzr_get_board_run` — Inspect role arguments, prosecutor objections, and next steps
  - `anlyzr_launch_smoke_test` — Publish a live `/v/{slug}` page and linked experiment
  - `anlyzr_check_experiment_pulse` — Monitor visitors, CTA conversions, replies, and `BUILD` readiness
  - `anlyzr_get_verdict` — Retrieve certainty score and verdict (`BUILD`, `PIVOT`, `TEST_MORE`, `PAUSE`, `STOP`)
  - `anlyzr_inspect_project` — Inspect full project metrics and hypothesis states
  - `anlyzr_branch_pivot` — Create a versioned pivot branch
  - `anlyzr_export_build_spec` — Export an evidence-backed implementation brief

### 7. Team Roles, Audit & Billing
- **Fine-Grained RBAC:** `Owner`, `Admin`, `Member`, and `Viewer` roles enforced across REST endpoints and MCP tools.
- **Mutation Audit Trail:** Records bounded, structured audit events for critical project changes, board starts, and campaign dispatches without logging secrets or PII.
- **Stripe Subscriptions:** Integrated checkout, webhooks, and plan entitlements (with mock billing available for local development).

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, TypeScript 5.8, Vite 7, Tailwind CSS, Lucide Icons |
| **Backend** | Java 21, Spring Boot 3.5, Spring Security (JWT + MCP Tokens), Spring Data JPA |
| **Database** | PostgreSQL 16, Flyway Migrations |
| **AI & Search** | AWS Bedrock (Nova Lite / Nova Micro), OpenAI, Tavily Search API |
| **Integrations** | Stripe (Billing), Resend / SMTP (Outreach), AWS SQS (Optional Board Queue) |
| **Testing & QA** | Vitest, React Testing Library, Playwright (E2E), JUnit 5, Testcontainers, Maven |
| **Infrastructure** | Docker, Docker Compose, Nginx, AWS CloudFormation (EC2 ARM64 / ECR / S3) |

---

## Repository Structure

```text
anlyzr2/
├── src/                        # React 19 + TypeScript frontend
│   ├── app/                    # App shell, routing, auth guards
│   ├── domain/                 # Core domain types, certainty & validation strategies
│   ├── features/               # Feature views (board, branches, diagnosis, dossier, evidence, projects, public, settings, validation)
│   └── services/               # Dual-mode HTTP & demo/mock service adapters
├── backend/                    # Spring Boot 3.5 API & control plane
│   ├── src/main/java/dev/anlyzr/
│   │   ├── api/                # REST controllers (auth, projects, teams, subscriptions, public)
│   │   ├── controlplane/       # Multi-agent validation board DAG & Bedrock provider
│   │   ├── domain/             # JPA entities & repositories
│   │   ├── mcp/                # MCP server, tool registry, device auth & audit
│   │   ├── research/           # MarketResearchEngine (Bedrock / Tavily / fallback)
│   │   └── security/           # JWT, MCP token auth & host-domain routing
│   └── src/main/resources/db/migration/  # Flyway SQL migrations
├── plugins/anlyzr/             # Antigravity IDE plugin & MCP configuration
├── scripts/                    # MCP CLI bridge, staging preflight & graph update scripts
├── docs/                       # Architecture, local staging, DB recovery & AWS deployment guides
├── infra/                      # CloudFormation & AWS deployment templates
└── docker-compose.yml          # Local full-stack Docker Compose setup
```

---

## Quick Start (Run Locally)

### Prerequisites
- Docker & Docker Compose
- *(Optional for local dev without Docker)* Node.js 22+, Java 21+, Maven, PostgreSQL 16

### 1. Configure Environment
Copy `.env.example` to `.env` and set distinct random values for `POSTGRES_PASSWORD` and `JWT_SECRET` (minimum 32 bytes):

```bash
cp .env.example .env
```

### 2. Start the Stack
```bash
docker compose up --build
```

Docker Compose starts PostgreSQL 16, waits for backend health, and launches the Nginx-served React frontend:
- **Web App:** `http://localhost:5173`
- **Backend Health:** `http://localhost:8080/actuator/health`

### 3. Local Staging (Optional Sandbox Providers)
To test locally with sandbox Stripe billing and real provider adapters:

```bash
npm run staging:init
npm run staging:check
npm run staging:up
```

### 4. Demo Mode (Frontend Only)
To explore the UI with in-memory sample data without running the backend:

```bash
VITE_APP_MODE=demo npm run dev
```

---

## Verification & Testing

Run the full quality suite across frontend and backend:

```bash
# Frontend checks
npm run typecheck
npm run lint
npm test
npm run build

# Backend checks (from backend/)
mvn verify
```

---

## Documentation

- [System Design & Architecture](docs/SYSTEM_DESIGN_AND_ARCHITECTURE.md)
- [Anlyzr MCP Plugin Guide](plugins/anlyzr/README.md)
- [Local Staging Guide](docs/LOCAL_STAGING.md)
- [Local Database Recovery](docs/DATABASE_RECOVERY.md)
- [Private AWS Deployment Guide](docs/AWS_PRIVATE_TEST_GUIDE.md)
- [Release Readiness Checklist](docs/RELEASE_READINESS.md)

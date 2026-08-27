# Minimum Backend Requirements for Analyzr MVP

The frontend architecture in Analyzr (`anlyzr2`) has been modularized, typed, and validated with synthetic mock services (`src/services/mock/*` & `src/services/contracts.ts`).

The frontend interfaces are locked and ready for backend implementation. Below is the minimum backend required to make the MVP real.

---

## 1. Authentication & Workspace Persistence
- **Auth System**: User login/registration & session token issuance.
- **Project Persistence**: Persistent storage for `BusinessProject` entities (Idea, Market, Customer, Competitors, Risks, Economics, Hypotheses, Verdict).
- `GET /api/projects` — List workspace projects.
- `GET /api/projects/:id` — Load single project details.
- `POST /api/projects` — Create project from `ProjectDraft` (`{ idea, targetCustomer }`).
- `PUT /api/projects/:id` — Update project stage or verdict state (`BUILD`, `TEST MORE`, `PIVOT`, `STOP`).

---

## 2. AI Research & Web Search Retrieval
- **AI Research Pipeline**: LLM synthesis pipeline for initial market structure, customer pains, competitor positioning, and risk identification.
- `POST /api/projects/:id/research` — Trigger AI market research run and update project confidence score.

---

## 3. Evidence Provenance Ledger
- **Evidence Ledger**: DB tables for `Claims`, `Sources`, and `EvidenceItems`.
- Track evidence status (`synthetic`, `inferred`, `discovered`, `verified`, `contradictory`, `stale`, `user_supplied`).
- `GET /api/projects/:id/evidence` — Fetch evidence ledger.
- `POST /api/projects/:id/evidence` — Add user or system evidence item linked to claim and source URL.

---

## 4. Validation & Outreach Services (B2B)
- **ICP & Prospect Discovery**: Generate candidate prospect companies and contacts based on target customer criteria.
- `GET /api/projects/:id/prospects` — Fetch prospect matrix.
- **Batch Campaign & Email Sending**: Batch outreach email approval and outbound email transmission (e.g. Resend / SendGrid API).
- `POST /api/projects/:id/campaigns/:id/approve` — Transmit approved validation outreach batch.
- **Reply Ingestion & Classification**: Webhook listener for incoming email replies, classifying reply sentiment (positive, price concern, interview accepted, pilot interest).

---

## 5. Validation Landing Pages & Analytics (B2C)
- **Hosted Validation Pages**: Render public landing pages at `/v/:slug` based on `ValidationLandingPage` variant data (headline, subheadline, value prop, CTA).
- **Waitlist & Metric Tracking**: Ingest visitor pageviews and CTA button clicks (`Visitors -> CTA Clicks -> Waitlist Signups`).

---

## 6. Subscriptions & Usage Gating
- **Tier & Credit Management**: Track tier (`free`, `builder`, `pro`, `team`) and credit consumption.
- `GET /api/subscription` — Fetch current user plan and remaining credits.
- `POST /api/subscription/checkout` — Stripe checkout integration for tier upgrades.


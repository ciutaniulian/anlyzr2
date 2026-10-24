# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Developers, students, freelancers, solo founders, small-business owners, operators, agencies, startup teams, and product builders who need to validate business ideas before investing development time.

## Product Purpose

Anlyzr is a business validation and iteration operating system. It helps builders turn uncertain business ideas into explicit hypotheses, gather evidence, run validation experiments, interpret results, and make structured decisions (build, test more, pivot, pause, or stop).

## Positioning

Structured, hypothesis-driven validation OS powered by a strict loop: `Hypothesis -> Evidence -> Experiment -> Result -> Decision`. Unlike generic dashboards, chatbots, or business-plan generators, Anlyzr tracks lifecycle stage, decision provenance, and branch hypotheses to eliminate blind building.

## Operating Context

Web application for managing business projects across their lifecycle (Idea, Research, Validation, Demand Testing, Building, Launch, Growth/Learning, Repositioning, Archived). Involves project hierarchies (Workspace -> Business Project -> Branch) with evidence logs, experiment tracking, and decision recording.

## Capabilities and Constraints

- **Frontend**: React 19 + Vite TypeScript with typed domain contracts and route-backed navigation.
- **Backend**: Spring Boot API with persistent project workflows, authentication, billing, research, outreach, and public validation endpoints. Local development can use explicit demo services; production integrations require deployment credentials and verification.
- **Evidence provenance**: Seeded and simulated research is synthetic. External findings require real source URLs and must remain distinguishable from user-supplied and verified evidence.
- **Team roles — IMPLEMENTED / VERIFIED_LOCAL**: Workspaces have fine-grained team roles: Owner, Admin, Member, and Viewer. The Owner manages billing, subscription, workspace deletion, and member roles. Admins manage invites and project settings. Members collaborate on research, experiments, outreach, and SWOT. Viewers have read-only access without edit, dispatch, or research capabilities. API endpoints and MCP tools enforce role boundaries.
- **SWOT — IMPLEMENTED / VERIFIED_LOCAL**: Dedicated SWOT analysis available within project diagnosis (`/diagnosis`), featuring structured strengths, weaknesses, opportunities, and threats. Supports linking evidence items to SWOT points with cross-project isolation, optimistic concurrency locking via version numbers, markdown export, and comprehensive MCP tool support (`get_swot`, `update_swot`).
- **Mutation audit — IMPLEMENTED / VERIFIED_LOCAL**: Critical project changes, campaign dispatch, board/autonomous starts, and manual board submissions record bounded structured events in the mutation transaction. Manual and worker provenance are distinct. Audit records omit credentials, private content, and recipient addresses; deployed retention and operational review remain external release gates.
- **Outreach open/click tracking — IMPLEMENTED / VERIFIED_LOCAL**: Privacy-first open and click tracking with signed opaque HMAC tokens. Zero recipient PII is recorded in audit logs. Tracking is opt-in per campaign. Settings reports tracking status accurately and respects provider boundaries.
- **Explicit outreach retry — IMPLEMENTED / VERIFIED_LOCAL**: Provider-confirmed unsent deliveries (`confirmed_not_sent`) can be explicitly requeued within configured attempt limits. Unknown outcomes require reconciliation first. Retries reuse approved-content/recipient validation, rate reservations, and transactional dispatch; concurrent or stale requests are rejected.

## Brand Commitments

- Name: Anlyzr
- Tone: Professional, structured, evidence-oriented, clean, and empowering.

## Evidence on Hand

- Synthetically generated domain fixtures, mock projects, research evidence, and branch iterations in `src/domain` and `src/services`.

## Product Principles

1. **Evidence Over Instinct**: Every major business pivot or decision must be grounded in logged evidence and experiment results.
2. **Decisive Loops**: Guide the user toward explicit verdicts (build, test more, pivot, pause, stop) rather than open-ended analysis paralysis.
3. **Transparent Provenance**: Always distinguish synthetic/mock data from verified real-world findings.
4. **Scannability & Speed**: Provide immediate clarity on project stage, branch differences, and hypothesis status.

## Accessibility & Inclusion

- Accessible contrast ratios, full keyboard navigation, ARIA landmarks, and clean semantics compliant with modern Web Content Accessibility Guidelines.

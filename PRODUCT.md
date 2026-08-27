# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Developers, students, freelancers, solo founders, small-business owners, operators, agencies, startup teams, and product builders who need to validate business ideas before investing development time.

## Product Purpose

Analyzr is a business validation and iteration operating system. It helps builders turn uncertain business ideas into explicit hypotheses, gather evidence, run validation experiments, interpret results, and make structured decisions (build, test more, pivot, pause, or stop).

## Positioning

Structured, hypothesis-driven validation OS powered by a strict loop: `Hypothesis -> Evidence -> Experiment -> Result -> Decision`. Unlike generic dashboards, chatbots, or business-plan generators, Analyzr tracks lifecycle stage, decision provenance, and branch hypotheses to eliminate blind building.

## Operating Context

Web application for managing business projects across their lifecycle (Idea, Research, Validation, Demand Testing, Building, Launch, Growth/Learning, Repositioning, Archived). Involves project hierarchies (Workspace -> Business Project -> Branch) with evidence logs, experiment tracking, SWOT analysis, and decision recording.

## Capabilities and Constraints

- **Frontend Scope**: Pure React 19 + Vite TypeScript implementation with typed domain contracts, route-backed navigation, and realistic mock state/services.
- **Backend Absence**: No active Spring Boot backend, DB, external APIs (OpenAI, Tavily, Stripe), or email services are currently connected.
- **Mock Truth**: All seeded research, prospects, and evidence are synthetic; UI clearly demarcates synthetic data from verified external research.

## Brand Commitments

- Name: Analyzr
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

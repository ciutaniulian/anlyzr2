# Analyzr Product Definition

Analyzr is a business validation and iteration operating system. It helps builders turn uncertain business ideas into explicit hypotheses, gather evidence, run validation experiments, interpret results, and decide whether to build, test more, pivot, pause, or stop.

The product is not a chatbot, CRM, generic dashboard, business-plan generator, or backend integration layer. Its durable loop is:

```text
Hypothesis -> Evidence -> Experiment -> Result -> Decision
```

## Users

Analyzr supports developers, students, freelancers, solo founders, small-business owners, operators, agencies, startup teams, and product builders who need to avoid spending weeks building an idea before testing whether it deserves to exist.

## Product Hierarchy

- Workspace: one user-owned workspace with projects, settings, subscription, shared evidence, activity, and command/search.
- Business Project: one business idea across its lifecycle, including original idea, target customer, hypothesis, stage, research, evidence, experiments, branches, marketing iterations, diagnosis, decisions, and history.
- Branch: a changed hypothesis or positioning path that preserves its parent, changed assumptions, evidence, experiments, and verdict.

## Lifecycle

Projects move through Idea, Research, Validation, Demand Testing, Building, Launch, Growth/Learning, Repositioning, and Archived. Stage transitions are visible but not gamified.

## Frontend Scope

This repository currently implements the frontend foundation only. It includes typed domain contracts, route-backed navigation, realistic mock services, mock state transitions, and synthetic scenarios for product flow testing.

No Spring Boot, authentication, database, Tavily, OpenAI, Stripe, email sending, prospect search, landing-page hosting, queues, or external analytics are implemented.

## Mock Truth

All seeded projects, evidence, prospects, replies, source excerpts, billing states, and analytics are synthetic unless explicitly marked otherwise. The UI must never present mock content as verified research.

## Readiness Bar

The frontend is intended to be stable enough for backend implementation to begin against its contracts, while still expecting further feature-depth work before production launch.

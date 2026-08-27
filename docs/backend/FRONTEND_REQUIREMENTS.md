# Backend Requirements For The Frontend

The frontend is ready for backend contracts in these areas:

## Core APIs

- Workspace: get current workspace, settings, activity.
- Projects: list, get, create, update, archive, stage transition.
- Research jobs: start research, stream status, return market/customer/competitor/economic/risk outputs.
- Evidence: list claims, create/update claims, attach evidence, attach sources, verify source, mark stale/contradictory.
- Experiments: create, update status, record metrics, attach generated evidence.
- Validation router: classify business category and return recommended validation strategy.
- Branches: create branch, compare branches, promote branch, archive branch.

## Demand Validation

- ICP generation.
- Prospect discovery and enrichment.
- Contact discovery with verification state.
- Campaign strategy generation.
- Batch approval.
- Email sending and suppression/exclusion handling.
- Reply ingestion and classification.
- Reply-to-evidence conversion.

## B2C Validation

- Landing page generation.
- Hosted validation page publishing.
- Waitlist/signup collection.
- Survey, content, ad, preorder, and community experiment metrics.

## Diagnosis

- Analytics imports for visitors, signups, demos, trials, conversions, revenue, churn, CAC, engagement, and retention.
- Diagnosis generation for ICP, problem urgency, positioning, pricing, offer, channel, landing page, activation, retention, and competition.
- Marketing iteration creation and experiment launch.

## Platform

- Authentication and permissions.
- Persistence.
- Team/workspace membership.
- Subscription and usage limits.
- Observability for async jobs and external integrations.

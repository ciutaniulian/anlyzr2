---
type: "query"
date: "2026-08-31T13:55:34.293317+00:00"
question: "Cum sunt definite subscription tiers si limitele pentru agent workflows?"
contributor: "graphify"
outcome: "useful"
source_nodes: ["SubscriptionTier", "Subscription", "entitlements.ts", "AutonomousValidationGoal"]
---

# Q: Cum sunt definite subscription tiers si limitele pentru agent workflows?

## Answer

Expanded through SubscriptionTier, Subscription, creditsRemaining, entitlements, feature gates, autonomous validation, projects, campaigns, and landing pages. The frontend defines free, builder, pro, and team tiers plus feature entitlements, but autonomous runs are not metered, maxIterations is cosmetic, and backend enforcement/reservation/settlement of credits is absent. A durable usage ledger and per-run resource budgets are required independently of commercial subscription packaging.

## Outcome

- Signal: useful

## Source Nodes

- SubscriptionTier
- Subscription
- entitlements.ts
- AutonomousValidationGoal
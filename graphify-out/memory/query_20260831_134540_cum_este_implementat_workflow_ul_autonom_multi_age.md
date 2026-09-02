---
type: "query"
date: "2026-08-31T13:45:40.603709+00:00"
question: "Cum este implementat workflow-ul autonom multi-agent si ce lipseste?"
contributor: "graphify"
outcome: "useful"
source_nodes: ["AutonomousValidationRun", "StartAutonomousValidationPayload", "projectService.ts"]
---

# Q: Cum este implementat workflow-ul autonom multi-agent si ce lipseste?

## Answer

Expanded through AutonomousValidationRun, research, stress_test, decision, orchestration, approval, budget, retries, and provenance. The repository defines the stages and UI/domain records, but startAutonomousValidation currently completes a deterministic frontend mock immediately, creates a mock branch, and records mock_unverified evidence. The HTTP contract exists, while the UI explicitly says backend workflow support does not yet exist. A real job orchestrator, agent task records, retries, budgets, approvals, provenance, and provider adapters remain to be built.

## Outcome

- Signal: useful

## Source Nodes

- AutonomousValidationRun
- StartAutonomousValidationPayload
- projectService.ts
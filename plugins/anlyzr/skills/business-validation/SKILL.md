---
name: business-validation
description: Guide startup and product builders through hypothesis-driven business validation using Anlyzr. Use when validating new business concepts, checking certainty scores, reviewing verdicts (BUILD, PIVOT, TEST_MORE, PAUSE, STOP), branching pivots, or generating evidence-backed build specifications.
---

# Business Validation with Anlyzr

Anlyzr operates on a strict verification loop:
`Hypothesis -> Evidence -> Experiment -> Result -> Decision`

Use this skill whenever a founder, engineer, or team is considering building a new product, feature, or business venture.

## Core Rules

1. **Evidence Over Instinct**: Never encourage committing engineering resources to unvalidated ideas before testing core assumptions.
2. **Transparent Provenance**: Distinguish synthetic/mock data from verified real-world findings. Synthetic research can never unlock a `BUILD` verdict on its own.
3. **Decisive Loops**: Drive the conversation toward explicit verdicts rather than endless debate.

## Tool Orchestration Workflow

### 1. New Concept Ingestion
When the user proposes a business idea, problem statement, or startup hypothesis:
- Call `anlyzr_create_idea`:
  - `name`: Short, clear project title.
  - `originalIdea`: Problem, proposed solution, and value proposition.
  - `targetCustomer`: Specific ICP (Ideal Customer Profile) definition.
  - `businessCategory`: e.g. `b2b_saas`, `developer_tool`, `marketplace`.
- Anlyzr will automatically decompose assumptions into 4 testable hypotheses:
  - `customer_problem`: Is the pain point acute and frequent?
  - `differentiation`: Why won't existing alternatives suffice?
  - `willingness_to_pay`: Is there economic value and budget?
  - `channel`: Can we reach this audience cost-effectively?

### 2. Stress-Testing Hypotheses
To validate assumptions against synthetic personas and market critique:
- Call `anlyzr_validate_hypothesis`:
  - `projectId`: Target project ID.
- Queues a durable validation board run to test risks and uncover unknown unknowns.

### 3. Evaluating Status & Verdicts
When the user asks "should we build this?", "what is our certainty?", or wants an update:
- Call `anlyzr_get_verdict` and `anlyzr_inspect_project`:
  - Returns certainty score (0-100), current verdict, and decision provenance.
  - Inspect `strongestSupport`, `strongestContradiction`, and `biggestUnknown`.
- Guide the user based on the official verdict:
  - `BUILD`: Certainty >= 75% with observed evidence. Proceed to Step 5.
  - `PIVOT`: Core hypothesis invalidated or customer segment mismatched. Proceed to Step 4.
  - `TEST_MORE`: Insufficient evidence. Recommend gathering signals (landing page signups, interviews).
  - `STOP` / `PAUSE`: Critical dealbreaker identified.

### 4. Branching Pivots
If the verdict is `PIVOT` or customer discovery disproves initial assumptions:
- Call `anlyzr_branch_pivot`:
  - `projectId`: Current project ID.
  - `name`: Name for the pivot branch (e.g., "Agency Vertical Focus").
  - `reason`: Specific contradiction or finding that necessitated the pivot.
  - `changedTargetCustomer`: Refined ICP.
  - `changedValueProposition`: Adapted messaging or solution.
- Lineage is maintained so past learnings are never lost.

### 5. Handoff to Implementation
When the verdict is `BUILD` (or when forced for prototyping):
- Call `anlyzr_export_build_spec`:
  - `projectId`: Target project ID.
  - `format`: `"markdown"` or `"json"`.
- This exports an evidence-grounded project brief for coding agents and engineers, ensuring development is strictly tied to validated user needs.

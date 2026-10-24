# Project: Anlyzr End-to-End UX Audit, Interaction Consolidation & Design Token Fidelity

## Architecture
- **Top-of-Funnel & Authentication**:
  - `src/app/routes.ts`: Maps `/` cleanly to `PublicLandingPage` for unauthenticated visitors so the core hypothesis loop is the first experience builders encounter.
  - `src/app/App.tsx`: Routes `/` to landing, handles unauthenticated `/onboarding` without 401 traps, harmonizes CTA destinations, and guarantees symmetric `localStorage` + `sessionStorage` recovery for idea drafts.
  - `src/features/public/PublicLandingPage.tsx` & components: Restores `<ValidationMethodsSection id="methods">`, converts static text spans into interactive links, and aligns with `DESIGN.md` Apple Light Silver tokens.
  - `src/features/auth/AuthView.tsx` & `src/features/onboarding/OnboardingView.tsx`: Elevates auth and onboarding dialogs with VisionOS frosted glass (`rgba(255, 255, 255, 0.72); backdrop-filter: blur(20px)`), hairline borders, and Apple pill CTA buttons.
- **Decision Ergonomics & Project Overview**:
  - `src/features/projects/ProjectOverviewView.tsx`: Merges the dual-card hero (Stepper vs Next Best Action) and the detached STOP/PIVOT milestone banner into a single unified **Executive Decision Hero** with ≤3 prioritized actions complying with Miller's law. Preserves all verbatim test strings.
  - In-hero STOP/PIVOT framing computes and highlights preserved founder capital and engineering runway (~$50k / 6+ months) with a 1-click "Spawn Pivot Branch" trigger.
  - `src/components/ui/CommandPalette.tsx`: Consolidates and reorders navigation items into contiguous groups, eliminating the duplicate "Navigation" category header.
  - `tabular-nums`: Applied across `ProjectOverviewView.tsx`, `ConfidenceExplainer.tsx`, `ProjectsListView.tsx`, `ProjectPage.tsx`, and `DecisionLoopRail.tsx`.
- **Validation Board & Evidence Workflow Drawer Unification**:
  - `src/features/validation/components/ValidationStudioDrawer.tsx`: Token refinement with VisionOS frosted glass, hairline borders, pill buttons, viewport width `tabular-nums`, and live synchronized preview.
  - `src/features/evidence/components/EvidenceAddDrawer.tsx` (and `EvidenceLedgerView.tsx`): Replaces unchunked 11-field modal with a unified slide-over drawer structured into 3 progressive fieldsets:
    1. *Core Observation* (Hypothesis linkage, observation text, finding category)
    2. *Provenance & Citation* (Source URL, title, date, verified external indicator)
    3. *Confidence Weighting* (Credibility score, impact weight, sentiment polarity)
  - `src/features/board/ValidationBoardView.tsx`: Refined courtroom deliberation outcome banner with direct 1-click pivot branch creation, protected runway calculation, and `tabular-nums` on scores and confidence metrics.
- **Design System Token Fidelity & Build Integrity**:
  - Canonical token alignment per `DESIGN.md`: VisionOS frosted glass panels, Apple Silver canvas, SF Pro typography, tabular numbers on all dynamic metrics, 0 linter errors, 0 detector warnings, 100% tests passing.

---

## Feature Inventory
| # | Feature | Description | Milestone | Source |
|---|---------|-------------|-----------|--------|
| F1 | Public Root Route (`/`) Resolution | Resolves domain root `/` to `PublicLandingPage` for unauthenticated visitors | M1 | Survey 11_1 |
| F2 | CTA Harmonization & `/onboarding` 401 Trap Elimination | Removes auth trap on onboarding, harmonizes CTA destinations, and wires draft transfer | M1 | Survey 11_1 |
| F3 | Dual-Storage Draft Persistence | Synchronizes `localStorage` and `sessionStorage` in `HeroIdeaTeaser`, `App.tsx`, and `OnboardingView` | M1 | Survey 11_1 |
| F4 | Public Landing Polish & Dead-End Elimination | Restores `ValidationMethodsSection` `#methods` anchor, converts static text to interactive links | M1 | Survey 11_1 |
| F5 | Top-of-Funnel Design Token Alignment | Applies VisionOS frosted glass and Apple pill buttons to `AuthView`, `OnboardingView`, and `landingCinematic.css` | M1 | Survey 11_1 |
| F6 | Unified Executive Decision Hero | Merges dual-card hero into a single Executive Decision Hero with ≤3 prioritized actions (Miller's law) | M2 | Survey 11_2 |
| F7 | In-Hero STOP/PIVOT Founder Runway Reframing | Embeds capital preserved (~$50k / 6+ mo) and 1-click pivot branching directly in Decision Hero | M2 | Survey 11_2 |
| F8 | Command Palette Header Deduplication | Groups navigation items contiguously in `CommandPalette.tsx`, updating test assertion | M2 | Survey 11_2 |
| F9 | Overview & Rail Tabular Numerals | Enforces `tabular-nums` across dynamic counters in `ProjectOverviewView`, `ConfidenceExplainer`, `ProjectsListView`, `DecisionLoopRail` | M2 | Survey 11_2 |
| F10 | Validation Studio Drawer Token Refinement | Aligns `ValidationStudioDrawer` with VisionOS glass, hairline borders, and viewport `tabular-nums` | M3 | Survey 11_3 |
| F11 | Add Evidence Progressive Slide-Over Drawer | Replaces unchunked 11-field modal with 3 progressive fieldsets in a slide-over drawer | M3 | Survey 11_3 |
| F12 | Courtroom STOP/PIVOT Runway & 1-Click Pivot | Courtroom banner computes preserved founder runway with 1-click pivot branching | M3 | Survey 11_3 |
| F13 | Validation & Evidence Tabular Numerals | Enforces `tabular-nums` on scores, confidence levels, and deliberation metrics | M3 | Survey 11_3 |
| F14 | Fluid Spring Micro-Interactions & GPU Transforms | Eliminates layout animations, enforces GPU composited transforms across interactive panels | M4 | Survey R4 |
| F15 | Zero Impeccable Detector Violations | Clean AST detector run (`node .agents/skills/impeccable/scripts/detect.mjs --json src/`) | M4 | Survey R4 |
| F16 | Full Regression & Build Verification | Clean typecheck, clean lint, 100% test pass rate, clean production bundle build | M5 | Survey R5 |

---

## Milestones
| # | Name | Scope | Dependencies | Status |
|---|------|-------|-------------|--------|
| M1 | Top-of-Funnel & Onboarding Streamlining | F1, F2, F3, F4, F5: Root route resolution, onboarding trap elimination, dual-storage draft persistence, landing polish, VisionOS auth/onboarding | none | IN_PROGRESS |
| M2 | Decision Ergonomics & Project Overview Consolidation | F6, F7, F8, F9: Executive Decision Hero (≤3 actions), STOP/PIVOT runway reframing, Command Palette deduplication, tabular numerals | none | PLANNED |
| M3 | Validation Board & Evidence Workflow Drawer Unification | F10, F11, F12, F13: Validation Studio drawer refinement, Add Evidence 3-fieldset slide-over drawer, Courtroom pivot branching, tabular numerals | none | PLANNED |
| M4 | Design System Token Alignment & Fluid Motion | F14, F15: Apple Silver & VisionOS tokens across all surfaces, GPU transforms, zero Impeccable detector violations | M1, M2, M3 | PLANNED |
| M5 | Full Automated Verification & Victory Audit | F16: Complete Vitest suite (351+ tests), typecheck, lint, build, multi-agent gate verification | M1, M2, M3, M4 | PLANNED |

---

## Code Layout & Write Boundaries
- **Milestone M1**:
  - `src/app/routes.ts`
  - `src/app/App.tsx`
  - `src/features/public/PublicLandingPage.tsx`
  - `src/features/public/components/PublicFooter.tsx`
  - `src/features/public/components/HeroIdeaTeaser.tsx`
  - `src/features/public/components/landingCinematic.css`
  - `src/features/auth/AuthView.tsx`
  - `src/features/onboarding/OnboardingView.tsx`
- **Milestone M2**:
  - `src/features/projects/ProjectOverviewView.tsx`
  - `src/components/ui/CommandPalette.tsx`
  - `src/app/App.challengerR1.test.tsx`
  - `src/features/projects/ConfidenceExplainer.tsx`
  - `src/features/projects/ProjectsListView.tsx`
  - `src/features/projects/ProjectPage.tsx`
  - `src/features/projects/DecisionLoopRail.tsx`
- **Milestone M3**:
  - `src/features/validation/components/ValidationStudioDrawer.tsx`
  - `src/features/evidence/components/AddEvidenceModal.tsx` / `EvidenceAddDrawer.tsx`
  - `src/features/evidence/EvidenceLedgerView.tsx`
  - `src/features/board/ValidationBoardView.tsx`
  - `src/features/validation/ValidationView.tsx`

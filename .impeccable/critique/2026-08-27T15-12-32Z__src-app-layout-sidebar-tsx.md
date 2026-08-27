---
target: src/app/layout/Sidebar.tsx
total_score: 25
max_score: 40
na_heuristics: 
p0_count: 0
p1_count: 2
timestamp: 2026-08-27T15-12-32Z
slug: src-app-layout-sidebar-tsx
---
#### Design Health Score

| # | Heuristic | Score | Key Issue |
|---|-----------|-------|-----------|
| 1 | Visibility of System Status | 3 | Clear active route highlighting & credit bar, but missing sidebar collapse state indicator |
| 2 | Match System / Real World | 3 | Good domain terminology ("Business Scenarios", "Evidence Ledger") |
| 3 | User Control and Freedom | 2 | No collapse/expand sidebar toggle on desktop |
| 4 | Consistency and Standards | 2 | Over 30 ad-hoc inline styles, mixed font sizes (10–13px) & icon sizes (14–16px) |
| 5 | Error Prevention | 3 | Clear navigation targets and visual boundaries |
| 6 | Recognition Rather Than Recall | 3 | Lucide icons paired with text labels |
| 7 | Flexibility and Efficiency | 2 | Ctrl+K badge shown on search, but no sidebar keyboard shortcuts |
| 8 | Aesthetic and Minimalist Design | 2 | High visual density with 3 competing bordered sections and dense lists |
| 9 | Error Recovery | 3 | Standard router fallback navigation |
| 10 | Help and Documentation | 2 | No tooltips or contextual guidance for complex domain items |
| **Total** | | **25/40** | **Acceptable** |

#### Design Specificity Verdict

**LLM assessment**: The Sidebar component (`src/app/layout/Sidebar.tsx`) provides functional navigation for the Analyzr OS application, including project switching, active project context tools, recent scenarios, and credit usage indicators. However, its visual execution suffers from structural clutter and inconsistent typography. The component relies heavily on inline CSS overrides rather than cohesive CSS design tokens, creating uneven padding, fragmented divider lines, and varied icon dimensions.

**Deterministic scan**: Detector scan executed via `detect.mjs` returned 0 static rule violations (`[]`).

**Visual overlays**: Local static analysis completed. No user-visible browser overlay attached for this run.

#### Overall Impression

The Sidebar is functional and rich in features, but visually dense and noisy. The navigation panel mixes global workspace links with deep contextual project links without clear visual separation, creating high cognitive load. Refactoring inline CSS into structured class rules and introducing collapsible sections would dramatically elevate its craft level.

#### What's Working

1. **Rich Context Awareness**: Dynamically switches sidebar navigation items based on whether an active project is selected.
2. **Clear Entitlement Visibility**: The plan credit usage meter at the bottom gives immediate feedback on remaining credits.
3. **Recognizable Domain Terms**: Clear domain-specific naming ("Validation Suite", "Hypothesis Branches", "Evidence Ledger").

#### Priority Issues

- **[P1] Inconsistent Layout & Ad-hoc Styling**: Over 30 inline `style={{ ... }}` objects override global CSS, introducing inconsistent font sizes (10px, 11px, 12px, 13px) and varied icon sizes (14px, 15px, 16px).
  - *Why it matters*: Undermines visual harmony and makes the UI feel unpolished and fragmented.
  - *Fix*: Extract inline styles into clean CSS variables and classes in `globals.css`.
  - *Suggested command*: `$impeccable layout`

- **[P1] High Cognitive Load & Dense Clutter**: 12+ navigation items and 3 separate bordered sections compete for visual attention simultaneously.
  - *Why it matters*: Users experience decision fatigue trying to scan main workspace tools vs. project-specific suites.
  - *Fix*: Group links with collapsible headers and introduce visual contrast between primary and secondary navigation.
  - *Suggested command*: `$impeccable distill`

- **[P2] Anti-pattern IIFE Render Logic**: The contextual project suite uses an inline IIFE (`{(() => { ... })()}`) inside the JSX layout tree.
  - *Why it matters*: Reduces code readability, component maintainability, and React rendering optimization.
  - *Fix*: Move active project target resolution outside JSX into helper variables.
  - *Suggested command*: `$impeccable harden`

- **[P2] Accessibility & Keyboard Shortcuts**: Icon-only quick actions rely on `title` attribute instead of accessible `aria-label`, and sidebar lacks keyboard shortcut navigation.
  - *Why it matters*: Screen readers and keyboard-only users experience sub-optimal accessibility.
  - *Fix*: Add `aria-label` attributes and implement keyboard shortcuts for sidebar navigation.
  - *Suggested command*: `$impeccable audit`

#### Persona Red Flags

- **Alex (Power User)**: Cannot collapse sidebar to expand workspace view, and lacks direct keyboard shortcuts for switching between recent scenarios.
- **Jordan (First-Timer)**: Confronted with 12 simultaneous navigation options without tooltips explaining complex terms like "Hypothesis Branches" or "Diagnosis".
- **Sam (Accessibility-Dependent)**: The bottom settings button relies on `title="Settings & Entitlements"` rather than explicit `aria-label`, creating a screen reader barrier.

#### Minor Observations

- Hardcoded fallback values (`creditsRemaining ?? 850`) and hardcoded username ("Ciutan") should pull dynamically from profile state.
- Divider lines (`borderTop: "1px solid var(--line)"`) create multiple horizontal cuts in narrow sidebar width.

#### Questions to Consider

- What if the contextual project suite collapsed when viewing top-level workspace pages?
- Could sidebar sections use subtle hover accordions to reduce visual noise?
- Would a dedicated dark/light contrast accent for the active nav state improve scannability?

---
target: src/features/workspace/WorkspaceHomeView.tsx
total_score: 23
max_score: 40
na_heuristics: 
p0_count: 0
p1_count: 2
timestamp: 2026-08-31T15-23-04Z
slug: src-features-workspace-workspacehomeview-tsx
---
# Impeccable UX Critique: Workspace Homepage (`WorkspaceHomeView.tsx` in `AppShell`)

Method: dual-agent (A: e9ebe038-2f5c-4873-b934-4a9ccdea9d49 · B: 34413d75-83f6-4957-bc07-61485f330061)

## Design Health Score

| # | Heuristic | Score | Key Issue |
|---|-----------|-------|-----------|
| 1 | Visibility of System Status | 2/4 | Auto-matching keywords redirects instantly without explaining why an existing project was opened |
| 2 | Match System / Real World | 3/4 | Lean validation terminology is clear; "Pivot" dropdown option makes little sense when creating a new idea |
| 3 | User Control and Freedom | 2/4 | Suggestion pills execute and navigate immediately on click without letting user edit the prompt |
| 4 | Consistency and Standards | 2/4 | Bypasses `DESIGN.md` primary pill standards (`border-radius: 980px`); heavy inline styling |
| 5 | Error Prevention | 2/4 | No validation checks for empty or single-character prompts; whitespace `Ctrl+Enter` triggers submit |
| 6 | Recognition Rather Than Recall | 3/4 | Suggestion pills lower blank-canvas friction; clear confidence and decision stage badges |
| 7 | Flexibility and Efficiency | 3/4 | `Ctrl+Enter` keyboard submission works well; lacks keyboard arrow navigation across suggestion pills |
| 8 | Aesthetic and Minimalist Design | 3/4 | Beautiful VisionOS glass aesthetic, but redundant `+` buttons compete across header and prompt bar |
| 9 | Help Users Diagnose & Recover | 1/4 | `handleAnalyzePrompt` lacks a `catch` block; async project creation failures reject silently |
| 10 | Help and Documentation | 2/4 | Tooltips explain confidence scores and verdicts; action dropdown modes lack explanatory tooltips |
| **Total** | | **23/40** | **Acceptable** |

## Design Specificity Verdict

**Verdict: Partially Grounded with Token Divergence & Layout Hacks (7.5/10)**

`WorkspaceHomeView.tsx` successfully establishes an engaging Apple-inspired VisionOS glassmorphism tone with its prominent central context window, translucent card surfaces, and San Francisco typography.

- **Design System Alignment**: High visual appeal, but suffers from token drift. Uses hardcoded colors (`rgba(31, 94, 255, 0.08)`), hardcoded border radii (`16px`, `8px`), and negative margin hacks (`margin: "-18px 0 -20px 0"`).
- **Deterministic Scan Output**: `0` CLI anti-patterns flagged across source files.
- **Code Inspection Gaps**: Filter tabs lack `role="tablist"` / `aria-selected`, suggestion pills auto-submit without prompt editing, touch targets drop to 28px-34px, and `onCreateProject` async errors lack exception handling.

## Overall Impression

The restored homepage layout places the central context window front and center ("What business idea are we validating?"), giving builders a clean, focused starting point. Resolving prompt interaction polish, ARIA accessibility, touch target sizing, and error handling will elevate it to production-grade craft.

## What's Working

1. **Inviting Central Context Window**: Frosted glass text area with backdrop blur creates an engaging focal point for starting validation.
2. **Contextual Plain-English Micro-Copy**: Hover tooltips explain confidence scores and decision stage badges inline.
3. **Friction-Free Quick-Start Pills**: 4 instant idea pills give immediate inspiration to first-time users.

## Priority Issues

- **[P1] Auto-Submitting Suggestion Pills & Keyword Hijacking**
  - **Why it matters**: Suggestion pills execute immediately on click without user review, and substring matching silently redirects typed ideas to existing demo projects.
  - **Fix**: Have suggestion pills populate the text area for review before submitting; replace hardcoded substring matching with standard creation.
  - **Suggested command**: `$impeccable harden`

- **[P1] Unhandled Async Errors on Prompt Creation**
  - **Why it matters**: `handleAnalyzePrompt` lacks a `catch` block; network/creation failures reject silently without displaying error toasts.
  - **Fix**: Add a `catch` block surfacing inline error notifications while preserving user input in the text area.
  - **Suggested command**: `$impeccable harden`

- **[P2] Missing ARIA Tab Attributes & Outline Suppression**
  - **Why it matters**: Filter bar controls lack `role="tablist"` and `aria-selected`, and `<textarea>` suppresses focus outlines without focus-visible fallbacks.
  - **Fix**: Add semantic tab list attributes and visible focus indicators for keyboard navigation.
  - **Suggested command**: `$impeccable audit`

- **[P2] Sub-44px Touch Targets across Controls**
  - **Why it matters**: Prompt toolbar buttons (32px), Analyze button (34px), select dropdown (30px), and suggestion pills (28px) fall below Apple's 44x44pt minimum.
  - **Fix**: Increase interactive target padding and hit areas to 44x44pt minimum.
  - **Suggested command**: `$impeccable adapt`

- **[P2] Inline Style Token Drift & Layout Margin Hack**
  - **Why it matters**: Negative margin hack (`-18px 0 -20px 0`) causes edge collisions with `TopStrip`, while inline styles bypass `globals.css` custom properties.
  - **Fix**: Remove negative margin hacks; migrate inline styles to CSS modules/classes using `DESIGN.md` variables.
  - **Suggested command**: `$impeccable layout`

## Persona Red Flags

- ⚡ **Alex (Power User)**: Keyboard shortcut `Ctrl+Enter` for prompt submission is supported but not visually indicated anywhere in the UI.
- 🐣 **Jordan (First-Timer)**: Clicking suggestion pills navigates away immediately without allowing prompt editing; confused by the "Pivot" option when creating a new idea.
- ♿ **Sam (Accessibility)**: Screen reader cannot identify active filter tabs due to missing `role="tablist"` and `aria-selected="true"`.
- 🧪 **Riley (Stress Tester)**: Rapidly clicking suggestion pills during async submission triggers duplicate requests because pills do not set `disabled={isSubmitting}`.
- 📱 **Casey (Distracted Mobile)**: Small touch targets (28px-34px) are difficult to tap accurately one-handed on mobile viewports.

## Minor Observations

- The top connector badge ("Demo integrations") navigates to `/settings`, which is disconnected from starting a business validation flow.
- Tooltips are missing on suggestion pills and action select options.

## Questions to Consider

1. Should suggestion pills pre-fill the text area for editing rather than instantly submitting?
2. Should the action dropdown be simplified to "Validate Idea" and "Market Research", removing "Pivot" for new ideas?
3. Should prompt creation failures display an inline error toast to prevent silent rejection?

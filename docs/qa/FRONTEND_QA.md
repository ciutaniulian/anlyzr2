# Frontend QA

## Automated Gates

- `npm run typecheck`
- `npm run lint` — rejects errors and warnings; includes shared UI components and verification scripts
- `npm run test`
- `npm run e2e`
- `npm run build`

## Unit Coverage

Vitest covers mock and HTTP services, creation failure paths, research/provider state, billing, Team workflows, report sharing, campaign readiness, experiments, branch decisions, and app navigation. Shared-control regressions verify current Escape callbacks, autofocus on closed-to-open modal transitions, focus wrapping/restoration, dropdown option announcements, searchable-menu focus, real Tab access to footer actions, and tooltip descriptions/dismissal.

## Browser Coverage

Playwright covers the first-use route, project navigation, demand validation, batch approval, command palette open/close, and no-horizontal-overflow checks across 1440, 1280, 1024, 768, and 390 widths.

## Manual Visual QA

Screenshots should be captured into `.impeccable/review/` for desktop and mobile. Review the restored blue/pink/green background, mobile drawer, route tabs, evidence ledger, validation workspace, and diagnosis surfaces.

## Latest local verification (2026-10-07)

- Final plain unit run: 314/314 across 69 files.
- Expanded lint: 209 files, 0 errors/warnings, including 27 shared component files and 7 scripts.
- Typecheck and production build passed.
- Demo browser suite: 50/50 across five viewports after footer fix; subsequent scroll correction passed focused checks and actual browser visibility/focus verification.
- Manual scope/evidence: `output/playwright/completion-keyboard-20261007-evidence.md`. Hosted CI and a reviewed frozen release candidate remain unverified.

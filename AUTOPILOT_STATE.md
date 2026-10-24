# AUTOPILOT_STATE.md

# Anlyzr Autonomous Engineering State

STATUS: LOCAL_VERIFIED_REVIEWED — R4 LOCAL ACCEPTANCE COMPLETE; SWOT, OUTREACH TRACKING, EXTENDED ROLES, RETRY VERIFIED GREEN

LAST_UPDATED: 2026-10-20

LOCAL ACCEPTANCE: GPT-6.1 Sol lead accepted immutable r3 after authorized bounded low-agent verification/review. Independent clean frontend 318/318 across 70 files, lint/typecheck/production build, detector zero findings and demo browser 50/50 passed. Backend clean 374/0/0/4 across 74 suites; skips are 3 Docker-only and 1 opt-in relay, separately passed. Native selected checks 54/54 (37 PostgreSQL plus 17 mocked), V41/V42 fixtures, browser/API/SQL, board restart, anonymous report privacy/revocation and actual outreach HTTP409 draft retention passed. Final graph 40,989 nodes/119,041 edges/1,767 communities, with documented extraction limits. r3 ZIP SHA256 `00859aa96a8f642432d49ab22a1591c13af8bbef1e5ac6d2bc74aada9061aab6`; 589 inputs and all 39 required detector files. Exact evidence and remaining gates: `docs/PRODUCT_COMPLETION_TASK_LOG.md`, `output/completion-local-20261013.md`. Old heartbeat remains paused; no commit/push/publish/provider activation.

Remaining: hosted CI (local Node 24 differs from CI Node 22), actual container/Nginx/orchestration acceptance (Docker Linux-engine pipe unavailable), historical production reviews, deployed HTTPS/custom-domain/MCP/ALB/retention, and deferred AWS/live providers. Earlier cold lazy-view timeouts are preserved; unchanged reruns and independent r3 checks passed without relaxed assertions. Old archives remain immutable. Local acceptance is not whole-product or production completion.

DEPLOYMENT SCOPE: The user deferred AWS deployment and live-provider setup on 2026-10-02 ("not now"). Continue local completion work; do not pursue deployment account access or live-provider activation until resumed.

## 2026-10-20 Full Local Feature Completion Milestone (SWOT, Outreach Tracking, Extended Roles, Retry)

- **Dedicated SWOT Analysis (`/diagnosis`)**: Added domain model, repository, service, and controller for SWOT analysis. Features optimistic locking versioning (`version`), cross-project evidence isolation, evidence linking, and Markdown export. Full MCP tool integration (`get_swot`, `update_swot`) with read-only vs read-write token gating.
- **Privacy-First Outreach Tracking**: Built open and click tracking with opaque HMAC-signed tokens (`/t/o/{token}` and `/t/c/{token}`). Zero recipient PII is recorded in tracking logs. Opt-in per campaign. Mock/offline adapters simulate tracking events without external network dependencies.
- **Extended Team Roles & Permissions Matrix**: Expanded workspace roles to Owner, Admin, Member, and Viewer. Full backend API and MCP authorization guards prevent role escalation and enforce permissions. UI dynamically gates controls (research, campaigns, billing, SWOT edits, member invites) according to the user's role.
- **Controlled Delivery Retry**: Verified `confirmed_not_sent` retry flow, ensuring safe requeuing within configured attempt limits with idempotency locks.
- **Mock/Offline Verification Baseline**: All tests run 100% offline using H2 in PostgreSQL mode, mock Stripe billing, Tavily mock, SQS in-memory queues, and console email.
- **Full Test Results**:
  - Frontend: 403/403 passed across 86 test files (`vitest run`).
  - Frontend Lint: 0 errors, 0 warnings (`eslint`).
  - Frontend Typecheck: 0 errors (`tsc -b`).
  - Frontend Build: Production bundle built in 14.9s with 0 errors.
  - Backend: 431 tests run, 416 passed, 0 failures, 0 errors, 15 skipped (native-PG only).

## 2026-10-12 Frozen Candidate Review and Fixes in Progress

- Immutable successor `output/anlyzr-candidate-20261012-r2` contains 576 inputs, SHA256 `2f6b66fb9b523bef7e2aa36789bd67db04c44689504e2ad44fa9e683da51c2df`. Independent before/after hashes matched. Clean offline install, lint, typecheck, build, 314/314 units across 69 files, required detector (zero findings), and 50/50 explicit demo browser checks passed. All 271 backend inputs matched the prior successful 357-test run with four Docker skips; this is source-equivalent evidence, not a new backend run. Node 24 locally differs from CI Node 22. Owned browser services stopped.
- The candidate is NOT ACCEPTED: bounded reviews reproduced refresh JWTs authorizing ordinary API access, a revoked invitation being accepted after a lock wait, generated custom-domain contact email entering a public frozen report, queued outreach sending changed/unapproved message content, and a ledger failure requeuing an already completed board task. Assigned fixes preserve provider/deployment deferral. V41 is reserved for immutable outreach payloads; V42 for narrowly identified generated contact cleanup and affected-share revocation. Verification remains in progress.
- Root reproduced a late HTTP 401 clearing a newer account token, both with an old token and an originally anonymous request. The response now clears only the token captured for that request. Both regressions failed before correction; 21 focused HTTP/MCP checks passed afterward. The frozen r2 archive remains unchanged and does not contain this fix. Aggregate checks and a new frozen candidate are required after all edits.
- AST graph update before these new fixes succeeded with 31,664 nodes, 76,704 edges, and 1,636 communities. A final update after code changes is still required. Hosted CI, actual container acceptance, historical production audits, deployed HTTPS/MCP, and deferred AWS/live-provider gates remain open.

## 2026-10-07 Local Compose Startup Configuration Milestone

- The documented local Compose stack selected `prod` while supplying HTTP CORS origins and no Stripe configuration; production validation rejects that combination. Its example environment file lacked the database/JWT values required by README, and custom PostgreSQL names/users were not propagated to the backend.
- Local Compose now explicitly selects backend `dev` with PostgreSQL driver/dialect and H2 disabled, local board execution, mock Stripe, console email, SQS/inbound webhook disabled. Required separate database/JWT values have no known-secret fallback. Database name/user/password derive from the PostgreSQL settings. Frontend uses actual HTTP services with empty API origin through Nginx. All published ports bind loopback; services have health checks and frontend waits for healthy backend. Production Compose and production startup guards are preserved.
- Actual Compose CLI checks reject missing database password and missing JWT, accept configured values, and verify custom database/user propagation, same-origin build, provider selection, health dependency, and loopback bindings. Evidence: `output/local-compose-config-evidence-20261007.md`. CI includes a configuration check using non-production syntax-check values; hosted execution remains unverified.
- Native verification consumed the resolved backend environment with native topology substitutions and no inherited provider credentials. Fresh PostgreSQL 16.15 applied V1–V40; health/registration/login/project creation passed. Local board completed 10 tasks, 10 artifacts, 17 arguments; a fresh JVM authenticated and returned matching persisted run/latest state. External research capability remained unavailable; explicitly requested synthetic research returned HTTP 200. Default research HTTP503 was not separately exercised here. Evidence: `output/compose-native-20261007/REPORT.md`, redacted configuration/results/logs, JAR digest. Owned JVMs stopped; temporary private configuration/scripts removed; isolated database retained.
- Docker engine inspection still failed with a missing Linux-engine pipe; no restart/install was attempted. Native checks do not prove Docker image contents, DNS, volumes, Nginx/browser runtime, or orchestration health/readiness. Container acceptance, reviewed frozen candidate/hosted CI, and deferred production/provider gates remain open.
- AST-only graph update succeeded with 31,603 nodes, 76,644 edges, 1,617 communities, zero API cost; existing SQL/partial-TSX extraction and generated-source duplication limitations remain. No frontend/backend application source changed; earlier frontend 314 tests and backend 357 tests/four skips remain dated evidence rather than new runs.

## 2026-10-07 Lint Coverage and Shared Keyboard Controls Milestone

- Completion audit found broad lint exclusions for all shared components and scripts. Direct `--no-ignore` inspection reported 115 errors and 3 warnings. Removed those exclusions and obsolete missing-file exclusions; configured actual Node globals with an explicit `globals` dev dependency, removed redundant builtin declarations/unused imports, and separated headline constants for Fast Refresh. `npm run lint` now rejects warnings as well as errors. Final JSON confirms 209 files checked, including 27 shared component files and 7 scripts, with 0 errors/warnings (`output/completion-lint-results-20261007.json`). Earlier lint results prove their configured scope, not these previously excluded files.
- Modal/Drawer keyboard listeners now use current callbacks after rerenders. Modal receives autofocus when opened from a previously closed state. Opening/focus effects retain existing scroll lock and 180/200ms exit delays; focus wrapping/restoration and rerendering passed unit and browser checks. Regression tests were red before the fixes.
- Dropdowns expose active-option announcements and correctly focus the mounted searchable combobox or listbox. A full unit run reproduced two real Tab footer failures (308 passed, 2 failed); fix retains the popup while Tab moves to its native action, supports Shift+Tab return, and dismisses on leaving. Dropdowns without a footer retain Tab dismissal. Tooltip has a native keyboard trigger, descriptions, and Escape dismissal without nested buttons.
- Real browser verification proved app switcher selection and footer navigation. An isolated fixture imports current shared components for long search lists and tooltip behavior because the seeded app has five options and Tooltip currently has no app consumer. Fifteen ArrowDown presses initially put the active option below the visible list with scrollTop 0; the final visibility effect keeps it in view with scrollTop 368 while search focus remains. Filtering/selection/footer/tooltip checks passed. Evidence and red/green screenshots: `output/playwright/completion-keyboard-20261007-evidence.md`. Owned browser/server stopped.
- Final plain `npm test` after every code change passed 314/314 across 69 files; lint, typecheck, and build passed. Full demo browser suite passed 50/50 across five viewports after the footer fix; the subsequent scroll-only correction passed 16 focused control tests and the real browser geometry check. Logs: `output/completion-frontend-final-20261007.log`, `completion-lint-final-20261007.log`, `completion-typecheck-final-20261007.log`, `completion-build-final-20261007.log`, `completion-browser-final-20261007.log`; red footer evidence: `completion-frontend-footer-red-20261007.log`.
- AST-only graph update passed with 31,596 nodes, 76,639 edges, 1,600 communities at zero API cost. Existing SQL-dependency/partial-TSX warnings and generated-source duplicates remain. Backend was unchanged; its 357-test result and native PostgreSQL reset 12/12 remain dated evidence. The earlier 487-file PostgreSQL fullstack snapshot predates these shared-control/config edits and is not an exact-current-source release candidate. Reviewed frozen candidate, hosted CI/container, historical production, deployed HTTPS/MCP/retention, and live providers remain open or deferred.

## 2026-10-07 Email Privacy, Recovery, CI, and Final Local Verification Milestone

- SendGrid REST tracking is explicitly disabled for reset/outreach; SendGrid SMTP tracking filters apply only to its SMTP host. JSON/HTML escaping protects reset payloads. Unsupported/missing-config providers fail closed, explicit non-production console simulates, and bounded exception logging excludes private reset URLs/provider payloads. Token issuance, delivery, and separately guarded audit failures retain generic forgot-password HTTP 200 without exposing account existence.
- Recovered exact-current-backend `clean verify` XML totals: 357 tests, 0 failures/errors, 4 Docker-dependent skips across 67 files. Byte comparisons match `/home/ciuta/anlyzr-review-check/src` to current `backend/src`; executable jar produced. Log: `/home/ciuta/anlyzr-review-check/provider-ci-final-20261007.log`. Fresh native PostgreSQL 16.15 reset suite passed 12/12 (9 reset plus 3 failure HTTP regressions); only those two XML suites counted. Log: `/home/ciuta/anlyzr-audit-pg16-20261005/reset-delivery-pg16-20261007.log`.
- Current root browser suite passed 50/50 across five viewports. High default unit-worker concurrency reproduced initial lazy-page wait failures in different tests; focused 11/11 and bounded two-worker 297/297 comparisons passed. Shared `maxWorkers: 2` retains existing assertions/timeouts; final plain `npm test` passed 297/297 across 68 legitimate files. Lint, typecheck, build passed; config-only lint and typecheck passed after the worker change. Logs: `output/provider-ci-*-final-20261007.log`, `output/frontend-debug-config-20261007.log`.
- CI includes demo browser and managed PostgreSQL 16 browser/API/SQL jobs. Generated-output watch/discovery exclusions prevent demo reload/data loss and copied-test discovery; real browser confirms generated-file stability plus genuine source HMR (`output/playwright/vite-watch-evidence-20261007.md`).
- Refreshed snapshot of 487 source/config/test files matches current hashes, including AuthController and Vite edits. Unchanged harness passed 1/1 Chromium -> API -> native PostgreSQL 16 journey (18.6s) with direct SQL persistence assertions on fresh `current_fullstack_20261007`. Windows-to-WSL database restrictions required an owned WSL JVM and loopback relay with explicit backend reuse; no PostgreSQL network/access config changed. Owned services stopped. Evidence: `output/current-fullstack-20261007-evidence.md` and source manifest. This remains a development-profile local check.
- AST-only graph update succeeded: 31,583 nodes, 76,627 edges, 1,588 communities; zero API cost. Generated source snapshots contribute duplicate graph nodes; authoritative source remains `backend/src` and `src`. Missing SQL dependency and partial TSX warnings remain; semantic labels were not refreshed.
- Deployment/live-provider activation stays deferred. Historical production record reviews, deployed customer HTTPS/two-task MCP/retention, configured provider acceptance, and a reviewed frozen candidate with hosted CI/container verification remain open. The active goal is not complete, and the old PAUSED heartbeat was not resumed.

## 2026-10-05 Outreach Integrity and Status Milestone

- Completion audit reproduced twelve authenticated HTTP/database failures: invalid workflow values and foreign/missing references were accepted, while moving an approved message to review retained stale readiness. Scoped validation now rejects those requests before mutation/audit, and affected campaign buckets are derived from saved messages. Supplied reply references are scoped; unbound replies remain supported.
- The existing Add to campaign UI action lacked backend implementation. It now attaches selected eligible same-project messages and updates readiness without moving messages assigned to another campaign or touching unselected messages. Positive/negative HTTP regressions verify actual campaign IDs and no partial changes on foreign references.
- Outreach Settings no longer invents console/provider settings on status failure. It shows unavailable/retry; explicit demo settings are labeled. The backend reports open/click tracking unsupported/disabled regardless of the legacy flag because no tracking mechanism exists. PRODUCT.md and provider configuration document that limitation.
- Final isolated backend `mvn -q clean verify` passed 346 tests, 0 failures/errors, 4 skips; evidence `/home/ciuta/anlyzr-review-check/outreach-milestone-full.log`. Fresh native PostgreSQL 16.15 database `anlyzr_outreach_20261005` applied migrations through V40 and passed 22/22 targeted integration checks; evidence `/home/ciuta/anlyzr-audit-pg16-20261005/outreach-pg16.log`. Full frontend passed 297/297, full lint, typecheck, and production build; logs `output/outreach-*.log`.
- GPT-6.1 Sol medium debugging and low UI/manual-testing subagents used relevant skills. A bounded real Chromium production-services component harness verified HTTP503 unavailable/no invented settings -> Retry -> authoritative SMTP12/hr and unsupported tracking; browser responses were mocked. Evidence `output/playwright/outreach-status-evidence.txt` and screenshots. Owned browser/server stopped. Earlier 50/50 browser suite remains dated evidence; it was not rerun for this component change. Deployment, live providers, historical production reviews, and frozen release-candidate/container gates remain open.
- Final graph refresh passed with 23,242 nodes, 47,967 edges, and 1,414 communities. The existing missing SQL dependency and partial TSX extraction warnings remain; no API-cost semantic refresh was run.

## 2026-10-05 Critical Mutation Audit Milestone

- Extended the existing structured audit service to project update/archive/restore, hypotheses/evidence links, experiments/results, branches/promotion, prospect/message/campaign changes, reply ingestion/synthesis, landing metrics, marketing iterations, ICP/category, and metrics. Records contain bounded event codes and identifiers, excluding private content, credentials, and recipient addresses. Public conversions and authenticated provider replies have no invented human actor.
- Board/autonomous starts and campaign dispatch now audit the authenticated actor in the mutation transaction. Idempotent board replay produces no duplicate event. Manual task claims/completions identify the actual user in events/artifacts and write bounded audit rows; workers retain worker/null provenance through a separate internal completion entry.
- Reply synthesis performs its provider call outside the database transaction, then saves the result with its audit record. A forced audit failure rolls back the result; cached replay adds no duplicate audit. Tests cover denied access, privacy, actor attribution, and queue/artifact rollback.
- Final isolated backend `mvn -q clean verify` passed 330 tests, 0 failures/errors, 4 skips; evidence `/home/ciuta/anlyzr-review-check/audit-milestone-full.log`. An initial full-suite run exposed a new test sharing a database with cached worker contexts; the private H2 default now honors the native PostgreSQL datasource override. The corrected full suite passed. Six integration checks also passed on isolated PostgreSQL 16.15 database `anlyzr_audit_20261005`; evidence `/home/ciuta/anlyzr-audit-pg16-20261005/audit-pg16.log`.
- GPT-6.1 Sol medium debugging delegation used relevant skills for board/dispatch/provenance work. Final graph update passed with 23,182 nodes, 47,632 edges, and 1,379 communities. SQL extraction remains unavailable and the existing partial TSX warning remains. Frontend code was unchanged during this milestone; its earlier 295-test and 50-browser-test results remain dated evidence. Deployment, live providers, historical production review, and frozen release-candidate/container gates remain deferred or unverified.

## 2026-10-05 Research, Landing, Delivery Review, and Navigation Milestone

- Research Settings and ResearchView use the same authenticated `/api/research/status` capability check. Configured credentials are not advertised as verified connectivity; unavailable checks offer refresh and synthetic research. Run errors are visible and retryable. Progress no longer invents timed stages, and completion reports actual added evidence rather than a fabricated +100% increase. The obsolete browser Tavily implementation and key access were removed; legacy selection fails clearly without fetching or reading storage.
- Revert to Draft now calls the dedicated unpublish action. Landing updates persist bullets, trust elements, disclaimer, and success criteria; omission preserves values and empty arrays clear them. Create/update/publish/unpublish record minimal transactional audit events. A separate two-owner HTTP regression reproduced page-ID reassignment (200 instead of 404); the service now rejects foreign existing IDs and fresh explicit-ID entities persist rather than merge. A database collision check proves another page cannot be overwritten.
- Manual provider review resolves uncertain deliveries to sent or failed under a row lock, exact attempt identity, tenant checks, and a bounded audit record. Simultaneous review yields one success and one conflict; stale worker acknowledgements cannot overwrite the reviewed outcome. Review never sends or retries email. Failed-provider resend is not implemented; ambiguous SMTP acceptance has no exactly-once guarantee.
- Mobile navigation contains keyboard focus, makes covered content inert, supports Escape, restores the open button, and reuses scroll locking. A real browser caught the switcher's inherited hidden visibility during its CSS transition; focus now chooses a visible control. The 390px check traversed 45 Tabs, closed/restored focus, and confirmed 1280px navigation availability. Evidence: `output/playwright/mobile-navigation-finish.txt` and screenshot. Earlier local browser evidence covers protected return routes, external-research failure/synthetic recovery, and anonymous publish/unpublish.
- Added safe database backup/restore scripts and `docs/DATABASE_RECOVERY.md`. Native PostgreSQL 16.15 round-trip verifies data, Unicode, a view, identity sequence, owner-only archive permissions, archive preservation, and refusal of overwrite, existing restore targets, and invalid archives. Evidence: `/home/ciuta/anlyzr-recovery-check-wdop1lk_/report.txt`; its isolated cluster was stopped. Compose execution remains unverified because Docker Desktop cannot start.
- Final backend `mvn -q verify` passed 323 tests, 0 failures/errors, 4 skips in `/home/ciuta/anlyzr-review-check`. Nine targeted checks passed on fresh native PostgreSQL 16.15 database `anlyzr_workflows_20261005`, including ownership, landing persistence/audit, delivery concurrency, and research status. Full frontend passed 295/295 after deleting obsolete browser-provider tests and adding regressions; the final visibility correction passed its focused test, browser check, typecheck/build, and lint afterward. The 50-test browser suite passed all five screen sizes after correcting one stale board wording assertion. Full lint passed; final production build passed.
- Subagents used requested low/manual and medium/debugging models with relevant skills, then hit usage limits. Root completed their unfinished edits and verification. Final graph refresh after code edits contains 20,241 nodes, 38,105 edges, and 1,325 communities; missing SQL extraction and the existing partial TSX warning remain. Owned browser servers were stopped. Critical project mutation audit coverage beyond landing lifecycle was still open at this milestone and was completed in the later audit milestone above. SWOT is explicitly NOT_IMPLEMENTED / NEEDS_PRODUCT_DECISION in PRODUCT.md; owner/member Team roles are documented. Production gates remain open.

## 2026-10-02 Auth, Campaign, MCP, and Team Follow-up Milestone

- Password reset now locks the hashed token row before consuming it. A simultaneous two-request regression was red before the fix; the nine-test auth suite passed on H2 and native PostgreSQL 16.15 (`anlyzr_auth_race_20261002`).
- Campaign delivery UI distinguishes sending and uncertain deliveries, preserves provider-review warnings, and suppresses reapproval of dispatched/terminal campaigns. Terminal mixed batches now finish as failed or complete; duplicate dispatch with no new queue entries preserves the aggregate outcome. Manual delivery refresh also refreshes the project, while initial per-campaign reads do not. Six UI checks and fourteen dispatcher checks passed; the duplicate-dispatch assertion was red before its fix.
- Report publication and revocation now record bounded operational audit events in the mutation transaction, excluding tokens and memo content. The share integration check passed on H2 and PostgreSQL 16.15.
- MCP health/capabilities require an authenticated read scope and check relay storage readiness. Settings advertises Active only after a valid authenticated handshake, honors configured API URLs, and keeps demo relay status unverified. Four focused backend checks, nineteen frontend checks, and a real HTTP scoped-token integration method passed. Typecheck, owned-file lint, and production build passed.
- The isolated H2/mock billing/console email Team browser follow-up passed shared editing, owner removal and denied access, invitation decline, and member leave and denied access. Evidence and screenshots are under `output/playwright/team-finish-*`; owned test services were stopped and console invitation tokens redacted.
- SSE completion lost authentication during async dispatch, producing broken chunked transport and committed-response security errors. A real HTTP regression was red before the fix. Spring's request-only security context repository now preserves authentication for completion without login sessions or a dispatcher authorization bypass. All thirteen MCP integration checks passed, retaining denied, revoked, scope, and ownership boundaries.
- Final full backend `mvn -q verify` passed 319 tests with 0 failures/errors and 4 skipped in `/home/ciuta/anlyzr-review-check`; its log has zero committed-response errors. The first frontend run passed 297/298 with one obsolete demo-Active expectation; that expectation was corrected and the final full rerun passed 298/298. Typecheck, focused lint, and production build passed. Graph refreshed to 17,172 nodes and 32,010 edges; SQL extraction is unavailable and `LandingPageContextModal.tsx` has a partial parser warning.
- Local Docker Desktop startup failed through its CLI and application launch: backend initialization cannot remove its `dockerInference` IPC endpoint. No engine became available, so container `nginx -t` and Docker-only tests remain unverified. AWS CLI is not installed here; the deployment account/environment was requested, and remote secrets have not been inspected. The heartbeat prompt now uses the requested GPT-6.1 Sol low/manual and medium/debugging models; its existing PAUSED schedule state was preserved. No production gate is closed by these local checks.

## 2026-10-02 Report Sharing and Truthful Memo Milestone

- Owner-created external report links expose a fixed allowlisted memo without authentication. They expire after seven days, can be revoked, and disappear on project deletion. Only hashes of random tokens are persisted. V40 uses time zone aware timestamps. Members cannot publish or revoke links; the UI explains what will be shared and that demo links are local to one browser.
- Canned board conclusions, unsupported cryptographic-audit claims, and the exploratory-to-stop narrative were removed. Saved completed board summaries are rendered when available. Public report/landing routes skip private project and subscription fetches. Sidebar names truncate correctly and the closed mobile drawer is hidden.
- Final frontend: 285/285 tests with two workers, typecheck, focused lint, and build passed. Full backend: 308 tests, 0 failures/errors, 4 skipped before the final V40 timestamp adjustment. The corrected share test passed on PostgreSQL 16.15 and proved UTC/Bucharest expiry equality. A connected H2 browser verified owner publish, anonymous read-only access, frozen content after private edits, and revocation. Mobile/desktop sidebar clicks passed at 929px/1280px. Initial frontend timing failures and the stale experiment expectation were resolved; the final stable run is green.
- Remaining work is the production historical-record audits, deployed AWS/customer HTTPS/two-task MCP gates, configured Stripe/search/email/LLM exercise, and frozen release-candidate CI/container verification in `docs/RELEASE_READINESS.md`. These local results do not establish production readiness.
- Graphify refreshed successfully after all source changes: 17,140 nodes, 31,903 edges, and 1,270 matching community signatures. Repeated Windows signature writes required a local installed-tool workaround at `C:/Users/ciuta/AppData/Roaming/uv/tools/graphifyy/Lib/site-packages/graphify/watch.py:1827`, reusing graphify's atomic JSON writer. Original tool and graph backups plus an injected-failure regression check are in `C:/Users/ciuta/AppData/Local/Temp/anlyzr2-graphify-debug-rlsre4mg`. A tool upgrade may replace this workaround; the exact OS cause remains unproven.

## 2026-10-02 Saved Board Results, Delivery History, and Experiment Provenance Milestone

- Completed autonomous runs now expose persisted judge and experiment-design conclusions in the project overview. Revisiting outreach loads stored delivery history and shows a retry message if retrieval fails. Reviewed experiments must use the result-recording path to complete so source and evidence are created; the status-only endpoint and mock reject completion.
- The backend full suite passed in an isolated WSL checkout: 307 tests, 0 failures/errors, 4 skipped. Frontend 283/283 tests, typecheck, lint, and build passed before the final overview wording and mock guard; focused checks and typecheck passed afterward. External release gates and dossier report sharing remain open.


## 2026-10-01 Multi-Seat Team Completion and Deployment Configuration Milestone

- Team members can create projects directly in a joined owner's active Team workspace. Creation uses the owner's entitlement and daily credits; missing, downgraded, or revoked membership cannot create there. The project API returns its workspace owner, and the Projects list identifies shared projects and offers a workspace choice. Personal creation remains the default.
- Invitees can decline an invitation with their email-bound token, and members can leave a workspace. Both actions persist, remove the corresponding access, and record operational audit events. Flyway V39 permits the declined invitation state. A previously promoted branch can no longer be promoted again to overwrite its original supporting experiment/evidence pair.
- Production Compose now defaults the frontend to its same-origin `/api` proxy; the Copilot RDS template requests PostgreSQL major version 16. These deployment changes have not been exercised in a live environment.
- Final local backend `mvn -q verify` passed 305 tests, 0 failures/errors, 4 skipped. Frontend passed 282/282 tests, typecheck, lint, and production build. PostgreSQL 16.15 applied V39 and passed the 12-test Team integration suite. Graphify was refreshed. Deployed AWS, live provider, customer HTTPS, CI container, and production historical-record gates remain open.

## 2026-10-01 Branch Lifecycle Consistency Milestone

- Direct branch status changes cannot bypass evidence-backed promotion in either backend or mock mode. Testing and rejection statuses used by the UI now work in the backend, and a missing status returns a validation error. Promoted branches retain their evidence references and cannot be edited or changed through the status endpoint. A new promotion pauses the previous promoted direction under a project row lock.
- Historical promotions without V38 evidence references are visibly marked unreviewed. The production audit query and manual reconciliation steps are in `docs/backend-legacy-evidence-audit.md`; no evidence pair is inferred automatically.
- Final backend `mvn -q verify` passed 300 tests, 0 failures/errors, 4 skipped. Frontend passed 277/277 tests, typecheck, lint, and production build. Deployed/live-provider and historical production-record gates remain open.

## 2026-10-01 Branch Promotion Provenance Milestone

- Flyway V38 adds explicit supporting experiment and evidence references to promoted branches. Promotion now requires a completed same-project experiment with an observed outcome and linked nonsynthetic customer evidence. The selected IDs are persisted and returned with the branch; the UI presents eligible records and explains why promotion is unavailable when none exist. The mock adapter enforces the same rule.
- PostgreSQL 16.15 applied V38 successfully. The backend `mvn -q verify` passed 297 tests, 0 failures/errors, 4 skipped. Frontend typecheck, lint, 276/276 tests, and production build passed. The first parallel frontend run had an MCP bridge timeout under load; the isolated rerun and subsequent full frontend run passed.
- The remaining release gates are deployed AWS/two-task MCP, live billing/search/email/LLM providers, customer HTTPS activation, production historical-record review, and CI container verification. Local proof does not establish those external outcomes.

## 2026-10-01 Board Start Concurrency and Evidence Decision Milestone

- PostgreSQL 16 browser journey was rerun with an in-spec SQL assertion against the isolated database and passed 1/1 in 26.4 seconds. The resulting project row matched the browser's idea text.
- The Validation Board now enforces a shared per-workspace start budget at its service boundary, including MCP. An idempotent replay does not spend capacity. Concurrent autonomous starts now serialize on the project row and return one durable run with 10 tasks; queue dispatch follows transaction commit. The concurrency test was red before the fix and green afterward.
- Explicit pivot, pause, and stop decisions and branch promotion now require persisted, nonsynthetic evidence generated by a completed experiment in the same project. Branch creation rejects a parent from another project. Draft pivot creation remains available without invented evidence. Promotion still lacks a direct branch-to-experiment evidence link; same-project evidence is the current gate.
- Final local backend `mvn -q verify` passed 295 tests, 0 failures/errors, 4 skipped. Focused tests were also run in isolated backend copies. Deployed AWS, live providers, customer HTTPS activation, and production historical-record review remain open.

## 2026-10-01 PostgreSQL 16 Journeys, Team Audit, and Expensive-Action Limits

- A browser-to-backend Playwright journey passed against an isolated PostgreSQL 16.15 database; direct SQL confirmed the project row. A separate local-provider Validation Board run completed all 10 tasks, saved 10 artifacts and 17 arguments, and returned the same snapshot after a fresh JVM start. These were isolated local checks, not live-provider or deployed AWS checks.
- Team invitation issue, acceptance, revocation, and member removal now record minimal transactional operational audit events. Focused Team tests passed 7/7, including rollback omission.
- Research requests and board starts/retries now have separate shared per-IP budgets. Research also has a shared per-workspace budget across direct service callers such as MCP; consumed capacity survives a failed outer transaction. Focused limiter/research tests and PostgreSQL 16 research, Team, and two-owner MCP tests passed.
- Final local backend `mvn -q verify` passed 286 tests, 0 failures/errors, 4 skipped. Production credentials, AWS deployment, customer HTTPS activation, and historical production-record review remain release gates.

## 2026-10-01 Operational Audit, Outreach, Domain Lifecycle, and PostgreSQL 16 Milestone

- V36 activates the previously unused structured operational audit table with bounded action/resource/outcome fields. Registration, login outcomes, password resets, project creation/deletion/decisions/research, custom-domain mutations, and billing webhook tier changes now write minimal events. Registration, domain, project, and webhook events share their mutation transaction. MCP token/session/tool audit remains in its dedicated table. No credentials, request bodies, or provider payloads are stored in these events.
- V37 reserves outreach attempts under a project row lock before contacting the provider, enforcing one shared hourly capacity across concurrent campaigns. Provider ambiguity and abandoned workers move deliveries to `uncertain` for review without automatic resend. Queue and stale-claim sweeps are bounded. Reservations use time zone aware timestamps. The dispatcher cannot promise exactly-once SMTP delivery after an ambiguous provider acceptance; operator reconciliation remains necessary.
- Project deletion is blocked while any custom domain is provisioning, verified, or retains certificate/listener/HTTPS evidence. The activation rollback runbook now keeps that evidence until CloudFormation confirms resource removal. Default SMTP host is empty, and production outreach readiness requires an explicit host and credentials.
- Fresh PostgreSQL 16.15 in Ubuntu WSL applied Flyway V1-V37. On that database, 27 targeted tests passed across two-owner MCP relay/shared rate capacity, Team workspaces, billing, concurrent outreach, and operational audit. The retained report is under `/home/ciuta/anlyzr-pg16-validation/target/surefire-reports` in WSL. The final local H2 backend `mvn -q verify` passed 282 tests, 0 failures/errors, 4 skipped. Frontend code was unchanged; its 274/274 test, typecheck, lint, and build baseline remains from 2026-09-30.
- Remaining gates: deployed two-task ALB/MCP and customer HTTPS-domain activation; configured Stripe, search, email, and LLM provider exercise; production historical evidence review; a release PostgreSQL 16 browser journey and completed board run; CI container checks. This milestone is local verification, not production readiness.

## 2026-09-30 PostgreSQL, Shared Limits, and Pivot Draft Milestone

- PostgreSQL 18.6 in Ubuntu WSL ran Flyway through V35. A real browser-to-backend Playwright journey passed 1/1, including a direct `psql` read of the persisted project. An opt-in native PostgreSQL test passed two-owner MCP relay delivery and a rate bucket shared by separate limiter instances. PostgreSQL 16 and deployed two-task ALB behavior remain release gates.
- V35 replaces process-local auth, public validation, CTA, and Team invitation limits with database-backed token buckets. Focused limiter, filter, and auth integration tests passed. The MCP relay retains its existing shared rate window.
- STOP/PIVOT actions in overview and dossier now create a real draft branch in one click. Drafts contain no invented buyer, offer, changed assumptions, or confidence, and keep the project verdict unchanged. The obsolete fake MCP pivot URI was removed.
- Full backend `mvn -q verify` passed 273 tests, 0 failures/errors, 4 skipped. Frontend 274/274 tests, typecheck, lint, and production build passed. `docs/POSTGRES_LOCAL_VERIFICATION.md` records the Dockerless path. The code graph was refreshed after edits.

## 2026-09-30 MCP Audit Retention Milestone

- MCP audit events now have a configurable 90-day default retention period. A scheduled transaction deletes at most 500 expired records per task each minute; invalid retention values fail startup. The deployment guide documents the setting and monitoring needs.
- Focused H2 integration tests passed for expiration and preservation of recent events, alongside the existing token/audit atomicity test. Full backend `mvn -q verify` passed: 269 tests, 0 failures/errors, 3 skipped. PostgreSQL, deployed cleanup monitoring, and production policy confirmation remain open. Graphify was updated after the code change.
- The delegated product and PostgreSQL reviews could not run because the requested subagent model returned a usage-limit error. The root agent continued the local audit; neither delegated review produced findings.

## 2026-09-30 Production Routing and Custom-Domain Safety Milestone

- The frontend now keeps `/api` on its HTTPS origin and forwards it privately through Copilot Service Connect to the backend. Nginx preserves Host and client forwarding headers, supports MCP SSE, and accepts 5 MiB API bodies. The first-deploy script initializes services from manifests; CI now builds the image and runs `nginx -t`.
- The backend rate limiter supports exact IP/CIDR trusted proxies, selected from a deployment secret, and chooses the nearest untrusted forwarded hop. `APP_BASE_URL` identifies the system frontend Host, and ALB health requests bypass custom-domain lookup.
- V34 resets old DNS-only live custom domains. DNS checks now produce `pending_activation`, public routing requires stored certificate/listener/HTTPS probe evidence, and operator provisioning blocks owner deletion or re-verification. The UI shows pending, provisioning, and live states separately. A per-domain CloudFormation template and guarded activation/rollback runbook are ready for the AWS operator; no live customer domain was activated locally.
- Full local backend verification passed 266 tests with 0 failures/errors and 3 skipped. Full frontend verification passed 271/271 tests, typecheck, lint, and build. The final provisioning/delete guard passed focused backend/frontend tests and typecheck. Browser layout 50/50 and H2 customer journey remain the previous baseline. Graphify was updated after code edits.
- Open gates: CI's container `nginx -t`, PostgreSQL and two-task MCP smoke, live AWS/Stripe/search/email/LLM, customer certificate and listener activation, and the production historical evidence reviews. `docs/RELEASE_READINESS.md` records the evidence.

## 2026-09-30 Production Guard, Historical Audit, and MCP Relay Milestone

- Production rejects new board runs with 503 when the provider, API key, or worker is unavailable. The AWS manifest maps Tavily and OpenAI secrets. The RDS host SSM parameter has Copilot access tags, and the deployment guide now requires the Route 53 domain at application initialization.
- V32 inventories historical reply sources for restricted manual review. The legacy CTA verdict operator command previews without writing and applies the current evaluator to one unchanged project only when no explicit decision, completed experiment, or uncertain reply source, including one without linked evidence, requires manual review.
- V33 adds a PostgreSQL MCP session directory, bounded command relay, and shared IP rate window. H2 two-manager routing passes. The backend remains at one task until the PostgreSQL Testcontainers case and deployed two-task ALB smoke test pass; MCP audit retention also needs an operations policy.
- Backend `mvn -q verify` passed with 258 tests, 0 failures/errors, 3 skipped. Frontend was unchanged, so its 270/270 tests, typecheck, lint, build, 50/50 browser layout, and H2 browser-to-backend journey remain the local baseline. The current release evidence and production gates are in `docs/RELEASE_READINESS.md`.
- Remaining work: run the historical audits on production records, verify PostgreSQL and live Stripe/search/email/LLM integrations with provisioned credentials, then perform deployment smoke tests. Do not mark production readiness until those gates pass.

## 2026-09-30 Workflow and Team Workspace Milestone

- Durable autonomous runs, persisted marketing iterations, and an editable ICP profile now have production backend routes and honest UI state. Published landing pages are live pages independent of research provenance; production custom-domain routing requires DNS verification, with V29 resetting ambiguous historical verified rows.
- Team owners can email one-time, hashed, expiring invitations. Members can join multiple workspaces and edit shared projects with the owner's entitlements and credits; removal and plan lapse close access across project, board, and MCP requests. Invitation delivery failures disable the token and are visible for retry.
- MCP audit events and bounded request, session, command, and batch capacity are in place. Production remains single-instance for in-memory SSE sessions.
- Verification: 270/270 frontend tests, typecheck, lint, build; 50/50 browser tests across five viewports; backend Maven verify 247 tests, 0 failures/errors, 2 skipped; H2 browser-to-backend journey 1/1 including ICP, marketing iteration, and autonomous API persistence.
- Remaining release gates: PostgreSQL fullstack on a running Docker daemon; configured Stripe, search, transactional email, and LLM provider exercise; historical CTA verdict and owner-entered reply audits; MCP multi-instance session routing before scaling. Do not treat the historical completion claims below as current production readiness.

## 2026-09-29 Provenance and Release Configuration Milestone

- Owner-entered campaign replies remain unverified and cannot change prospect reply state or verified reply insights. Inbound provider replies retain verified handling. Historical reply rows need manual origin audit during rollout.
- Settings no longer treats a browser-stored Tavily key as an active server integration. MCP descriptions match queued board runs and evidence-backed briefs.
- MCP redacts unexpected internal errors. Production requires exact HTTPS CORS origins and rejects missing or wildcard settings.
- Current verification: frontend 241/241 unit tests, typecheck, lint, build; backend 217 tests, 0 failures/errors, 2 skipped; browser-to-backend journey passed 1/1 on H2 with reload and API persistence. The 50/50 five-viewport browser suite passed before the Settings-only change.
- PostgreSQL full-stack verification still awaits Docker, and production validation board activation awaits an external inference credential and enabled worker.

## 2026-09-29 Public, Billing, and MCP Integrity Milestone

- Public landing pages require published state for slug and custom-domain reads, views, and conversions. CTA email validation rejects malformed submissions; anonymous conversions create unverified signals. V20 downgrades identifiable legacy CTA evidence, claims, and sources.
- Checkout return UI waits for backend-confirmed subscription state. Team pricing and entitlement no longer claim unimplemented collaboration.
- Both MCP entry points require the backend and return persistent results or errors. API tokens are hashed, scoped, expiring, and revocable; the secret appears only once. MCP idea creation is transactional, and V21 widens usage ledger labels. Production MCP is limited to one instance until session routing is durable.
- Current local verification: 244/244 frontend unit tests, 50/50 browser tests across five viewports, typecheck, lint, build; backend Maven verify 210 tests, 0 failures/errors, 2 skipped.
- Rollout work: audit or recompute stored project verdict text that may reflect legacy CTA evidence. PostgreSQL full-stack verification awaits Docker; live provider verification awaits configured credentials.

## 2026-09-29 Product Integrity Milestone

- Live research returns 503 without mutating evidence when external search fails or yields no valid HTTP(S) sources. Synthetic research requires an explicit request.
- Outreach delivery now uses a row lock so overlapping workers cannot send the same queued record concurrently. The concurrency test and full backend Maven verification passed: 189 tests, 0 failures/errors, 2 skipped.
- Current local frontend verification: 237/237 tests, typecheck, lint, and production build passed. The browser suite passed 48/50; the two desktop lazy-load timeouts passed on targeted rerun with the updated readiness timeout.
- PostgreSQL full-stack verification is pending because the local Docker daemon is unavailable. Live Stripe, search, email, and LLM behavior requires deployment credentials.

## 2026-09-28 Engineering Milestone

- Production project requests now fail visibly on backend outages; mock project and Validation Board services are selected only in explicit demo/test mode.
- Project and subscription state is cleared on sign-out and refreshed for the next account. Delayed responses from the prior account are ignored.
- Checkout starts one session and waits for backend-confirmed entitlement before changing the displayed tier.
- Outreach requires a user-entered, manually verified recipient email. Delivery starts after commit, retries queued records after restart, and holds messages when the hourly limit is reached.
- Frontend verification: typecheck, lint, build, and 237/237 Vitest tests passed. Browser suite passed 48/50; the two desktop lazy-load timeouts passed on a targeted rerun after increasing the project readiness timeout.
- Backend verification: 185 tests passed before the final rate-limit edit; its focused dispatcher tests passed afterward.
- Live provider behavior and production integrations still require further verification and external credentials.

The sections below retain earlier snapshots and should not be read as current verification results.

---

## Current Phase

Backend Implementation & End-to-End Verification — COMPLETE

The Spring Boot backend is fully implemented and tested.
The frontend HTTP adapter is connected and verified.
All frontend and backend QA passes with zero errors.

---

## Current Objective

Satisfied Definition of Done. Final report generated.

---

## Completed Verification

### Frontend QA Baseline (2026-08-31)
- typecheck: PASS (0 errors)
- lint: PASS (0 warnings)
- unit & workflow tests: PASS (13 test files, 70/70 passing)
- production build: PASS (dist/ bundle created in 9.64s)

### Backend QA Baseline (2026-08-31)
- javac compile: PASS (53 Java source files compiled)
- Flyway migrations: PASS (V1__initial_schema.sql executed from empty DB)
- backend unit tests: PASS (ProjectServiceTest 4/4 passing)
- backend integration tests: PASS (BusinessInvariantsTest 5/5 passing)
- overall backend build: PASS (Maven build success)

### Public/Private Boundary Verification (2026-08-31)
VERIFIED CLEAN:
- Public `/v/:slug` route renders before auth check (App.tsx:77-79)
- Public page resolves via IPublicValidationService / PublicValidationController (slug only), no private project IDs
- PublicValidationPage receives no BusinessProject[] or private workspace data
- Unauthenticated private access redirects to /login (App.tsx:82-105)
- Frontend and backend tests confirm complete public route isolation

---

## Backend Infrastructure Summary

Spring Boot 3.3 backend in `backend/` directory:
- Java 21, Spring Boot 3.3, Spring Web, Spring Security (stateless JWT), Spring Data JPA, Flyway
- H2 in-memory DB for dev/test, PostgreSQL dialect support for prod
- Full REST controllers matching `docs/backend/FRONTEND_REQUIREMENTS.md` and `src/services/contracts.ts`
- Canonical enum mappings (SubscriptionTier, ExperimentStatus, EvidenceDimension, EvidenceStatus, SourceType, ProspectState, OutreachMessageReviewState, BusinessCategory, HypothesisCategory, DecisionState, ProjectStage)

---

## Known Blockers / External Integrations Stubs

- **Stripe Checkout / Webhook**: Implemented stub endpoints (`/api/subscription/checkout`, `/api/subscription/webhook`) per guidelines. Real keys require external secrets.
- **AI Market Research Worker**: Stubbed in `/api/projects/:id/research` returning synthetic market intelligence report.
- **Email Provider**: Stubbed in outreach campaign dispatch.

---

## Latest QA Summary (VERIFIED 2026-09-09)

Frontend typecheck: PASS (0 errors) — `npm run typecheck`
Frontend lint: PASS (0 errors, 0 warnings) — `npx eslint src/ scripts/ tests/ --max-warnings 0`
Frontend vitest: 161/161 PASS (31 test files) — `npm test -- --run`
Frontend build: PASS (1815 modules, 759 kB bundle) — `npm run build`
Frontend E2E: 50/50 PASS (5 viewports: desktop-1440/1280, tablet-1024/768, mobile-390) — `npx playwright test`
Backend maven test: 156/156 PASS (0 failures, 2 skipped) — `mvn test`
Graphify knowledge graph: 8286 nodes, 17929 edges, 482 communities updated

STATUS: VERIFIED_LOCAL
BLOCKED_EXTERNAL: Stripe live keys, Tavily API key, PostgreSQL Testcontainers (Docker), OpenAI API key, SMTP credentials

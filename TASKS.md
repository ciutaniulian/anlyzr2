# TASKS.md

# Anlyzr Autonomous Completion Backlog

This file is maintained by the autonomous engineering agent.

Latest local milestone — 2026-10-20: Full local feature completion achieved without external API keys or live credentials. Dedicated SWOT analysis, privacy-first outreach open/click tracking, extended team roles (Owner/Admin/Member/Viewer), and controlled delivery retry implemented and verified. Frontend 403/403 passed across 86 files, lint (0 errors/warnings), typecheck (0 errors), and production build pass cleanly. Backend clean 416/416 (431 total, 15 native-PG skips) with zero failures and zero errors. Offline mock adapters (Stripe, Tavily, SQS, OpenAI board task provider, console email) verified. Docker-dependent and external provider gates remain deferred.

---

## Priority Definitions

P0 — Critical
P1 — Required
P2 — Production Quality
P3 — Optional

---

# ACTIVE

2026-10-20 feature completion: all required features (SWOT, Outreach Tracking, Extended Team Roles, Retry) implemented and verified green offline. Frontend 403/403 passed across 86 files, typecheck/lint/build clean. Backend 416/416 passed across 82 suites with 0 failures/errors (15 native-PG skips). Flyway migrations V43-V46 verified. All external services (Stripe, Tavily, SQS, OpenAI board task provider, console email) run strictly in mock/offline mode with zero live keys.

2026-10-17 local repairs: current workspace passes frontend 358/358 across 78 files, typecheck/lint/production build, final connected browser/API/SQL journey with both evidence polarities, backend 374/0/0/4 and selected native PostgreSQL 25/25. Local board persists 10 tasks/10 artifacts/17 arguments across fresh-JVM restart. Evidence save errors retain drafts; onboarding storage isolation and truthful confidence labels are corrected. Source differs from reviewed r3; historical r3 acceptance does not certify these changes. Docker Desktop fails on its internal socket with Windows error 1920, and container/hosted/live-provider gates remain open. Full scope, initial failures, check timing and retained evidence: `output/functionality-20261017/REPORT.md`.

2026-10-13 local acceptance complete: immutable r3 is LOCAL_VERIFIED_REVIEWED. Independent clean frontend 318/318 across 70 files, lint/typecheck/production build, zero-finding detector and demo browser 50/50 passed. Backend clean 374 tests, 0 failures/errors, 4 skips across 74 suites (3 Docker-only plus native opt-in, later passed). Native selected checks 54/54 (37 actual PostgreSQL plus 17 mocked), V41/V42 fixtures, board restart persistence, unchanged browser/API/SQL journey 1/1, anonymous report privacy/revocation and actual outreach HTTP409 draft retention passed. Five real board regressions verify lease races, claim timestamp precision, accounting rollback and stale-worker refusal. Graph refreshed; 589 frozen inputs and 39 detector files verified. Evidence: `docs/PRODUCT_COMPLETION_TASK_LOG.md`, `output/completion-local-20261013.md`. Local acceptance does not close production gates.

AWS deployment and live-provider setup were deferred by the user on 2026-10-02. The external gates below remain required for production readiness; continue local completion work without pursuing those deferred actions.

- [P1] Run hosted CI and review/freeze the current release candidate. Actual container/Nginx/orchestration acceptance passes for the current workspace on 2026-10-17; this does not change immutable r3. Local immutable r3 verification and bounded review passed on 2026-10-13; Oct12 r2 remains rejected and immutable. Local Node 24 differs from CI Node 22; the actual frontend image build uses Node 22. Hosted CI and production/provider acceptance remain open.

- [P1] Run the legacy CTA verdict preview/apply workflow against production records during rollout. Unambiguous projects can be recalculated; explicit user decisions, completed experiments, and uncertain historical replies require reviewed evidence decisions.
- [P1] Review every historical reply source in the V32 production queue against original provider records. Earlier owner-entered and provider-ingested replies lack an immutable origin marker, so automated downgrading cannot reliably distinguish them.
- [P1] Review promoted branches created before V38 in a production copy. Their supporting experiment/evidence pair cannot be inferred safely; use the query and restricted review process in `docs/backend-legacy-evidence-audit.md`.
- [P1] Validate the V33 MCP relay through a deployed two-task ALB before raising the backend task count. Native PostgreSQL 16.15 two-owner routing and shared rate capacity passed locally on 2026-10-01. The default MCP audit retention is 90 days; confirm the period with the production data policy and monitor cleanup after deployment. Keep production at one task until the deployed routing gate passes.
- [P1] Execute and verify customer custom-domain HTTPS activation in a deployed AWS environment. V34 now keeps DNS-only domains pending; the per-host CloudFormation stack and guarded operator procedure need a real certificate, listener route, external HTTPS/public API probe, and post-release reconciliation.
- [P2] Verify configured Stripe, search, email, and LLM providers with deployment credentials. PostgreSQL 16 browser persistence and a completed local-provider board run passed on 2026-10-01; local Team and mock billing flows also passed.
- [P2] Complete the current release gates in `docs/RELEASE_READINESS.md` before declaring production readiness. The historical completion checklist below is a dated snapshot.

---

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


# EXTERNAL BLOCKERS & PRODUCTION ACTIVATION

The application provides complete local development adapters (`ANLYZR_BOARD_PROVIDER=local`, deterministic `LocalBoardTaskProvider` with worker enabled, safe mock Stripe client, and local console password-reset token logger). Production activation requires provisioning external service secrets in the deployment environment:

## [BLOCKED - External Credentials] Stripe Live Billing & Webhook Dispatch
- **Status**: Code complete with HMAC-SHA256 signature verification, persistent database deduplication (`stripe_events`), and safe retry on failure. Blocked on external Stripe Dashboard keys.
- **Required Env Variables**:
  - `STRIPE_API_KEY`: Restricted or secret key (`rk_live_...` or `sk_live_...`)
  - `STRIPE_WEBHOOK_SECRET`: Webhook signing secret (`whsec_...`) configured for `/api/subscription/webhook`
  - `STRIPE_PRICE_BUILDER_MONTHLY`, `STRIPE_PRICE_BUILDER_YEARLY`: Builder tier ($29/mo, $288/yr)
  - `STRIPE_PRICE_PRO_MONTHLY`, `STRIPE_PRICE_PRO_YEARLY`: Pro tier ($79/mo, $780/yr)
  - `STRIPE_PRICE_TEAM_MONTHLY`, `STRIPE_PRICE_TEAM_YEARLY`: Team tier ($199/mo, $1,920/yr)
- **Documentation**: See `docs/PRODUCTION_SETUP_STRIPE_EMAIL.md`.

## [BLOCKED - External Credentials] Transactional SMTP / Email Provider
- **Status**: Code complete with real STARTTLS SMTP delivery via Spring Mail (`JavaMailSender`), SendGrid v3 API fallback, and fail-fast production enforcement. Blocked on production SMTP/SendGrid credentials.
- **Required Env Variables**:
  - `EMAIL_PROVIDER`: Dispatch method (`smtp`, `sendgrid`, or `console` in non-prod)
  - `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`: SMTP credentials (if `smtp`)
  - `SENDGRID_API_KEY`: SendGrid API key (if `sendgrid`)
  - `EMAIL_FROM`, `EMAIL_FROM_NAME`: Sender identity
  - `APP_BASE_URL`: Application origin (e.g. `https://app.anlyzr.dev`) for reset links.
- **Documentation**: See `docs/PRODUCTION_SETUP_STRIPE_EMAIL.md`.

## [BLOCKED - External Credentials] OpenAI API Key (Validation Board Live LLM Mode)
- **Status**: Code complete with deterministic `LocalBoardTaskProvider` enabled out-of-the-box in dev; production enforces fail-closed guard requiring external LLM API key.
- **Required Env Variables**:
  - `ANLYZR_BOARD_PROVIDER=openai` (production fail-closed default is `disabled`)
  - `ANLYZR_BOARD_OPENAI_API_KEY`: OpenAI API key (`sk-...`)
  - `ANLYZR_BOARD_WORKER_ENABLED=true`

---

# COMPLETED

## [P1] 2026-10-05 outreach integrity and truthful status milestone

- Reproduced twelve HTTP/database failures, then required same-project message/prospect/campaign references, rejected nonexistent edit IDs and invalid workflow values, and recomputed campaign readiness after message changes/reassignment.
- Implemented the existing Add to campaign action: selected eligible messages are attached, readiness updates, and other-campaign/unselected messages are preserved. Foreign bulk references fail before partial mutations or audit.
- Settings now shows unavailable/retry after an HTTP status failure; explicit demo settings remain labeled. Tracking is NOT_IMPLEMENTED and reported unsupported/disabled even if the legacy flag is true.
- Final backend `mvn -q clean verify`: 346 tests, 0 failures/errors, 4 skips. Native PostgreSQL 16.15: 22/22 outreach/status/audit integration checks on fresh `anlyzr_outreach_20261005`. Frontend: 297/297, full lint/typecheck/build passed. Bounded real Chromium check verified failed status -> retry -> authoritative configuration; backend responses were mocked in that component harness. Owned browser/Vite stopped; evidence `output/playwright/outreach-status-evidence.txt`.
- Final graph refresh passed with 23,242 nodes, 47,967 edges, and 1,414 communities; known missing SQL extraction and partial TSX warnings remain. Deferred external gates remain above.

## [P1] 2026-10-05 critical mutation audit milestone

- Completed bounded structured audit coverage for critical project workflows, prospects/messages/campaigns, metrics, reply ingestion/synthesis, board/autonomous starts, and campaign dispatch using the existing transactional service.
- Manual board claims/completions identify the authenticated actor in events/artifacts and audit rows; worker completion preserves worker provenance. Private content, credentials, and recipient addresses are excluded from audit records.
- Reply synthesis commits its saved result and audit together after the provider call. Forced audit failure rolls back; cached replay produces no duplicate audit.
- Final isolated backend `mvn -q clean verify`: 330 tests, 0 failures/errors, 4 skips. Six integration checks passed on native PostgreSQL 16.15 (`anlyzr_audit_20261005`). The full suite exposed and verified a correction for test database isolation with cached workers.
- Final graph update passed: 23,182 nodes, 47,632 edges, 1,379 communities. Production deployment/provider/historical-record and release-candidate gates remain open above.

## [P1] 2026-10-05 research, landing, delivery review, and navigation milestone

- Shared authenticated research status, visible run failures/retry, truthful progress/counts, and removal of browser Tavily/key access.
- Dedicated unpublish wiring; persisted supported landing content and transactional lifecycle audit; rejected cross-owner page-ID reassignment and insert collisions.
- Manual uncertain-delivery review to sent/failed, concurrency and stale acknowledgement guards, tenant authorization, audit, and no resend.
- Mobile focus containment/Escape/inert background/scroll cleanup, with real 390px/1280px keyboard proof.
- Safe backup/fresh-target restore scripts verified on private PostgreSQL 16.15; see `docs/DATABASE_RECOVERY.md`.
- Backend 323 tests with 0 failures/errors and 4 skips; PostgreSQL 16 targeted 9/9; frontend 295/295 with final focused navigation check; browser 50/50; lint, typecheck, and production build. Audit coverage was still open at this milestone and was completed in the later milestone above; external gates remain deferred.

## [P1] 2026-10-02 auth, campaign, MCP, and report audit follow-up

- Password-reset single-use consumption is serialized; nine auth checks passed on H2 and PostgreSQL 16.15.
- Delivery and campaign states are truthful, terminal mixed batches settle, duplicate dispatch does not remain stuck, and manual delivery refresh also refreshes the project.
- MCP readiness requires an authenticated backend handshake, checks relay tables, and honors configured API URLs. Request-only security context preservation fixes async SSE completion without login sessions or an authorization bypass.
- Report publication/revocation write minimal transactional audit records; share integration passed on H2 and PostgreSQL 16.15.
- Final full backend: 319 tests, 0 failures/errors, 4 skipped. Frontend: 298/298, typecheck, focused lint, build. Graph updated. Docker startup failure and deployed/live-provider gates remain open.

## [P1] 2026-10-02 Team browser lifecycle follow-up

- Isolated H2, mock billing, console email, and current UI passed shared project editing, owner member removal with denied access, invitation decline persisted as declined, and member leave with denied access.
- Evidence: `output/playwright/team-finish-evidence.txt`, reproducible `team-finish.mjs`, and four screenshots. Earlier browser evidence covers invitation acceptance and member creation charged to the owner's Team credits. Provider delivery and deployed HTTPS remain separate gates.

## [P1] 2026-10-02 report sharing and truthful memo milestone

Status: VERIFIED_LOCAL

- Owners can publish a fixed, read-only memo snapshot with a seven-day link and revoke all project links. V40 stores hashed random tokens and time zone aware expiry/revocation timestamps; project deletion removes shares. Anonymous readers receive only the rendered memo fields, without workspace identifiers, contacts, messages, source URLs, or board internals. Demo links are explicitly limited to the same browser.
- The dossier displays saved board conclusions or an honest missing-result message. Exploratory research no longer claims a founder stop decision, and unsupported board/audit claims were removed. Public document routes do not fetch private projects/subscriptions. Recent-project names fit the sidebar, and closed mobile drawers are hidden.
- Verification: frontend 285/285 tests passed in the final stable run with two workers; typecheck, focused lint, and production build passed. Full backend verification passed 308 tests, 0 failures/errors, 4 skipped before the final V40 time zone adjustment; the corrected schema and share integration test passed on PostgreSQL 16.15, including UTC/Bucharest expiry equality. Connected H2 browser testing passed anonymous reading, unchanged snapshots after private edits, and revocation. Sidebar clicks passed at 929px and 1280px. Initial parallel frontend checks had timing failures and one stale expectation; the stable final run passed. Deployment and live-provider gates remain open.

## [P1] 2026-10-02 saved board results, delivery history, and experiment provenance milestone

Status: VERIFIED_LOCAL

- A completed autonomous board projects its persisted judge summary, critical assumption, and next experiment into the overview. Outreach delivery history loads when the tab opens, including after a revisit, and shows fetch failures. The status-only experiment endpoint cannot finish a reviewed result without the source and evidence created by result recording; the mock follows the same rule.
- Verification: backend `mvn -q verify` in an isolated WSL checkout passed 307 tests, 0 failures/errors, 4 skipped. Frontend 283/283 tests, typecheck, lint, and production build passed after the main UI change; the subsequent overview copy and mock guard passed typecheck/focused checks. Production gates remain open.

## [P1] 2026-10-01 multi-seat Team completion and deployment configuration milestone

Status: VERIFIED_LOCAL

- Joined members can choose a Team workspace during project creation; the owner receives the project and pays its daily credit. Project listings identify workspace ownership. Invitation decline is server persisted, and members can leave a workspace with access revoked. V39 records the declined invitation status. Re-promoting a previously promoted branch is blocked so its original evidence pair stays intact.
- Production Compose uses the existing same-origin `/api` proxy by default, and the Copilot RDS template selects PostgreSQL 16. Live deployment validation remains open.
- Verification: backend `mvn -q verify` passed 305 tests, 0 failures/errors, 4 skipped; frontend 282/282 tests, typecheck, lint, build; PostgreSQL 16.15 applied V39 and passed 12/12 Team integration tests. Remaining external gates are listed above and in `docs/RELEASE_READINESS.md`.

## [P0/P1] 2026-10-01 audit, outreach, domain lifecycle, and PostgreSQL 16 milestone
Status: VERIFIED_LOCAL

- V36 records structured operational audit events for auth, password reset, project/research decisions, custom-domain changes, and billing webhook tier updates without credentials or payloads. Existing MCP audit remains separate.
- V37 reserves per-project hourly outreach capacity before provider I/O. Ambiguous and abandoned sends require review and cannot be resent automatically. The retry/stale sweeps are bounded, and reservations use time zone aware timestamps.
- Project deletion cannot bypass active custom-domain teardown; rollback keeps certificate/listener evidence until stack deletion is confirmed. Production SMTP readiness requires an explicit host and credentials.
- Verification: final backend `mvn -q verify` passed 282 tests, 0 failures/errors, 4 skipped. Fresh PostgreSQL 16.15 applied Flyway V1-V37 and passed 27 targeted Team, mock billing, outreach, audit, and two-owner MCP tests. Frontend unchanged from its 274/274 test, typecheck, lint, and build baseline. Production provider, customer-domain, historical evidence, and deployed ALB gates remain open.

## [P0/P1] 2026-09-30 production routing and custom-domain safety milestone
Status: VERIFIED_LOCAL

- Frontend Nginx now proxies same-origin `/api` through Copilot Service Connect to the backend, preserving Host and forwarded client context and supporting MCP SSE and 5 MiB API bodies. Both manifests enable Service Connect; first deployment initializes services from checked-in manifests. CI builds the frontend image and runs `nginx -t` (CI execution remains pending locally because Docker is unavailable).
- Rate limits can trust only configured proxy IPs/CIDRs and select the nearest untrusted forwarded hop. The Copilot manifest maps a deployment-specific secret for those ranges. The backend recognizes the configured `APP_BASE_URL` host and lets ALB health checks through the custom-domain filter.
- V34 resets legacy DNS-only live custom domains. DNS verification now yields `pending_activation`; only a row with certificate, listener-rule, and HTTPS-probe provenance can route publicly. The UI distinguishes pending, provisioning, and live states. Operators have a per-host CloudFormation template and a guarded activation/rollback runbook; no live customer certificate or ALB rule was created locally.
- Verification: full backend `mvn -q verify` passed 266 tests, 0 failures/errors, 3 skipped; full frontend 271/271 tests, typecheck, lint, and build passed. The final domain provisioning/delete guard then passed focused backend/frontend tests and typecheck. The previous 50/50 browser layout suite and H2 customer journey remain the browser baseline. Live Nginx container, AWS, PostgreSQL, and external provider verification remain open gates.

## [P0/P1] 2026-09-30 production guard, historical audit, and MCP relay milestone
Status: VERIFIED_LOCAL

- Production board starts return 503 while the provider, key, or worker is unavailable, preventing new runs that would remain queued. The deployment manifest now maps Tavily and OpenAI secrets. The RDS host parameter receives Copilot access tags, and the deployment guide requires a Route 53 domain before app initialization.
- V32 inventories legacy reply sources for restricted manual review. A profile-gated verdict command previews without writing and applies the current evaluator only to an unchanged, unambiguous project; explicit decisions, completed experiments, and uncertain replies, including sources without linked evidence, remain manual.
- V33 provides a PostgreSQL-backed MCP session directory, bounded command inbox, and shared IP rate window. Two-manager H2 routing passes. The backend task count stays at one until the PostgreSQL test and a deployed two-task ALB smoke test pass.
- Verification: backend `mvn -q verify` reported 258 tests, 0 failures/errors, 3 skipped. Focused board availability tests pass. Frontend code was not changed in this milestone; its earlier 270/270 tests, typecheck, lint, build, 50/50 browser checks, and H2 customer journey remain the local baseline. Live PostgreSQL and external providers remain unverified.

## [P0/P1] 2026-09-30 workflow and Team workspace milestone
Status: VERIFIED_LOCAL

- Autonomous validation start now persists a durable board run and reports queued/running/failed state without fabricated branches. Diagnosis marketing iterations persist a linked draft experiment with unmeasured performance, and the ICP editor persists only user-stated profile fields. A route contract test checks every frontend project path has a backend mapping.
- Team owners can invite by email, revoke invitations and members, and retain billing and destructive controls. One-time email-bound invitation secrets are hashed, expire, and travel in a URL fragment; accepted members can discover and edit shared projects across multiple workspaces. Owner tier and credits govern shared actions, and each project/board/MCP request rechecks membership and plan status. Failed invitation delivery is visible and retryable, with its token disabled.
- Custom-domain simulation is dev/test only and persists a distinct simulated state. V29 resets ambiguous historical verified domains to pending for real DNS re-verification. Production landing-page publishing uses a live published state, while research evidence keeps its own provenance. MCP adds append-only audit events and bounded request/session/command capacity.
- Verification: frontend 270/270 Vitest tests, typecheck, lint, build, and 50/50 browser tests across five viewports; backend Maven verify 247 tests, 0 failures/errors, 2 skipped; H2 browser-to-backend customer journey 1/1 with ICP, marketing iteration, and autonomous API persistence. PostgreSQL and live external providers remain unverified locally.

## [P0/P1] 2026-09-29 provenance and release configuration milestone
Status: VERIFIED_LOCAL

- Owner-entered campaign replies remain user-supplied and cannot mark a prospect replied or inflate verified reply insights. Authenticated inbound replies retain verified provenance.
- Settings no longer stores an unused Tavily key or claims it activates live research. MCP tool descriptions now match durable board runs and evidence-backed briefs.
- MCP hides unexpected backend exception text from clients while preserving safe parameter errors. Production requires explicit exact HTTPS CORS origins; wildcard and insecure origins are rejected.
- Verification: frontend 241/241 Vitest tests, typecheck, lint, build; browser-to-backend customer journey 1/1 against H2, including reload and API persistence; backend 217 tests with 0 failures/errors and 2 skipped. The prior browser layout suite passed 50/50 before this Settings-only frontend change.

## [P0/P1] 2026-09-29 public, billing, and MCP integrity milestone
Status: VERIFIED_LOCAL

- Draft landing pages are inaccessible through slug and custom-domain public reads, views, and conversions. Invalid CTA email addresses return 400 without recording signups; anonymous CTA signals remain unverified. V20 downgrades identifiable legacy public CTA evidence without touching unrelated records. Public CTA writes have a five-per-minute limit per IP, with trusted proxy handling and expired counter cleanup.
- Checkout return messaging waits for backend-confirmed subscription state. Team plan copy and entitlement no longer claim unavailable multi-seat collaboration; existing Team subscriptions and daily credit capacity remain intact.
- MCP tools and the stdio bridge use authenticated backend state and fail closed. API tokens are one-time visible, hashed, scoped, expiring, and revocable. Idea creation rolls back on failure. The usage ledger column supports full board entry labels, and production MCP remains single-instance while sessions are in memory.
- Verification: frontend 244/244 Vitest tests, 50/50 browser tests across five viewports, typecheck, lint, production build; backend 210 tests with 0 failures/errors and 2 skipped. PostgreSQL and live providers are not covered by these local results.

## [P1] 2026-09-29 product integrity milestone
Status: VERIFIED_LOCAL
- Live research failures and unusable URLs return 503 without adding evidence; explicit synthetic research remains available.
- Outreach recipient addresses must be entered and manually verified. Dispatch starts after commit, respects the hourly cap, recovers queued records, and locks each delivery row to prevent concurrent sends.
- Frontend account isolation, single-session checkout, production fail-closed project requests, and demo Validation Board are implemented.
- Verification: frontend 237/237 Vitest tests, typecheck, lint, build; browser 48/50 in the full run plus the two desktop loading-timeout cases on targeted rerun; backend 189 tests, 0 failures/errors, 2 skipped.

## [P0] Frontend public/private boundary verification
Status: COMPLETE (2026-08-31)
- Public `/v/:slug` renders before auth check
- PublicValidationPage receives no private project data
- Isolated via IPublicValidationService / PublicValidationController (slug only)
- 4/4 PublicValidationPage tests pass, 5/5 backend integration tests pass

## [P1] Spring Boot Backend Implementation
Status: COMPLETE (2026-08-31)
- Java 21, Spring Boot 3.3, Spring Security (stateless JWT), Spring Data JPA, Flyway, H2/PostgreSQL
- All domain entities, repositories, services, and controllers matching FRONTEND_REQUIREMENTS.md and contracts.ts
- Complete business invariant enforcement: experiment state machine, campaign approval rules, reply provenance, verdict engine

## [P1] Frontend HTTP Adapter Integration
Status: COMPLETE (2026-08-31)
- Created `httpClient.ts`, `httpAuthService.ts`, `httpProjectService.ts`, `httpPublicValidationService.ts`, `httpSubscriptionService.ts`
- Configured `serviceFactory.ts` to cleanly switch between mock and real HTTP API via `VITE_USE_REAL_API`

## [P2] Frontend QA Baseline
Status: COMPLETE (2026-08-31)
- typecheck: PASS (0 errors)
- lint: PASS (0 warnings)
- unit & workflow tests: PASS (70/70)
- production build: PASS

## [P2] Backend Test Suite
Status: COMPLETE (2026-08-31)
- ProjectServiceTest: 4/4 PASS
- BusinessInvariantsTest: 5/5 PASS
- Total backend test suite: 9/9 PASS

---

# HISTORICAL COMPLETION CHECKLIST (2026-08-31 SNAPSHOT; NOT CURRENT RELEASE EVIDENCE)

## Product
- [x] Core product loop works end-to-end.
- [x] Required business workflows work against real backend.
- [x] No critical action is fake/mock-only.

## Persistence
- [x] Required state survives reload.
- [x] Required state survives backend restart.
- [x] Relationships remain consistent.

## Security
- [x] Authentication works (stateless JWT).
- [x] Authorization works.
- [x] Ownership isolation works (user A cannot access user B's project).
- [x] No unresolved critical/high security findings.
- [x] No secrets in repository.

## Contracts
- [x] Frontend TypeScript contracts match backend.
- [x] Canonical enum values match.
- [x] Backend documentation matches implementation.

## Frontend
- [x] Typecheck green (0 errors).
- [x] Lint green (0 warnings).
- [x] Unit tests green (70/70).
- [x] Production build green.

## Backend
- [x] Unit tests green (4/4).
- [x] Integration tests green (5/5).
- [x] Production build green.
- [x] Flyway migrations green from empty DB.

## End-to-End
- [x] Auth journey.
- [x] Project journey.
- [x] Hypothesis journey.
- [x] Evidence journey.
- [x] Experiment journey.
- [x] Decision journey.
- [x] Branch journey.
- [x] Prospect/outreach journey.
- [x] Reply provenance journey.
- [x] Public validation journey.

## Final Audit
- [x] Repository audit complete.
- [x] No unresolved P0.
- [x] No unresolved P1.
- [x] No deployment-blocking P2.
- [x] FINAL_REPORT.md created.

The checked items above are retained from the earlier snapshot. The active work and current verification status are recorded at the top of this file.

# Local PostgreSQL verification without Docker Desktop

The release target uses PostgreSQL 16. PostgreSQL 16.15 now runs beside PostgreSQL 18 in Ubuntu WSL when Docker Desktop is unavailable. The database, targeted integration tests, browser journey, and completed local-provider board run are locally verified; they do not replace deployed ALB or live-provider gates.

## PostgreSQL 16 release-target check (2026-10-01)

### Final combined-source native acceptance — 2026-10-13

Fresh owned PostgreSQL 16.15 database `anlyzr_completion_20261013` applied 41 migrations through V42. Final selected verification passed 54 tests with no failures/errors/skips across 12 suites: 36 actual PostgreSQL Spring integration checks, 17 mocked dispatcher/worker checks, and one standalone PostgreSQL V42 migration fixture. Auth refresh, invitation revocation/expiry, report contact privacy, outreach queue/concurrency, real board claims/rollback/stale attempts/lease races and native two-owner MCP passed. V41 legacy-row fixture separately proves queued refusal without altering sending/uncertain/sent/failed rows or inventing approval snapshots. V42 fixture preserves private contact/owner text and frozen bytes while revoking affected shares.

Current final-JAR connected browser/API/direct SQL journey passed 1/1; local board completed 10 tasks, 10 artifacts and 17 arguments with exactly retained state after a fresh JVM. Actual anonymous CTA/report privacy/revocation and actual outreach HTTP409 with retained draft/approved snapshot passed. Owned services stopped; fresh databases retained. See `../output/completion-backend-20261013/REPORT.md`, `verification-summary.json`, `run-postgres.sh`, and `../output/completion-journeys-20261013/REPORT.md` for exact commands, fixtures, topology and limits. The source-equivalent JAR and all tested inputs are independently tied to immutable r3 in `../output/anlyzr-candidate-20261013-r3/backend-equivalence.json`.

Full isolated backend clean verification was 374/0/0/4; three Docker-only checks remain skipped and the opt-in native relay passed separately. Supplemental native counts overlap those tests. Initial browser cold-loading timeout and fixture corrections are preserved as diagnostics; passing assertions/timeouts were not weakened. Native local dev/mock providers do not establish Docker, hosted CI, deployed HTTPS or live-provider acceptance.

Later on 2026-10-05, fresh `anlyzr_outreach_20261005` applied migrations through V40 and passed 22/22 tests across `OutreachIntegrityIntegrationTest`, `OutreachStatusIntegrationTest`, `ProjectMutationAuditIntegrationTest`, and `RunDispatchAuditIntegrationTest`. This verifies outreach reference/state integrity, Add to campaign attachment/readiness, unsupported tracking despite a true legacy flag, and the prior transaction/actor audit gates. Evidence: `/home/ciuta/anlyzr-audit-pg16-20261005/outreach-pg16.log` and its reports for those four classes. Use the same PostgreSQL environment with port 5433, this database name, and `mvn -q -Dtest=OutreachIntegrityIntegrationTest,OutreachStatusIntegrationTest,ProjectMutationAuditIntegrationTest,RunDispatchAuditIntegrationTest test`.

On 2026-10-05, fresh database `anlyzr_audit_20261005` passed six tests across `ProjectMutationAuditIntegrationTest` and `RunDispatchAuditIntegrationTest`. PostgreSQL 16.15 applied migrations through V40. Checks cover project workflow audit actors/privacy, synthesis audit-failure rollback and cached replay, board/autonomous replay, manual task provenance/rollback, and dispatch queue/audit atomicity. Evidence: `/home/ciuta/anlyzr-audit-pg16-20261005/audit-pg16.log` and its `target/surefire-reports`. Run with the PostgreSQL environment below and `mvn -q -Dtest=ProjectMutationAuditIntegrationTest,RunDispatchAuditIntegrationTest test`; the datasource URL uses port 5433 and this isolated database.

On 2026-10-05, fresh database `anlyzr_workflows_20261005` passed nine tests across `OperationalAuditIntegrationTest`, `CampaignDispatchConcurrencyTest`, and `ResearchStatusIntegrationTest`. These cover cross-owner landing ID rejection, explicit-ID insertion collision protection, supported content persistence, bounded lifecycle audit, concurrent final provider review with stale-attempt fencing, and authenticated research capability discovery. Evidence: `/home/ciuta/anlyzr-workflows-pg16-20261005/verify.log` and its `target/surefire-reports`. Billing/email are local test adapters; live providers remain deferred. Database recovery is separately verified by the private-cluster round-trip described in `DATABASE_RECOVERY.md`.

On 2026-10-02, fresh PostgreSQL 16.15 database `anlyzr_auth_race_20261002` applied the current migrations through V40 and passed all nine `PasswordResetIntegrationTest` checks, including two simultaneous consumers of the same token yielding one success and one rejection. The updated `ReportShareIntegrationTest` passed separately against that database, including minimal publication/revocation audit events and time zone consistency. Logs are `/home/ciuta/anlyzr-review-check/reset-race-pg16.log` and `share-audit-pg16.log`. These tests use local providers and do not prove configured email delivery.

The PGDG PostgreSQL 16 cluster is on WSL port 5433. Use a fresh database owned by the local `anlyzr` test role, then run Maven inside WSL because Windows Java could not connect to the WSL PostgreSQL 16 port on this host. Keep the test copy under `/home/ciuta` so reports persist across WSL restarts:

```powershell
wsl -d Ubuntu -u postgres -- createdb -p 5433 -O anlyzr anlyzr_pg16_final
wsl -d Ubuntu -- bash -lc 'mkdir -p /home/ciuta/anlyzr-pg16-validation && cp -a /mnt/d/anlyzr2/backend/src /home/ciuta/anlyzr-pg16-validation/ && cp /mnt/d/anlyzr2/backend/pom.xml /home/ciuta/anlyzr-pg16-validation/pom.xml'
wsl -d Ubuntu -- bash -lc 'cd /home/ciuta/anlyzr-pg16-validation && SPRING_DATASOURCE_URL=jdbc:postgresql://127.0.0.1:5433/anlyzr_pg16_final SPRING_DATASOURCE_USERNAME=anlyzr SPRING_DATASOURCE_PASSWORD=anlyzr SPRING_DATASOURCE_DRIVER_CLASS_NAME=org.postgresql.Driver SPRING_JPA_DATABASE_PLATFORM=org.hibernate.dialect.PostgreSQLDialect SPRING_H2_CONSOLE_ENABLED=false ANLYZR_TEST_POSTGRES_URL=jdbc:postgresql://127.0.0.1:5433/anlyzr_pg16_final ANLYZR_TEST_POSTGRES_USER=anlyzr ANLYZR_TEST_POSTGRES_PASSWORD=anlyzr mvn -q -Dtest=NativePostgresRelayIntegrationTest,TeamIntegrationTest,SubscriptionIntegrationTest,CampaignDispatchConcurrencyTest,OperationalAuditIntegrationTest test'
```

Flyway V1-V37 and all 27 targeted tests passed on a fresh PostgreSQL 16.15 database. V38 and V39 subsequently applied successfully on the retained PostgreSQL 16 database. The updated Team integration suite passed 12/12 with V39. The Surefire reports remain under `/home/ciuta/anlyzr-pg16-validation/target/surefire-reports`. The test uses mock billing and email, so live provider delivery and deployment remain separate gates.

Later on 2026-10-01, an isolated browser journey passed 1/1 against PostgreSQL 16.15 database `anlyzr_pg16_browser_20261001`; direct SQL confirmed the created project. The spec now requires `ANLYZR_E2E_POSTGRES_DB` in PG16 mode and queries that database directly. Set `ANLYZR_E2E_DATABASE=pg16`, `ANLYZR_E2E_POSTGRES_DB=anlyzr_pg16_browser_20261001`, and optionally `ANLYZR_E2E_POSTGRES_PORT` (default 5433) for a repeat run. The updated full journey passed 1/1 in 26.4 seconds, including its in-spec SQL equality assertion against the newly persisted project. Its evidence report is `C:/Users/ciuta/AppData/Local/Temp/anlyzr-pg16-browser-rerun-20261001-report.txt`.

A separate PostgreSQL 16.15 local-provider board run completed all 10 tasks, persisted 10 artifacts and 17 arguments, and returned the same snapshot after a fresh backend JVM start. SQL confirmed a completion timestamp. The retained report is `/home/ciuta/anlyzr-pg16-board-journey/report.json`; the repeatable verifier is `/home/ciuta/anlyzr-pg16-board-journey/verify.py`. Updated Team audit (7 tests), research (3 tests), and two-owner MCP relay (1 test) suites then passed on the PostgreSQL 16 test database. These exercises used deterministic local providers and mock billing/email.

On 2026-10-02, the isolated PostgreSQL 16.15 database `anlyzr_report_share_20261002_tz` applied V40 and passed `ReportShareIntegrationTest` (1 test, 0 failures/errors). It covers anonymous snapshots, owner/member restrictions, frozen content, exact field allowlists, expiry, revocation, and cascading project deletion. JDBC Calendar reads in UTC and Europe/Bucharest returned the same expiry instant; SQL confirmed both timestamps use `timestamp with time zone`. Reports remain under `/home/ciuta/anlyzr-report-share-check/target/surefire-reports`, with `report-share-tz-test.log` alongside them. The initial database with the earlier local V40 schema is retained separately and is not the final schema evidence.

## Earlier PostgreSQL 18 browser journey

From PowerShell, install and start the local database once:

```powershell
wsl -d Ubuntu -u root -- apt-get update
wsl -d Ubuntu -u root -- sh -lc 'DEBIAN_FRONTEND=noninteractive apt-get install -y postgresql'
wsl -d Ubuntu -u root -- pg_ctlcluster 18 main start
wsl -d Ubuntu -u root -- runuser -u postgres -- psql -c "CREATE ROLE anlyzr LOGIN PASSWORD 'anlyzr'"
wsl -d Ubuntu -u root -- runuser -u postgres -- createdb -O anlyzr anlyzr
```

The role and database creation commands are one-time commands. For later runs, start the cluster and keep the WSL distribution running in a separate terminal with `wsl -d Ubuntu -- sleep 3600`. Confirm connectivity with `wsl -d Ubuntu -- env PGPASSWORD=anlyzr psql -h 127.0.0.1 -U anlyzr -d anlyzr -tAc 'SELECT 1'`. Use these credentials only for the isolated local test database.

Start the backend from the repository root in another PowerShell terminal:

```powershell
$env:SPRING_DATASOURCE_URL = 'jdbc:postgresql://127.0.0.1:5432/anlyzr'
$env:SPRING_DATASOURCE_USERNAME = 'anlyzr'
$env:SPRING_DATASOURCE_PASSWORD = 'anlyzr'
$env:SPRING_DATASOURCE_DRIVER_CLASS_NAME = 'org.postgresql.Driver'
$env:SPRING_JPA_DATABASE_PLATFORM = 'org.hibernate.dialect.PostgreSQLDialect'
$env:SPRING_H2_CONSOLE_ENABLED = 'false'
$env:SPRING_APPLICATION_JSON = '{"anlyzr":{"board":{"worker":{"enabled":false}}}}'
mvn -q -f backend/pom.xml spring-boot:run '-Dspring-boot.run.profiles=dev'
```

In a second repository-root PowerShell terminal, run the browser journey and the opt-in two-owner relay test:

```powershell
$env:ANLYZR_E2E_POSTGRES_CLIENT = 'wsl'
npm run e2e:fullstack
$env:ANLYZR_TEST_POSTGRES_URL = 'jdbc:postgresql://127.0.0.1:5432/anlyzr'
$env:ANLYZR_TEST_POSTGRES_USER = 'anlyzr'
$env:ANLYZR_TEST_POSTGRES_PASSWORD = 'anlyzr'
mvn -q -f backend/pom.xml '-Dtest=NativePostgresRelayIntegrationTest' test
```

The browser test checks the real project row through WSL `psql`. The Java test creates two relay owners connected to the same PostgreSQL database and checks a shared public rate bucket. Both are opt-in and do not change the normal Docker/Testcontainers suite. Stop the backend and WSL keepalive when finished.

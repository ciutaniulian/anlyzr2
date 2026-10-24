# Anlyzr alpha

Anlyzr is a business-validation control plane: projects and evidence are persisted, validation runs are durable, and a human must approve a versioned implementation handoff. It does not implement a validated product or claim generated material is real-world evidence.

The project uses `anlyzr`, `Anlyzr`, and `ANLYZR_` consistently, including Java packages, MCP tools, plugin paths, and deployment settings. For an existing installation, update its environment and client configuration and issue fresh MCP keys. Resource names in an existing Docker/AWS installation are not renamed automatically: preserve explicit database/user/volume settings or restore a verified backup before switching deployments. Existing SQL migrations remain immutable; V48 updates the stored CNAME target and its default.

## Run locally

1. Copy `.env.example` to `.env` and set separate random `POSTGRES_PASSWORD` and `JWT_SECRET` values. The JWT secret must be random and at least 32 bytes.
2. Start the local persistent stack with `docker compose up --build`. It waits for PostgreSQL and backend health before starting the frontend.
3. Open `http://localhost:5173`; the API health endpoint is `http://localhost:8080/actuator/health`.

For database backups and safe restore into a fresh database, follow [Local database recovery](docs/DATABASE_RECOVERY.md). The recovery script refuses existing archive files and existing target databases.

The local Compose stack binds ports to loopback, uses PostgreSQL with the backend `dev` profile, and explicitly selects local board execution, mock billing, and console email. Its frontend uses real HTTP services through same-origin `/api`; it does not activate external providers. Database name/user settings are shared by both containers. Compose execution still requires a working Docker engine.

The current hosted target is a **private AWS test**, with Bedrock, SSM secrets, PostgreSQL, disabled billing/email/public registration, and access through AWS Session Manager. Follow [Private AWS deployment](docs/AWS_PRIVATE_TEST_GUIDE.md). Local checks do not prove live AWS permissions, model access or credit eligibility.

The older `docker-compose.production.yml` describes a separate commercial deployment. Retired Copilot manifests have been archived outside this repository; follow the private AWS guide for the current deployment.

For local development, run the backend with the `dev` Spring profile and the frontend with `VITE_APP_MODE=demo` only when intentionally exercising sample data. `production` is the default runtime mode and uses the HTTP API.

## Safety and product truth

- Production requires a configured JWT secret and PostgreSQL; it does not fall back to demo credentials or sample research.
- AI/provider credentials belong only in backend environment variables. When a provider is unavailable, the API reports an actionable failure rather than returning fabricated results.
- Evidence states are explicit: `candidate`, `sourced`, `corroborated`, and `observed`. Only observed behavioural evidence can unlock the highest validation outcome.
- MCP uses scoped, hashed, expiring, revocable API tokens and bounded audit events. Settings reports Active only after a backend handshake; deployed routing and live AI providers still require verification.

## Verification

Validation runs capture their idea and target customer when queued. Board roles receive bounded excerpts of earlier conclusions, and autonomous runs carry the selected goal and constraints through one, three, or five durable rounds. These remain AI conclusions until supported by real-world evidence. A five-round run can make up to 50 task calls before provider fallbacks or retries; the deployment's shared paid-call budget still applies.

Migration V49 preserves existing results but stops unfinished older runs, whose original inputs cannot be reconstructed. Start a new run after upgrading; older runs without saved inputs cannot be retried. Password resets invalidate existing access and refresh tokens. Browser sessions renew expired access tokens automatically and require sign-in again when renewal is rejected.

For a separate local environment using sandbox billing and real provider adapters, follow [Local staging](docs/LOCAL_STAGING.md). `npm run staging:init` preserves existing configuration; `npm run staging:check` blocks incomplete or live-billing configuration before `npm run staging:up` can start it.

Run `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, and `mvn verify` from `backend`. The CI workflow runs these checks on each push and pull request.

Generated graphs, build output, browser captures, and local verification logs are excluded from Git. Historical audits and copied project snapshots belong outside the repository. Refresh the source graph with `powershell -NoProfile -File scripts/update-graph.ps1`; it disables dated backups and uses `.graphifyignore` to keep the index focused on maintained project files.

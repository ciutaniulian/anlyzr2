# Anlyzr alpha

Anlyzr is a business-validation control plane: projects and evidence are persisted, validation runs are durable, and a human must approve a versioned implementation handoff. It does not implement a validated product or claim generated material is real-world evidence.

## Run locally

1. Copy `.env.example` to `.env` and replace `POSTGRES_PASSWORD`, `DATABASE_PASSWORD`, and `JWT_SECRET`. The JWT secret must be random and at least 32 bytes.
2. Start the real stack with `docker compose up --build`.
3. Open `http://localhost:5173`; the API health endpoint is `http://localhost:8080/actuator/health`.

For local development, run the backend with the `dev` Spring profile and the frontend with `VITE_APP_MODE=demo` only when intentionally exercising sample data. `production` is the default runtime mode and uses the HTTP API.

## Safety and product truth

- Production requires a configured JWT secret and PostgreSQL; it does not fall back to demo credentials or sample research.
- AI/provider credentials belong only in backend environment variables. When a provider is unavailable, the API reports an actionable failure rather than returning fabricated results.
- Evidence states are explicit: `candidate`, `sourced`, `corroborated`, and `observed`. Only observed behavioural evidence can unlock the highest validation outcome.
- MCP access is intentionally not advertised as connected until scoped, revocable tokens and audit controls are available.

## Verification

Run `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, and `mvn verify` from `backend`. The CI workflow runs these checks on each push and pull request.

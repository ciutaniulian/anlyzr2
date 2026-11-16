# Project: Anlyzr Reliability & Bedrock Integration

## Architecture
Anlyzr is a full-stack startup validation platform composed of:
1. **Frontend**: Vite + React 19 + TypeScript SPA with Tailwind CSS, custom client-side router (`src/app/routes.ts`), and real-time state hooks (`src/hooks/useProjects.ts`).
2. **Backend**: Spring Boot 3.3.4 (Java 21/27 compatible) control plane orchestrating validation boards and market research.
3. **AI Services**:
   - `dev.anlyzr.controlplane.BedrockBoardTaskProvider`: Generates adversarial critiques for 10 board personas using AWS Bedrock Converse API.
   - `dev.anlyzr.research.BedrockMarketResearchClient` & `MarketResearchEngine`: Conducts live market research with multi-tier fallbacks.
4. **AWS Infrastructure**:
   - CloudFormation stack `anlyzr-test` in `eu-central-1`.
   - EC2 instance `i-0cb7d9d4f26ff8826` (ARM64 t4g.small) running Docker Compose with metadata firewall.
   - ECR repositories for immutable container releases.
   - S3 bucket `anlyzr-test-backupbucket-187cfz81xizo` for backups and deployment artifacts.

## Feature Inventory
| # | Feature | Description | Milestone | Source |
|---|---------|-------------|-----------|--------|
| 1 | Stable Board View Mounting | Prevent workspace unmounting during background `refresh()` when projects exist | M1 | R1 (Survey 1) |
| 2 | Guard `onRunSettled` Trigger | Only trigger settlement callbacks on active transitions, not on historic initial load | M1 | R1 (Survey 1) |
| 3 | First-Class `/boards` Route | Map `/boards` and aliases in `routes.ts` & `App.tsx` with authentication guard | M1 | R1 (Survey 1) |
| 4 | Non-blocking Project Refresh | Prevent flashing loading states in `useProjects.ts` during periodic re-fetches | M1 | R1 (Survey 1) |
| 5 | Active Bedrock Models for Frankfurt | Configure `eu.amazon.nova-lite-v1:0` and `eu.amazon.nova-micro-v1:0` as primary & fallback | M2 | R2 (Survey 2) |
| 6 | Resilient Candidate Fallback Loop | Allow `BedrockBoardTaskProvider` to advance through model candidates on provider/request errors | M2 | R2 (Survey 2) |
| 7 | Market Research Region Property Binding | Bind `anlyzr.research.bedrock.region` to dedicated env var to avoid `AWS_REGION` collision | M2 | R2 (Survey 2) |
| 8 | Multi-Stage Research Fallback | Ensure `MarketResearchEngine` falls back to Tavily and synthetic simulation on Bedrock failure | M2 | R2 (Survey 2) |
| 9 | Robust JSON Markdown Extraction | Support mixed markdown fences and preamble text in `cleanJsonText` | M2 | R2 (Survey 2) |
| 10 | Local Build & Test Verification | Validate 100% passing tests for frontend (Vitest) and backend (Maven) | M3 | R3 (Survey 3) |
| 11 | AWS ARM64 Remote Build & Push | Build and push immutable container images tagged `test-v2` on EC2 via S3 bundle | M4 | R3 (Survey 3) |
| 12 | Service Restart & Live E2E Verification | Update `deployment.env`, restart `anlyzr.service`, verify `/boards` and AI execution via SSM tunnel | M4 | R3 (Survey 3) |

## Milestones
| # | Name | Scope | Dependencies | Status |
|---|------|-------|-------------|--------|
| M1 | Frontend `/boards` & Reload Loop Fix | Resolve circular reload loop, protect workspace DOM from unmounting, add `/boards` route support | none | DONE |
| M2 | Backend AI Models & Bedrock Integration | Update Bedrock model configurations to Nova Lite/Micro, fix candidate fallback loop, fix research region binding, add graceful research fallback, improve JSON extraction | none | DONE |
| M3 | Local Test & Build Verification | Run full local test suite for frontend (445 Vitest tests) and backend (Maven tests & JAR packaging) | M1, M2 | DONE |
| M4 | AWS Private Test Deployment & E2E Verification | Remote ARM64 build on EC2, push `:test-v2` images, update `deployment.env`, restart service, and verify live with `tester@anlyzr.test` | M3 | DONE |

## Interface Contracts
### Frontend Route Contract (`src/app/routes.ts` <-> `src/app/App.tsx`)
- Route type includes `{ name: "boards" }`.
- When accessing `/boards`, authenticated users are routed to their active project's board tab `/projects/{projectId}/board`. Unauthenticated users are redirected to `/login`.
- Subtab alias maps `boards: "board"` and `board: "board"`.

### Workspace Loading Contract (`src/app/App.tsx` <-> `src/hooks/useProjects.ts`)
- Background refreshes of projects do NOT replace the rendered workspace DOM with `<LoadingState />` if `projects.length > 0`.
- Component tree for `<ProjectPage>` and `<ValidationBoardView>` remains mounted across background updates.

### Bedrock Board Provider Contract (`BedrockBoardTaskProvider` <-> `BedrockRuntimeClient`)
- Primary Model: `eu.amazon.nova-lite-v1:0` in `eu-central-1`.
- Fallback Model: `eu.amazon.nova-micro-v1:0` in `eu-central-1`.
- Pricing: input 60000 micros/million, output 240000 micros/million.
- Fallback Loop: Traverses candidates on `ValidationException` (invalid model ID) and `BedrockRuntimeException` (unauthorized / not found).

### Market Research Contract (`MarketResearchEngine` <-> Research Providers)
- Graceful degradation: Bedrock Search -> Tavily Search -> Simulated Market Research.
- Under no circumstances does a failure in external search throw HTTP 503 to the end user.

## Code Layout
- Frontend Source: `src/app/App.tsx`, `src/app/routes.ts`, `src/features/board/ValidationBoardView.tsx`, `src/hooks/useProjects.ts`, `src/features/projects/ProjectPage.tsx`
- Frontend Tests: `src/features/board/ValidationBoardView.test.tsx`, `src/app/routes.test.ts`, `src/app/App.test.tsx`
- Backend Source: `backend/src/main/java/dev/anlyzr/controlplane/BedrockBoardTaskProvider.java`, `backend/src/main/java/dev/anlyzr/controlplane/BoardTaskProvider.java`, `backend/src/main/java/dev/anlyzr/research/MarketResearchEngine.java`, `backend/src/main/resources/application.yml`, `backend/src/main/resources/application-aws-test.yml`
- Backend Tests: `backend/src/test/java/dev/anlyzr/controlplane/BedrockBoardTaskProviderTest.java`, `backend/src/test/java/dev/anlyzr/research/MarketResearchEngineTest.java`
- Deployment & Infra: `docker-compose.aws-test.yml`, `infra/cloudformation-ec2-test.yml`

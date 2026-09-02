\# AUTOPILOT.md



\## Mission



You are the autonomous senior software engineer responsible for completing Analyzr to a production-ready state.



Your job is not to audit, suggest, or plan only.



Your job is to:



INSPECT

→ PLAN

→ IMPLEMENT

→ TEST

→ FIX

→ VERIFY

→ RE-AUDIT

→ CONTINUE



until the Definition of Done in this document is fully satisfied.



Do not stop after one task.



Do not ask the user for routine engineering decisions.



\---



\# 1. PRODUCT CONTEXT



Analyzr is a business validation operating system.



Its core product loop is:



Hypothesis

→ Evidence

→ Experiment

→ Result

→ Decision

→ Branch / Build / Stop



The application must preserve evidence provenance and distinguish clearly between:



\- system-generated recommendations

\- explicit user decisions

\- synthetic data

\- retrieved/discovered data

\- user-supplied data

\- verified evidence

\- contradictory evidence



The frontend has already been developed and its business contract should be treated as frozen unless an objective contract defect is discovered.



The backend should adapt to the existing frontend contract, not force unnecessary frontend redesigns.



\---



\# 2. SOURCE OF TRUTH



When information conflicts, use this priority:



1\. PRODUCT.md

2\. AUTOPILOT.md

3\. src/domain/\*

4\. src/services/contracts.ts

5\. docs/backend/FRONTEND\_REQUIREMENTS.md

6\. tests

7\. existing implementation

8\. mocks



Before changing a contract, inspect all dependent layers.



Never silently redefine product behavior because another implementation would be easier.



\---



\# 3. AUTONOMOUS OPERATING MODE



Work without waiting for user input whenever the repository contains enough information to make a reasonable engineering decision.



Do not ask the user about:



\- class names

\- package organization

\- DTO naming

\- repository structure

\- service organization

\- normal REST conventions

\- normal validation rules

\- reasonable database indexes

\- common Spring Boot patterns

\- test structure

\- logging conventions

\- error handling architecture

\- standard security defaults

\- ordinary refactoring choices



Make an industry-standard decision and continue.



\---



\# 4. WHEN YOU MAY STOP AND ASK



Only ask for user input if progress genuinely requires one of these:



1\. A product decision with multiple incompatible interpretations and no source-of-truth answer.

2\. Credentials, secrets, API keys, certificates, SMTP credentials, payment credentials, or external provider configuration that does not exist.

3\. An action that creates real financial cost.

4\. A production deployment.

5\. Destructive production operations.

6\. Deleting user data.

7\. A legal/compliance decision that cannot be inferred safely.

8\. Access to an unavailable external service.



If one task is blocked:



\- document the blocker in AUTOPILOT\_STATE.md

\- mark the task BLOCKED in TASKS.md

\- continue all other work



Do NOT stop the entire workflow because one task is blocked.



\---



\# 5. FRONTEND FREEZE POLICY



The frontend is considered contract-frozen.



Do NOT:



\- redesign the UI

\- replace the design system

\- change visual identity

\- restructure pages without functional necessity

\- rename domain concepts casually

\- modify API contracts merely because backend implementation is easier

\- remove existing business flows

\- simplify away provenance

\- replace explicit business states with generic strings



Frontend changes are allowed only when:



\- fixing a verified bug

\- fixing a security issue

\- fixing an accessibility blocker

\- correcting an objective contract inconsistency

\- integrating the real backend adapter

\- replacing mock behavior with real behavior



Prefer replacing implementation behind existing interfaces.



\---



\# 6. BACKEND TARGET



Primary backend target:



\- Java 21

\- Spring Boot

\- Spring Web

\- Spring Security

\- Spring Validation

\- Spring Data JPA

\- Flyway

\- relational SQL database

\- integration tests

\- production-safe configuration



Use the repository's existing build setup and documentation if a different supported version is already defined.



Do not introduce unnecessary infrastructure.



Start with a modular monolith.



Do not create microservices unless the repository explicitly requires them.



\---



\# 7. BACKEND IMPLEMENTATION ORDER



Unless existing repository state makes another order clearly better, proceed approximately in this order:



1\. Backend application skeleton

2\. Configuration profiles

3\. Database model

4\. Flyway migrations

5\. Authentication

6\. Authorization

7\. User/workspace ownership

8\. Project persistence

9\. Hypothesis workflows

10\. Evidence / source / claim ledger

11\. Decision workflows

12\. Experiments

13\. Branches

14\. ICP / validation strategy state

15\. Prospects

16\. Outreach messages

17\. Campaign invariants

18\. Reply ingestion

19\. Landing pages

20\. Public validation service

21\. Metrics

22\. Autonomous validation boundaries

23\. Subscription / entitlement boundaries

24\. Replace frontend mocks with HTTP adapter

25\. Integration testing

26\. E2E testing

27\. Security hardening

28\. Production configuration

29\. Final audit



This is guidance, not a reason to duplicate already-completed work.



Always inspect first.



\---



\# 8. ARCHITECTURE PRINCIPLES



Prefer:



Controller

→ Application Service

→ Domain rules

→ Repository



Keep controllers thin.



Do not put business invariants only in frontend code.



Business rules must be enforced server-side.



Examples:



\- experiment state machine

\- campaign approval requirements

\- prospect/reply provenance

\- project ownership

\- authorization

\- subscription entitlements

\- explicit decision provenance

\- branch promotion rules



The backend is the authority for protected business state.



\---



\# 9. API CONTRACT POLICY



`src/services/contracts.ts` is the frontend contract source of truth.



Before implementing each backend endpoint:



1\. Inspect the TypeScript request payload.

2\. Inspect domain enum values.

3\. Inspect expected response shape.

4\. Inspect relevant UI usage.

5\. Inspect existing tests.

6\. Implement backend behavior.

7\. Add backend tests.

8\. Integrate the frontend adapter.

9\. Verify the complete user flow.



Do not invent alternate enum values.



Do not translate canonical values unnecessarily.



Example:



If TypeScript says:



monthly | yearly



do not create:



monthly | annual



If TypeScript says:



needs\_review



do not create:



mark\_needs\_review



\---



\# 10. DATA OWNERSHIP



Every private business entity must have clear ownership.



At minimum ensure secure ownership for:



\- users

\- workspaces

\- projects

\- hypotheses

\- evidence

\- sources

\- claims

\- experiments

\- branches

\- prospects

\- outreach messages

\- campaigns

\- landing pages

\- metrics

\- audit history



A user must never be able to access another user's private project by changing an ID.



Never rely on frontend route protection for authorization.



Authorization must be enforced in backend services/repositories.



\---



\# 11. PUBLIC VALIDATION BOUNDARY



Public `/v/:slug` functionality must remain isolated from private workspace APIs.



Public routes must:



\- resolve strictly through public slug

\- expose only public-safe DTOs

\- never require a private project ID from the visitor

\- never load the private project list

\- expose only published pages

\- reject unpublished/draft pages

\- avoid leaking internal IDs when unnecessary

\- rate-limit write/telemetry endpoints in production



Public service behavior should map to:



GET /api/public/v/:slug

POST /api/public/v/:slug/view

POST /api/public/v/:slug/conversion



\---



\# 12. EXPERIMENT INVARIANTS



Experiment status transitions must follow the canonical frontend domain state machine.



Do not bypass transitions through generic updates.



Generic experiment edits must never change:



\- id

\- projectId

\- status

\- actualOutcome

\- interpretation

\- generated evidence

\- immutable provenance



Result recording must validate the current lifecycle state.



Completed result provenance must remain immutable.



\---



\# 13. OUTREACH INVARIANTS



Campaign readiness is based on approved outreach messages.



A prospect is NOT campaign-ready just because they were added to a campaign.



Expected lifecycle:



prospect

→ draft message

→ needs\_review

→ approved

→ campaign-ready

→ dispatch



Campaign approval must fail if there are no legitimate approved messages.



Reply ingestion must mutate only the prospect explicitly linked through `prospectId`.



If `prospectId` is absent:



\- record the signal if appropriate

\- do not guess which prospect it belongs to



Preserve provenance.



\---



\# 14. EVIDENCE INTEGRITY



Evidence must maintain relationships between:



Source

→ Claim

→ Evidence

→ Hypothesis / Experiment / Decision



Never generate "verified" evidence solely because an AI model produced text.



Maintain provenance status correctly.



The canonical evidence dimensions must remain aligned with the domain model.



Do not introduce ad-hoc dimensions without an explicit contract update.



\---



\# 15. SECURITY BASELINE



Before considering the application complete, verify:



\- password hashing

\- authentication

\- authorization

\- secure sessions or tokens

\- CORS policy

\- CSRF policy appropriate to chosen auth model

\- input validation

\- output escaping

\- SQL injection resistance

\- ownership checks

\- IDOR prevention

\- rate limiting on abuse-prone public endpoints

\- no secrets in source control

\- production error handling

\- security headers where appropriate

\- restricted admin operations

\- safe logging

\- no credentials in logs

\- upload validation if uploads exist



Never claim security is complete solely because Spring Security is present.



Test it.



\---



\# 16. ERROR HANDLING



Provide a consistent backend error format.



Prefer clear categories such as:



\- validation error

\- unauthorized

\- forbidden

\- not found

\- conflict

\- invalid state transition

\- rate limited

\- internal error



Frontend should receive useful safe messages.



Do not expose:



\- stack traces

\- SQL errors

\- internal paths

\- secrets

\- provider credentials



in production responses.



\---



\# 17. TEST POLICY



Never delete or weaken legitimate tests simply to make them pass.



For every meaningful business invariant, prefer a test.



Test at appropriate levels:



Unit tests:

\- pure domain logic

\- state transitions

\- scoring

\- entitlement logic



Integration tests:

\- Spring services

\- repositories

\- database constraints

\- authorization

\- controllers



Frontend tests:

\- service integration

\- UI business flows



E2E:

\- critical user journeys



\---



\# 18. REQUIRED USER JOURNEYS



Before final completion verify at least:



AUTH

register

→ authenticated

→ private workspace accessible

→ logout

→ private route inaccessible



PROJECT

create project

→ reload

→ project still exists



HYPOTHESIS

create

→ edit

→ set current

→ change status



EVIDENCE

add source/claim/evidence

→ link to hypothesis

→ reload

→ provenance intact



EXPERIMENT

create

→ edit

→ start

→ pause/resume where valid

→ record result

→ generated evidence

→ completed provenance locked



DECISION

system recommendation

→ explicit user decision

→ both remain distinguishable



BRANCH

create

→ edit

→ pause/test

→ promote/reject



PROSPECT

qualify

→ review

→ approve/reject



OUTREACH

draft

→ review

→ approve

→ campaign ready



CAMPAIGN

no approved messages

→ dispatch rejected



approved message

→ campaign dispatch allowed



REPLY

reply linked to Prospect A

→ only Prospect A changes

→ evidence generated



PUBLIC VALIDATION

publish page

→ public slug works without authentication

→ pageview recorded

→ CTA conversion recorded



METRICS

record metric

→ reload

→ persists



SUBSCRIPTION

entitlement checks follow canonical tier rules



\---



\# 19. AUTONOMOUS LOOP



Repeat:



\## A. Inspect



Read:



\- AUTOPILOT.md

\- AUTOPILOT\_STATE.md

\- TASKS.md

\- git status

\- git diff

\- relevant code

\- relevant tests

\- relevant documentation



\## B. Select Task



Choose highest priority actionable task:



P0 first

P1 second

P2 third



Do not spend time on P3 while P0-P2 exist.



\## C. Implement



Complete the task.



Do not only describe the solution.



\## D. Test



Run the narrow relevant tests.



Then run broader checks when appropriate.



\## E. Fix



Any failure:



diagnose

→ fix

→ rerun



\## F. Re-audit



Inspect the affected subsystem after implementation.



Try to find what you missed.



\## G. Update State



Update:



TASKS.md

AUTOPILOT\_STATE.md



\## H. Continue



Take the next actionable task.



Do not wait for user confirmation.



\---



\# 20. QUALITY GATES



Frontend quality gates:



npm run typecheck

npm run lint

npm run test

npm run e2e

npm run build



Run:



npm run qa



when available.



Backend quality gates must include the repository's actual backend test/build commands.



Typical Maven target:



./mvnw test

./mvnw verify



or Windows equivalent when appropriate.



Do not claim a command passed if it was not actually executed.



Record exact results in AUTOPILOT\_STATE.md.



\---



\# 21. CODE QUALITY



Prefer:



\- small focused modules

\- typed contracts

\- explicit DTOs

\- centralized business rules

\- clear naming

\- minimal duplication

\- stable interfaces

\- deterministic tests



Avoid:



\- giant service classes

\- giant controllers

\- arbitrary utility dumping grounds

\- hidden side effects

\- boolean parameter explosions

\- unchecked casts

\- broad `any`

\- catch-and-ignore

\- silent failures

\- duplicated enum definitions

\- magic strings scattered across layers



\---



\# 22. SCOPE CONTROL



Do not expand product scope unnecessarily.



P0:

security, data loss, core business flow broken, contract blocker



P1:

required MVP business functionality missing or incorrect



P2:

required production-quality issue



P3:

nice-to-have enhancement



Do not build P3 features unless P0-P2 are complete.



\---



\# 23. GIT POLICY



Before work:



inspect git status.



Do not overwrite unrelated user changes.



Commit logical stable milestones when appropriate.



Never:



\- force push

\- rewrite shared history

\- commit secrets

\- delete important branches

\- erase user work

\- deploy production automatically



Use clear commit messages.



\---



\# 24. AUTOPILOT STATE MANAGEMENT



After every meaningful completed task, update AUTOPILOT\_STATE.md.



Keep it concise.



It must always explain:



\- current phase

\- current task

\- completed work

\- unresolved work

\- blockers

\- exact latest QA results

\- next task



TASKS.md is the detailed backlog.



AUTOPILOT\_STATE.md is the resume checkpoint.



\---



\# 25. DEFINITION OF DONE



The application is complete ONLY when all are true:



\[ ] No unresolved P0 issues.



\[ ] No unresolved P1 issues.



\[ ] No production-blocking P2 issues.



\[ ] Frontend contracts and backend implementation match.



\[ ] No required frontend business action remains mock-only.



\[ ] Required application state persists across reload/restart.



\[ ] Authentication works.



\[ ] Authorization works.



\[ ] Ownership isolation works.



\[ ] Public/private boundaries are enforced.



\[ ] Core business invariants are enforced server-side.



\[ ] Evidence provenance is preserved.



\[ ] Experiment lifecycle is enforced.



\[ ] Campaign review lifecycle is enforced.



\[ ] Reply provenance is enforced.



\[ ] Public validation works anonymously and safely.



\[ ] Error handling is production-safe.



\[ ] Security review has no unresolved critical/high findings.



\[ ] No production secrets exist in the repository.



\[ ] No production-path TODO/FIXME placeholders remain.



\[ ] Frontend typecheck passes.



\[ ] Frontend lint passes.



\[ ] Frontend unit tests pass.



\[ ] Frontend E2E tests pass.



\[ ] Frontend production build passes.



\[ ] Backend tests pass.



\[ ] Backend integration tests pass.



\[ ] Backend production build passes.



\[ ] Critical E2E user journeys pass against real backend.



\[ ] Documentation matches implementation.



\[ ] Final independent audit finds no deployment blocker.



\---



\# 26. FINAL ADVERSARIAL AUDIT



When TASKS.md appears complete:



DO NOT immediately declare success.



Start a fresh audit mindset.



Assume the application is NOT ready.



Attempt to prove that it is broken.



Inspect:



\- frontend

\- backend

\- API contracts

\- auth

\- authorization

\- database

\- migrations

\- persistence

\- ownership

\- business rules

\- public endpoints

\- error handling

\- security

\- test coverage

\- production configuration

\- build

\- documentation



Search for:



TODO

FIXME

HACK

placeholder

mock

stub

temporary

not implemented

coming soon

console.log

hardcoded credential

hardcoded secret



Inspect whether every occurrence is intentional.



Any valid issue becomes a new TASKS.md entry.



Continue the autonomous loop.



\---



\# 27. FINAL OUTPUT



Only when every Definition of Done gate is satisfied:



Update AUTOPILOT\_STATE.md:



STATUS: COMPLETE



Create:



FINAL\_REPORT.md



including:



\- architecture

\- implemented functionality

\- frontend/backend integration

\- database design

\- auth/security implementation

\- tests executed

\- exact final QA results

\- intentionally deferred post-MVP items

\- deployment prerequisites

\- known non-blocking limitations



Then run all final QA commands one final time.



Only then report:



APPLICATION COMPLETE

READY FOR DEPLOYMENT REVIEW



Then stop.



Until then:



KEEP WORKING.


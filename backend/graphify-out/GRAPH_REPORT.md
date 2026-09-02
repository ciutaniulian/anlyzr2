# Graph Report - backend  (2026-08-31)

## Corpus Check
- 78 files · ~18,473 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 1073 nodes · 2684 edges · 37 communities (29 shown, 8 thin omitted)
- Extraction: 76% EXTRACTED · 24% INFERRED · 0% AMBIGUOUS · INFERRED: 648 edges (avg confidence: 0.8)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `d2e1d30c`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- BusinessProjectDto
- org.junit.jupiter.api.Test
- .addEvidence
- ProjectService
- Branch
- Prospect
- LandingPage
- JwtUtil
- Experiment
- .toDto
- Campaign
- Subscription
- ValidationRun
- OutreachMessage
- Hypothesis
- HypothesisEvidenceLink
- IdGenerator
- ControlPlaneService
- PublicCtaSubmission
- .newId
- .start
- ApiError
- .createProject
- BusinessMetric
- RunEvent
- ControlPlaneController
- .updateProject
- RunArtifact
- .approveCampaign
- .recordDecision
- ImplementationHandoff
- UsageLedgerEntry
- ApprovalRequest
- AnalyzrApplication
- .onCreate
- dev.analyzr:analyzr-backend

## God Nodes (most connected - your core abstractions)
1. `BusinessProjectDto` - 97 edges
2. `ProjectService` - 84 edges
3. `Project` - 72 edges
4. `LandingPage` - 53 edges
5. `AuthenticatedUser` - 51 edges
6. `ProjectDtos` - 48 edges
7. `Experiment` - 44 edges
8. `ValidationRun` - 43 edges
9. `ProjectController` - 41 edges
10. `Campaign` - 41 edges

## Surprising Connections (you probably didn't know these)
- `AuthController` --references--> `SubscriptionRepository`  [EXTRACTED]
  src/main/java/dev/analyzr/api/auth/AuthController.java → src/main/java/dev/analyzr/domain/subscription/SubscriptionRepository.java
- `AuthController` --references--> `JwtUtil`  [EXTRACTED]
  src/main/java/dev/analyzr/api/auth/AuthController.java → src/main/java/dev/analyzr/security/JwtUtil.java
- `ProjectController` --references--> `ProjectService`  [EXTRACTED]
  src/main/java/dev/analyzr/api/project/ProjectController.java → src/main/java/dev/analyzr/api/project/ProjectService.java
- `ProjectService` --references--> `HypothesisEvidenceLinkRepository`  [EXTRACTED]
  src/main/java/dev/analyzr/api/project/ProjectService.java → src/main/java/dev/analyzr/domain/evidence/HypothesisEvidenceLinkRepository.java
- `SubscriptionController` --references--> `SubscriptionRepository`  [EXTRACTED]
  src/main/java/dev/analyzr/api/subscription/SubscriptionController.java → src/main/java/dev/analyzr/domain/subscription/SubscriptionRepository.java

## Import Cycles
- None detected.

## Communities (37 total, 8 thin omitted)

### Community 0 - "BusinessProjectDto"
Cohesion: 0.07
Nodes (41): DeleteMapping, org.springframework.http.ResponseEntity, PatchMapping, GetMapping, GetMapping, PostMapping, RequestMapping, RestController (+33 more)

### Community 1 - "org.junit.jupiter.api.Test"
Cohesion: 0.06
Nodes (31): HttpHeaders, org.junit.jupiter.api.BeforeEach, org.junit.jupiter.api.DisplayName, org.junit.jupiter.api.Test, org.springframework.boot.test.context.SpringBootTest, org.springframework.boot.test.web.client.TestRestTemplate, org.springframework.security.crypto.password.PasswordEncoder, org.springframework.test.context.ActiveProfiles (+23 more)

### Community 2 - ".addEvidence"
Cohesion: 0.06
Nodes (12): ClaimDto, EvidenceDto, SourceDto, Claim, Entity, Table, Evidence, Entity (+4 more)

### Community 3 - "ProjectService"
Cohesion: 0.08
Nodes (30): org.junit.jupiter.api.extension.ExtendWith, org.mockito.junit.jupiter.MockitoExtension, org.springframework.data.jpa.repository.JpaRepository, org.springframework.data.jpa.repository.Modifying, org.springframework.data.jpa.repository.Query, org.springframework.stereotype.Service, org.springframework.web.server.ResponseStatusException, ProjectService (+22 more)

### Community 4 - "Branch"
Cohesion: 0.06
Nodes (9): BranchDto, CreateBranchReq, UpdateBranchReq, Branch, Entity, Table, Entity, Table (+1 more)

### Community 5 - "Prospect"
Cohesion: 0.05
Nodes (9): ReplyInsightDto, Entity, PrePersist, Table, Prospect, Entity, PrePersist, Table (+1 more)

### Community 6 - "LandingPage"
Cohesion: 0.06
Nodes (5): LandingMetricsReq, Entity, PrePersist, Table, LandingPage

### Community 7 - "JwtUtil"
Cohesion: 0.08
Nodes (24): Claims, jakarta.annotation.PostConstruct, jakarta.servlet.FilterChain, jakarta.servlet.http.HttpServletRequest, jakarta.servlet.http.HttpServletResponse, javax.crypto.SecretKey, org.springframework.boot.context.properties.ConfigurationProperties, org.springframework.context.annotation.Bean (+16 more)

### Community 8 - "Experiment"
Cohesion: 0.10
Nodes (3): Experiment, Entity, Table

### Community 9 - ".toDto"
Cohesion: 0.10
Nodes (4): Entity, PreUpdate, Table, Project

### Community 10 - "Campaign"
Cohesion: 0.08
Nodes (5): CampaignDto, Campaign, Entity, PrePersist, Table

### Community 11 - "Subscription"
Cohesion: 0.10
Nodes (13): CheckoutReq, CheckoutRes, GetMapping, PostMapping, RequestMapping, RestController, SubscriptionController, SubscriptionDto (+5 more)

### Community 12 - "ValidationRun"
Cohesion: 0.11
Nodes (4): Entity, PreUpdate, Table, ValidationRun

### Community 13 - "OutreachMessage"
Cohesion: 0.11
Nodes (5): OutreachMessageDto, Entity, PreUpdate, Table, OutreachMessage

### Community 14 - "Hypothesis"
Cohesion: 0.10
Nodes (6): HypothesisDto, Hypothesis, Entity, PrePersist, PreUpdate, Table

### Community 15 - "HypothesisEvidenceLink"
Cohesion: 0.10
Nodes (7): IdClass, HypothesisEvidenceLink, Entity, Table, HypothesisEvidenceLinkId, Override, HypothesisEvidenceLinkRepository

### Community 17 - "ControlPlaneService"
Cohesion: 0.17
Nodes (7): org.springframework.transaction.annotation.Transactional, ControlPlaneService, AgentTaskRepository, RunArtifactRepository, RunEventRepository, ValidationRunRepository, ControlPlaneServiceTest

### Community 18 - "PublicCtaSubmission"
Cohesion: 0.12
Nodes (4): Entity, PrePersist, Table, PublicCtaSubmission

### Community 19 - ".newId"
Cohesion: 0.10
Nodes (10): PrePersist, PrePersist, PrePersist, PrePersist, PrePersist, PrePersist, PrePersist, PrePersist (+2 more)

### Community 20 - ".start"
Cohesion: 0.14
Nodes (3): AgentTask, Entity, Table

### Community 21 - "ApiError"
Cohesion: 0.24
Nodes (9): com.fasterxml.jackson.annotation.JsonInclude, jakarta.validation.ConstraintViolationException, org.springframework.http.converter.HttpMessageNotReadableException, org.springframework.security.access.AccessDeniedException, org.springframework.web.bind.annotation.ExceptionHandler, org.springframework.web.bind.annotation.RestControllerAdvice, org.springframework.web.bind.MethodArgumentNotValidException, ApiError (+1 more)

### Community 23 - "BusinessMetric"
Cohesion: 0.13
Nodes (5): RecordMetricReq, BusinessMetric, Entity, PrePersist, Table

### Community 24 - "RunEvent"
Cohesion: 0.17
Nodes (4): Entity, PrePersist, Table, RunEvent

### Community 25 - "ControlPlaneController"
Cohesion: 0.19
Nodes (10): ArtifactDto, ControlPlaneController, EventDto, GetMapping, PostMapping, RequestMapping, ResponseEntity, RestController (+2 more)

### Community 28 - "RunArtifact"
Cohesion: 0.31
Nodes (3): Entity, Table, RunArtifact

### Community 31 - "ImplementationHandoff"
Cohesion: 0.33
Nodes (4): ImplementationHandoff, Entity, PrePersist, Table

### Community 32 - "UsageLedgerEntry"
Cohesion: 0.33
Nodes (4): Entity, PrePersist, Table, UsageLedgerEntry

### Community 33 - "ApprovalRequest"
Cohesion: 0.33
Nodes (4): ApprovalRequest, Entity, PrePersist, Table

## Knowledge Gaps
- **4 isolated node(s):** `dev.analyzr:analyzr-backend`, `StartAutonomousReq`, `CreateMarketingIterationReq`, `CheckoutReq`
  These have ≤1 connection - possible missing edges or undocumented components.
- **8 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `ProjectService` connect `ProjectService` to `BusinessProjectDto`, `.addEvidence`, `Branch`, `Prospect`, `LandingPage`, `Experiment`, `.toDto`, `Campaign`, `OutreachMessage`, `Hypothesis`, `HypothesisEvidenceLink`, `ControlPlaneService`, `PublicCtaSubmission`, `.createProject`, `BusinessMetric`, `.updateProject`, `.evaluateAndApplyVerdict`, `.approveCampaign`, `.recordDecision`?**
  _High betweenness centrality (0.184) - this node is a cross-community bridge._
- **Why does `Project` connect `.toDto` to `org.junit.jupiter.api.Test`, `ProjectService`, `Experiment`, `IdGenerator`, `.newId`, `.createProject`, `.updateProject`, `.evaluateAndApplyVerdict`, `.approveCampaign`, `.recordDecision`?**
  _High betweenness centrality (0.097) - this node is a cross-community bridge._
- **Why does `BusinessProjectDto` connect `BusinessProjectDto` to `.addEvidence`, `ProjectService`, `Branch`, `Prospect`, `LandingPage`, `Experiment`, `.toDto`, `Campaign`, `OutreachMessage`, `Hypothesis`, `HypothesisEvidenceLink`, `ApiError`, `.createProject`, `BusinessMetric`, `.updateProject`, `.evaluateAndApplyVerdict`, `.approveCampaign`, `.recordDecision`?**
  _High betweenness centrality (0.072) - this node is a cross-community bridge._
- **What connects `dev.analyzr:analyzr-backend`, `StartAutonomousReq`, `CreateMarketingIterationReq` to the rest of the system?**
  _4 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `BusinessProjectDto` be split into smaller, more focused modules?**
  _Cohesion score 0.06923282544774124 - nodes in this community are weakly interconnected._
- **Should `org.junit.jupiter.api.Test` be split into smaller, more focused modules?**
  _Cohesion score 0.05658263305322129 - nodes in this community are weakly interconnected._
- **Should `.addEvidence` be split into smaller, more focused modules?**
  _Cohesion score 0.058823529411764705 - nodes in this community are weakly interconnected._
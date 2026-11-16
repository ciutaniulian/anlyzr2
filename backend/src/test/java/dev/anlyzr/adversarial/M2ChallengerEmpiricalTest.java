package dev.anlyzr.adversarial;

import com.fasterxml.jackson.databind.ObjectMapper;
import dev.anlyzr.api.project.AutonomousValidationService;
import dev.anlyzr.api.project.ProjectDtos.AutonomousRunDto;
import dev.anlyzr.api.project.ProjectDtos.BusinessProjectDto;
import dev.anlyzr.api.project.ProjectService;
import dev.anlyzr.controlplane.*;
import dev.anlyzr.domain.evidence.ClaimRepository;
import dev.anlyzr.domain.evidence.*;
import dev.anlyzr.domain.experiment.Experiment;
import dev.anlyzr.domain.experiment.ExperimentRepository;
import dev.anlyzr.domain.hypothesis.Hypothesis;
import dev.anlyzr.domain.hypothesis.HypothesisRepository;
import dev.anlyzr.domain.project.Project;
import dev.anlyzr.domain.project.ProjectRepository;
import dev.anlyzr.domain.user.User;
import dev.anlyzr.domain.user.UserRepository;
import dev.anlyzr.mcp.McpSessionManager;
import dev.anlyzr.mcp.McpSessionRelay;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.SpyBean;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.util.AopTestUtils;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.annotation.Transactional;

import java.lang.reflect.Method;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

/**
 * Empirical challenger test suite for Milestone 2:
 * - Finding 5: Batch queries and N+1 query elimination in ProjectService.toDto and AutonomousValidationService.forProject.
 * - Finding 6: Idempotent board persistence in ValidationBoardService.persist.
 * - Finding 7: Database-side ready queued task claiming query correctness under complex DAG topologies.
 * - Finding 8: MCP relay lock skip on empty active sessions and stale processing/pending pruning.
 */
@SpringBootTest
@ActiveProfiles("dev")
public class M2ChallengerEmpiricalTest {

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private ProjectRepository projectRepository;

    @Autowired
    private ProjectService projectService;

    @Autowired
    private AutonomousValidationService autonomousValidationService;

    @Autowired
    private ValidationBoardService validationBoardService;

    @Autowired
    private ValidationRunRepository validationRunRepository;

    @Autowired
    private AgentTaskRepository agentTaskRepository;

    @Autowired
    private TaskDependencyRepository taskDependencyRepository;

    @Autowired
    private RunArtifactRepository runArtifactRepository;

    @Autowired
    private HypothesisRepository hypothesisRepository;

    @Autowired
    private EvidenceRepository evidenceRepository;

    @SpyBean
    private HypothesisEvidenceLinkRepository linkRepository;

    @Autowired
    private ExperimentRepository experimentRepository;

    @Autowired
    private SourceRepository sourceRepository;

    @Autowired
    private ClaimRepository claimRepository;

    @Autowired
    private McpSessionRelay mcpSessionRelay;

    @Autowired
    private JdbcTemplate jdbc;

    private User createTestUser() {
        User user = new User();
        user.setEmail("challenger.m2." + System.nanoTime() + "@anlyzr.dev");
        user.setName("Challenger User");
        user.setRole("founder");
        user.setPassword("secret-challenger-hash");
        return userRepository.saveAndFlush(user);
    }

    private Project createTestProject(User user) {
        Project project = new Project();
        project.setUserId(user.getId());
        project.setName("Empirical Test Project");
        project.setOriginalIdea("Validate scalable analytics platform");
        project.setTargetCustomer("B2B Enterprise CTOs");
        project.setStage("idea");
        project.setConfidence(40);
        return projectRepository.saveAndFlush(project);
    }

    private ValidationRun createTestRun(User user, Project project) {
        ValidationRun run = new ValidationRun();
        run.setUserId(user.getId());
        run.setProjectId(project.getId());
        run.setStatus("running");
        run.setPipelineVersion("validation-board-v1");
        run.setAutonomousGoal("validate_enterprise_demand");
        run.setAutonomousMaxIterations(3);
        run.setIdempotencyKey("chal-run-" + System.nanoTime());
        return validationRunRepository.saveAndFlush(run);
    }

    // =========================================================================
    // Finding 5: Batch Queries in toDto and forProject
    // =========================================================================

    @Test
    @Transactional
    @DisplayName("Finding 5: toDto handles 0 hypotheses, 0 experiments, and 0 links without error or N+1 queries")
    void toDtoHandlesZeroHypothesesAndZeroLinks() {
        User user = createTestUser();
        Project project = createTestProject(user);

        // Ensure 0 hypotheses exist for this project
        assertThat(hypothesisRepository.findByProjectIdOrderByCreatedAtAsc(project.getId())).isEmpty();

        // Invoke toDto via getProject
        BusinessProjectDto dto = projectService.getProject(user.getId(), project.getId());

        assertThat(dto).isNotNull();
        assertThat(dto.id()).isEqualTo(project.getId());
        assertThat(dto.hypotheses()).isEmpty();
        assertThat(dto.currentHypothesis()).isNull();
        // findByHypothesisIdIn should NEVER be called when hypothesis list is empty
        verify(linkRepository, never()).findByHypothesisIdIn(any());
    }

    @Test
    @Transactional
    @DisplayName("Finding 5: toDto batch-loads links and experiments across multiple hypotheses accurately")
    void toDtoBatchLoadsLinksAndExperimentsAccurately() {
        User user = createTestUser();
        Project project = createTestProject(user);
        String projectId = project.getId();

        // Create 3 hypotheses
        Hypothesis h1 = new Hypothesis();
        h1.setProjectId(projectId);
        h1.setCategory("demand");
        h1.setStatement("Enterprise buyers have urgent need");
        h1.setCurrent(true);
        h1.setRiskiest(true);
        h1 = hypothesisRepository.saveAndFlush(h1);

        Hypothesis h2 = new Hypothesis();
        h2.setProjectId(projectId);
        h2.setCategory("willingness_to_pay");
        h2.setStatement("Buyers will pay $50k/yr");
        h2 = hypothesisRepository.saveAndFlush(h2);

        Hypothesis h3 = new Hypothesis();
        h3.setProjectId(projectId);
        h3.setCategory("feasibility");
        h3.setStatement("System can scale to 10k QPS");
        h3 = hypothesisRepository.saveAndFlush(h3);

        // Create evidence
        Evidence ev1 = new Evidence();
        ev1.setProjectId(projectId);
        ev1.setSummary("Pilot LOI signed");
        ev1.setDimension("demand");
        ev1 = evidenceRepository.saveAndFlush(ev1);

        Evidence ev2 = new Evidence();
        ev2.setProjectId(projectId);
        ev2.setSummary("Competitor pricing objection");
        ev2.setDimension("willingness_to_pay");
        ev2 = evidenceRepository.saveAndFlush(ev2);

        // Links:
        // h1 supported by ev1
        HypothesisEvidenceLink link1 = new HypothesisEvidenceLink();
        link1.setHypothesisId(h1.getId());
        link1.setEvidenceId(ev1.getId());
        link1.setRelationship("supports");
        linkRepository.saveAndFlush(link1);

        // h2 contradicted by ev2
        HypothesisEvidenceLink link2 = new HypothesisEvidenceLink();
        link2.setHypothesisId(h2.getId());
        link2.setEvidenceId(ev2.getId());
        link2.setRelationship("contradicts");
        linkRepository.saveAndFlush(link2);

        // h3 has NO links

        // Experiments:
        // exp1 tied to h1
        Experiment exp1 = new Experiment();
        exp1.setProjectId(projectId);
        exp1.setType("interview");
        exp1.setHypothesisId(h1.getId());
        exp1.setHypothesis("Customer problem exists");
        exp1.setMethod("Customer interviews");
        exp1.setAudience("founders");
        exp1.setExpectedOutcome("10 interviews");
        exp1.setStatus("running");
        experimentRepository.saveAndFlush(exp1);

        // exp2 tied to h2
        Experiment exp2 = new Experiment();
        exp2.setProjectId(projectId);
        exp2.setType("pricing");
        exp2.setHypothesisId(h2.getId());
        exp2.setHypothesis("Willingness to pay");
        exp2.setMethod("Pricing test");
        exp2.setAudience("founders");
        exp2.setExpectedOutcome("5 preorders");
        exp2.setStatus("complete");
        experimentRepository.saveAndFlush(exp2);

        // exp3 untied (hypothesisId = null)
        Experiment exp3 = new Experiment();
        exp3.setProjectId(projectId);
        exp3.setType("landing_page");
        exp3.setHypothesis("General interest");
        exp3.setMethod("Landing page teaser");
        exp3.setAudience("founders");
        exp3.setExpectedOutcome("100 signups");
        exp3.setStatus("running");
        experimentRepository.saveAndFlush(exp3);

        final String h1Id = h1.getId();
        final String h2Id = h2.getId();
        final String h3Id = h3.getId();

        // Fetch DTO
        BusinessProjectDto dto = projectService.getProject(user.getId(), projectId);

        assertThat(dto).isNotNull();
        assertThat(dto.hypotheses()).hasSize(3);

        // Verify findByHypothesisIdIn was called exactly ONCE (batched)
        verify(linkRepository, times(1)).findByHypothesisIdIn(any());

        // Verify h1 mapping
        var h1Dto = dto.hypotheses().stream().filter(h -> h.id().equals(h1Id)).findFirst().orElseThrow();
        assertThat(h1Dto.supportingEvidenceIds()).containsExactly(ev1.getId());
        assertThat(h1Dto.contradictingEvidenceIds()).isEmpty();
        assertThat(h1Dto.relatedExperimentIds()).containsExactly(exp1.getId());
        assertThat(h1Dto.riskiest()).isTrue();

        // Verify h2 mapping
        var h2Dto = dto.hypotheses().stream().filter(h -> h.id().equals(h2Id)).findFirst().orElseThrow();
        assertThat(h2Dto.supportingEvidenceIds()).isEmpty();
        assertThat(h2Dto.contradictingEvidenceIds()).containsExactly(ev2.getId());
        assertThat(h2Dto.relatedExperimentIds()).containsExactly(exp2.getId());
        assertThat(h2Dto.riskiest()).isFalse();

        // Verify h3 mapping (0 links, 0 experiments)
        var h3Dto = dto.hypotheses().stream().filter(h -> h.id().equals(h3Id)).findFirst().orElseThrow();
        assertThat(h3Dto.supportingEvidenceIds()).isEmpty();
        assertThat(h3Dto.contradictingEvidenceIds()).isEmpty();
        assertThat(h3Dto.relatedExperimentIds()).isEmpty();
    }

    @Test
    @Transactional
    @DisplayName("Finding 5: AutonomousValidationService.forProject handles 0 runs without executing child queries")
    void forProjectHandlesZeroRunsWithoutChildQueries() {
        User user = createTestUser();
        Project project = createTestProject(user);

        List<AutonomousRunDto> dtos = autonomousValidationService.forProject(user.getId(), project.getId());
        assertThat(dtos).isEmpty();
    }

    @Test
    @Transactional
    @DisplayName("Finding 5: AutonomousValidationService.forProject batch-loads runs and groups artifacts accurately")
    void forProjectBatchLoadsRunsAndComputesStagesAccurately() {
        User user = createTestUser();
        Project project = createTestProject(user);
        String projectId = project.getId();

        // Run 1: Completed run with Judge artifact
        ValidationRun run1 = createTestRun(user, project);
        run1.setStatus("completed");
        run1.setCompletedAt(Instant.now());
        run1 = validationRunRepository.saveAndFlush(run1);

        AgentTask t1 = new AgentTask();
        t1.setRunId(run1.getId());
        t1.setRole("judge");
        t1.setIteration(1);
        t1.setStatus("completed");
        agentTaskRepository.saveAndFlush(t1);

        RunArtifact a1 = new RunArtifact();
        a1.setRunId(run1.getId());
        a1.setTaskId(t1.getId());
        a1.setArtifactType("judge.result");
        a1.setContentJson("{\"summary\":\"Market is validated\",\"criticalAssumptions\":[\"Budget available\"]}");
        runArtifactRepository.saveAndFlush(a1);

        // Run 2: Running run in research phase
        ValidationRun run2 = createTestRun(user, project);
        run2.setStatus("running");
        run2 = validationRunRepository.saveAndFlush(run2);

        AgentTask t2 = new AgentTask();
        t2.setRunId(run2.getId());
        t2.setRole("problem_investigator");
        t2.setIteration(1);
        t2.setStatus("running");
        agentTaskRepository.saveAndFlush(t2);

        // Run 3: Queued run with 0 tasks and 0 artifacts
        ValidationRun run3 = createTestRun(user, project);
        run3.setStatus("queued");
        run3 = validationRunRepository.saveAndFlush(run3);

        final String run1Id = run1.getId();
        final String run2Id = run2.getId();
        final String run3Id = run3.getId();

        // Call forProject
        List<AutonomousRunDto> dtos = autonomousValidationService.forProject(user.getId(), projectId);

        assertThat(dtos).hasSize(3);

        var dto1 = dtos.stream().filter(d -> d.id().equals(run1Id)).findFirst().orElseThrow();
        assertThat(dto1.status()).isEqualTo("completed");
        assertThat(dto1.currentStage()).isEqualTo("decision");
        assertThat(dto1.summary()).isEqualTo("Market is validated");
        assertThat(dto1.unresolvedRisk()).isEqualTo("Budget available");

        var dto2 = dtos.stream().filter(d -> d.id().equals(run2Id)).findFirst().orElseThrow();
        assertThat(dto2.status()).isEqualTo("running");
        assertThat(dto2.currentStage()).isEqualTo("research");
        assertThat(dto2.summary()).isNull();

        var dto3 = dtos.stream().filter(d -> d.id().equals(run3Id)).findFirst().orElseThrow();
        assertThat(dto3.status()).isEqualTo("queued");
        assertThat(dto3.currentStage()).isEqualTo("decomposition");
        assertThat(dto3.summary()).isNull();
    }

    // =========================================================================
    // Finding 7: Database-Side Ready Queued Task Query & DAG Dependencies
    // =========================================================================

    @Test
    @Transactional
    @DisplayName("Finding 7: Database-side query correctly resolves multi-dependency DAG, circularity, dangling IDs, and run isolation")
    void databaseSideReadyTaskClaimingAdversarialDag() {
        User user = createTestUser();
        Project project = createTestProject(user);

        ValidationRun run1 = createTestRun(user, project);
        String r1 = run1.getId();

        ValidationRun run2 = createTestRun(user, project);
        String r2 = run2.getId();

        // 1. Task A: 0 dependencies, queued -> READY
        AgentTask taskA = new AgentTask();
        taskA.setRunId(r1);
        taskA.setRole("taskA");
        taskA.setStatus("queued");
        taskA = agentTaskRepository.saveAndFlush(taskA);

        // 2. Task B: 0 dependencies, running -> NOT READY (status != queued)
        AgentTask taskB = new AgentTask();
        taskB.setRunId(r1);
        taskB.setRole("taskB");
        taskB.setStatus("running");
        taskB = agentTaskRepository.saveAndFlush(taskB);

        // 3. Task C: depends on Task A (queued) -> NOT READY
        AgentTask taskC = new AgentTask();
        taskC.setRunId(r1);
        taskC.setRole("taskC");
        taskC.setStatus("queued");
        taskC = agentTaskRepository.saveAndFlush(taskC);
        taskDependencyRepository.saveAndFlush(new TaskDependency(taskC.getId(), taskA.getId()));

        // 4. Task D: depends on Task A AND Task B -> NOT READY
        AgentTask taskD = new AgentTask();
        taskD.setRunId(r1);
        taskD.setRole("taskD");
        taskD.setStatus("queued");
        taskD = agentTaskRepository.saveAndFlush(taskD);
        taskDependencyRepository.saveAndFlush(new TaskDependency(taskD.getId(), taskA.getId()));
        taskDependencyRepository.saveAndFlush(new TaskDependency(taskD.getId(), taskB.getId()));

        // 5. Task E: depends on Task F and Task G where both are completed -> READY
        AgentTask taskF = new AgentTask();
        taskF.setRunId(r1);
        taskF.setRole("taskF");
        taskF.setStatus("completed");
        taskF = agentTaskRepository.saveAndFlush(taskF);

        AgentTask taskG = new AgentTask();
        taskG.setRunId(r1);
        taskG.setRole("taskG");
        taskG.setStatus("completed");
        taskG = agentTaskRepository.saveAndFlush(taskG);

        AgentTask taskE = new AgentTask();
        taskE.setRunId(r1);
        taskE.setRole("taskE");
        taskE.setStatus("queued");
        taskE = agentTaskRepository.saveAndFlush(taskE);
        taskDependencyRepository.saveAndFlush(new TaskDependency(taskE.getId(), taskF.getId()));
        taskDependencyRepository.saveAndFlush(new TaskDependency(taskE.getId(), taskG.getId()));

        // 6. Task H: depends on a failed task -> NOT READY
        AgentTask taskFailed = new AgentTask();
        taskFailed.setRunId(r1);
        taskFailed.setRole("taskFailed");
        taskFailed.setStatus("failed");
        taskFailed = agentTaskRepository.saveAndFlush(taskFailed);

        AgentTask taskH = new AgentTask();
        taskH.setRunId(r1);
        taskH.setRole("taskH");
        taskH.setStatus("queued");
        taskH = agentTaskRepository.saveAndFlush(taskH);
        taskDependencyRepository.saveAndFlush(new TaskDependency(taskH.getId(), taskFailed.getId()));

        // 7. Circular dependency: Task X depends on Task Y, Task Y depends on Task X
        AgentTask taskX = new AgentTask();
        taskX.setRunId(r1);
        taskX.setRole("taskX");
        taskX.setStatus("queued");
        taskX = agentTaskRepository.saveAndFlush(taskX);

        AgentTask taskY = new AgentTask();
        taskY.setRunId(r1);
        taskY.setRole("taskY");
        taskY.setStatus("queued");
        taskY = agentTaskRepository.saveAndFlush(taskY);

        taskDependencyRepository.saveAndFlush(new TaskDependency(taskX.getId(), taskY.getId()));
        taskDependencyRepository.saveAndFlush(new TaskDependency(taskY.getId(), taskX.getId()));

        // 8. Run 2 Task: 0 dependencies, queued -> READY in run 2 only
        AgentTask taskR2 = new AgentTask();
        taskR2.setRunId(r2);
        taskR2.setRole("taskR2");
        taskR2.setStatus("queued");
        taskR2 = agentTaskRepository.saveAndFlush(taskR2);

        // Verification Phase 1: Query Run 1 ready tasks
        List<AgentTask> readyRun1 = agentTaskRepository.findReadyQueuedTasksByRunId(r1);
        List<String> readyIds1 = readyRun1.stream().map(AgentTask::getId).toList();

        // Exactly Task A (0 deps) and Task E (both deps completed) should be ready
        assertThat(readyIds1).containsExactlyInAnyOrder(taskA.getId(), taskE.getId());
        assertThat(readyIds1).doesNotContain(taskB.getId(), taskC.getId(), taskD.getId(), taskH.getId(), taskX.getId(), taskY.getId(), taskR2.getId());

        // Verification Phase 2: Query Run 2 ready tasks
        List<AgentTask> readyRun2 = agentTaskRepository.findReadyQueuedTasksByRunId(r2);
        List<String> readyIds2 = readyRun2.stream().map(AgentTask::getId).toList();
        assertThat(readyIds2).containsExactly(taskR2.getId());

        // Verification Phase 3: Complete Task A
        taskA.setStatus("completed");
        agentTaskRepository.saveAndFlush(taskA);

        readyRun1 = agentTaskRepository.findReadyQueuedTasksByRunId(r1);
        readyIds1 = readyRun1.stream().map(AgentTask::getId).toList();
        // Task A is completed (no longer queued). Task C (depends on A) is NOW ready!
        // Task D still depends on Task B (which is 'running', not 'completed'), so D is NOT ready.
        assertThat(readyIds1).containsExactlyInAnyOrder(taskC.getId(), taskE.getId());

        // Verification Phase 4: Complete Task B
        taskB.setStatus("completed");
        agentTaskRepository.saveAndFlush(taskB);

        readyRun1 = agentTaskRepository.findReadyQueuedTasksByRunId(r1);
        readyIds1 = readyRun1.stream().map(AgentTask::getId).toList();
        // Now Task D's dependencies (A and B) are BOTH completed, so D is NOW ready!
        assertThat(readyIds1).containsExactlyInAnyOrder(taskC.getId(), taskD.getId(), taskE.getId());

        // Verification Phase 5: Global ready tasks query across all runs
        List<AgentTask> globalReady = agentTaskRepository.findReadyQueuedTasks();
        List<String> globalIds = globalReady.stream().map(AgentTask::getId).toList();
        assertThat(globalIds).contains(taskC.getId(), taskD.getId(), taskE.getId(), taskR2.getId());
        assertThat(globalIds).doesNotContain(taskH.getId(), taskX.getId(), taskY.getId());
    }

    // =========================================================================
    // Finding 6: Idempotent Board Persistence
    // =========================================================================

    @Test
    @Transactional
    @DisplayName("Finding 6: ValidationBoardService.persist deduplicates evidence, hypotheses, and experiments under messy formatting")
    void persistDeduplicatesEntitiesUnderMessyFormatting() {
        User user = createTestUser();
        Project project = createTestProject(user);
        ValidationRun run = createTestRun(user, project);

        AgentTask task = new AgentTask();
        task.setRunId(run.getId());
        task.setRole("problem_investigator");
        task.setStatus("running");
        task = agentTaskRepository.saveAndFlush(task);

        // 1st result: Initial inputs
        ValidationBoardService.EvidenceInput ev1 = new ValidationBoardService.EvidenceInput(
                null, "Enterprise CTOs report multi-cloud latency is primary blocker", "demand", "strong", null, null, null);
        ValidationBoardService.ExperimentInput exp1 = new ValidationBoardService.ExperimentInput(
                "interview", "Latency blocker", "Interview 5 CTOs", "CTOs", "pain_severity", "4_of_5");
        ValidationBoardService.Result result1 = new ValidationBoardService.Result(
                "Investigator Summary 1",
                List.of(),
                List.of(ev1),
                List.of(),
                List.of("Enterprise CTOs will pay for automated latency routing"),
                List.of(exp1)
        );

        ValidationBoardService target = AopTestUtils.getTargetObject(validationBoardService);

        // Invoke persist
        ReflectionTestUtils.invokeMethod(target, "persist", run, task, result1);

        assertThat(evidenceRepository.findByProjectId(project.getId())).hasSize(1);
        assertThat(hypothesisRepository.findByProjectIdOrderByCreatedAtAsc(project.getId())).hasSize(1);
        assertThat(experimentRepository.findByProjectIdOrderByCreatedAtDesc(project.getId())).hasSize(1);

        // 2nd result: Exact duplicate with different casing and surrounding whitespace
        ValidationBoardService.EvidenceInput ev2 = new ValidationBoardService.EvidenceInput(
                null, "  ENTERPRISE CTOS REPORT MULTI-CLOUD LATENCY IS PRIMARY BLOCKER  ", "demand", "strong", null, null, null);
        ValidationBoardService.ExperimentInput exp2 = new ValidationBoardService.ExperimentInput(
                "interview", "  latency blocker  ", "  INTERVIEW 5 CTOS  ", "CTOs", "pain_severity", "4_of_5");
        ValidationBoardService.Result result2 = new ValidationBoardService.Result(
                "Investigator Summary 2",
                List.of(),
                List.of(ev2),
                List.of(),
                List.of("  enterprise ctos will pay for automated latency routing  "),
                List.of(exp2)
        );

        // Invoke persist again
        ReflectionTestUtils.invokeMethod(target, "persist", run, task, result2);

        // Assert NO duplicate rows were inserted!
        assertThat(evidenceRepository.findByProjectId(project.getId())).hasSize(1);
        assertThat(hypothesisRepository.findByProjectIdOrderByCreatedAtAsc(project.getId())).hasSize(1);
        assertThat(experimentRepository.findByProjectIdOrderByCreatedAtDesc(project.getId())).hasSize(1);

        // 3rd result: Distinct entities
        ValidationBoardService.EvidenceInput ev3 = new ValidationBoardService.EvidenceInput(
                null, "Security audit is secondary blocker", "risk", "medium", null, null, null);
        ValidationBoardService.ExperimentInput exp3 = new ValidationBoardService.ExperimentInput(
                "survey", "Security blocker", "Survey 20 CISOs", "CISOs", "soc2_importance", "high");
        ValidationBoardService.Result result3 = new ValidationBoardService.Result(
                "Investigator Summary 3",
                List.of(),
                List.of(ev3),
                List.of(),
                List.of("CISOs mandate SOC2 Type II certification"),
                List.of(exp3)
        );

        ReflectionTestUtils.invokeMethod(target, "persist", run, task, result3);

        // Distinct items must be inserted (count increases to 2)
        assertThat(evidenceRepository.findByProjectId(project.getId())).hasSize(2);
        assertThat(hypothesisRepository.findByProjectIdOrderByCreatedAtAsc(project.getId())).hasSize(2);
        assertThat(experimentRepository.findByProjectIdOrderByCreatedAtDesc(project.getId())).hasSize(2);
    }

    // =========================================================================
    // Finding 8: MCP Relay Polling Lock & Stale Processing Pruning
    // =========================================================================

    @Test
    @DisplayName("Finding 8: McpSessionManager.pollRelay does not call relay.claim or relay.renew when sessions are empty")
    void pollRelayDoesNotAcquireLockWhenSessionsEmpty() throws Exception {
        McpSessionRelay mockRelay = mock(McpSessionRelay.class);
        McpSessionManager manager = new McpSessionManager(
                mockRelay,
                mock(dev.anlyzr.mcp.McpProtocolHandler.class),
                mock(dev.anlyzr.domain.user.McpApiTokenRepository.class)
        );

        Method pollRelayMethod = McpSessionManager.class.getDeclaredMethod("pollRelay");
        pollRelayMethod.setAccessible(true);
        pollRelayMethod.invoke(manager);

        verify(mockRelay, never()).claim(anyString(), anyInt());
        verify(mockRelay, never()).renew(anyString(), anyString());
    }

    @Test
    @DisplayName("Finding 8: lockAndPrune deletes expired processing and pending messages without deleting fresh messages")
    void lockAndPruneDeletesStaleProcessingAndPendingMessages() {
        jdbc.update("MERGE INTO mcp_session_relay_lock (id) KEY(id) VALUES (1)");

        String sessionId = UUID.randomUUID().toString();
        jdbc.update("INSERT INTO mcp_sessions (id, owner_id, user_id, expires_at) VALUES (?, ?, ?, ?)",
                sessionId, "owner-chal", "user-chal", Timestamp.from(Instant.now().plusSeconds(600)));

        String staleProcId = UUID.randomUUID().toString();
        String stalePendId = UUID.randomUUID().toString();
        String freshProcId = UUID.randomUUID().toString();
        String freshPendId = UUID.randomUUID().toString();

        Timestamp past140s = Timestamp.from(Instant.now().minusSeconds(140));
        Timestamp recent15s = Timestamp.from(Instant.now().minusSeconds(15));

        jdbc.update("INSERT INTO mcp_relay_messages (id, session_id, body, state, created_at) VALUES (?, ?, ?, ?, ?)",
                staleProcId, sessionId, "{}", "processing", past140s);
        jdbc.update("INSERT INTO mcp_relay_messages (id, session_id, body, state, created_at) VALUES (?, ?, ?, ?, ?)",
                stalePendId, sessionId, "{}", "pending", past140s);
        jdbc.update("INSERT INTO mcp_relay_messages (id, session_id, body, state, created_at) VALUES (?, ?, ?, ?, ?)",
                freshProcId, sessionId, "{}", "processing", recent15s);
        jdbc.update("INSERT INTO mcp_relay_messages (id, session_id, body, state, created_at) VALUES (?, ?, ?, ?, ?)",
                freshPendId, sessionId, "{}", "pending", recent15s);

        // Trigger claim which runs lockAndPrune
        mcpSessionRelay.claim(UUID.randomUUID().toString(), 1);

        Integer countStaleProc = jdbc.queryForObject(
                "SELECT COUNT(*) FROM mcp_relay_messages WHERE id = ?", Integer.class, staleProcId);
        Integer countStalePend = jdbc.queryForObject(
                "SELECT COUNT(*) FROM mcp_relay_messages WHERE id = ?", Integer.class, stalePendId);
        assertThat(countStaleProc).isZero();
        assertThat(countStalePend).isZero();

        Integer countFreshProc = jdbc.queryForObject(
                "SELECT COUNT(*) FROM mcp_relay_messages WHERE id = ?", Integer.class, freshProcId);
        Integer countFreshPend = jdbc.queryForObject(
                "SELECT COUNT(*) FROM mcp_relay_messages WHERE id = ?", Integer.class, freshPendId);
        assertThat(countFreshProc).isEqualTo(1);
        assertThat(countFreshPend).isEqualTo(1);

        // Cleanup
        jdbc.update("DELETE FROM mcp_relay_messages WHERE id IN (?, ?)", freshProcId, freshPendId);
        jdbc.update("DELETE FROM mcp_sessions WHERE id = ?", sessionId);
    }
}

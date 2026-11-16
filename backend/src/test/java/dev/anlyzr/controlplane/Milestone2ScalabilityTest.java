package dev.anlyzr.controlplane;

import dev.anlyzr.api.project.AutonomousValidationService;
import dev.anlyzr.domain.evidence.HypothesisEvidenceLink;
import dev.anlyzr.domain.evidence.HypothesisEvidenceLinkRepository;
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
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.lang.reflect.Method;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

@SpringBootTest
@ActiveProfiles("dev")
public class Milestone2ScalabilityTest {

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private ProjectRepository projects;

    @Autowired
    private ValidationRunRepository runs;

    @Autowired
    private AgentTaskRepository tasks;

    @Autowired
    private TaskDependencyRepository dependencies;

    @Autowired
    private RunArtifactRepository artifacts;

    @Autowired
    private HypothesisEvidenceLinkRepository linkRepository;

    @Autowired
    private dev.anlyzr.domain.hypothesis.HypothesisRepository hypotheses;

    @Autowired
    private dev.anlyzr.domain.evidence.EvidenceRepository evidenceRepository;

    @Autowired
    private AutonomousValidationService autonomousValidationService;

    @Autowired
    private McpSessionRelay mcpSessionRelay;

    @Autowired
    private JdbcTemplate jdbc;

    private ValidationRun createRun() {
        User user = new User();
        user.setEmail("user." + System.nanoTime() + "@example.test");
        user.setName("Test User");
        user.setRole("founder");
        user.setPassword("test-password-hash");
        user = userRepository.saveAndFlush(user);

        Project project = new Project();
        project.setUserId(user.getId());
        project.setName("Test Project");
        project.setOriginalIdea("Validate demand");
        project.setTargetCustomer("B2B");
        project = projects.saveAndFlush(project);

        ValidationRun run = new ValidationRun();
        run.setUserId(user.getId());
        run.setProjectId(project.getId());
        run.setStatus("running");
        run.setPipelineVersion("validation-board-v1");
        run.setIdempotencyKey("run-" + System.nanoTime());
        return runs.saveAndFlush(run);
    }

    @Test
    @Transactional
    @DisplayName("Finding 7: Database-side ready queued task query evaluates correlated NOT EXISTS dependencies accurately")
    void readyQueuedTasksQueryRespectsDependencies() {
        ValidationRun run = createRun();
        String runId = run.getId();

        // Task A: queued, no dependencies -> ready
        AgentTask taskA = new AgentTask();
        taskA.setRunId(runId);
        taskA.setRole("problem_investigator");
        taskA.setStatus("queued");
        taskA = tasks.saveAndFlush(taskA);

        // Task B: queued, depends on Task A -> not ready initially
        AgentTask taskB = new AgentTask();
        taskB.setRunId(runId);
        taskB.setRole("prosecutor");
        taskB.setStatus("queued");
        taskB = tasks.saveAndFlush(taskB);

        TaskDependency depBOnA = new TaskDependency(taskB.getId(), taskA.getId());
        dependencies.saveAndFlush(depBOnA);

        // Task C: queued, depends on both Task A and Task D -> not ready
        AgentTask taskC = new AgentTask();
        taskC.setRunId(runId);
        taskC.setRole("judge");
        taskC.setStatus("queued");
        taskC = tasks.saveAndFlush(taskC);

        AgentTask taskD = new AgentTask();
        taskD.setRunId(runId);
        taskD.setRole("defender");
        taskD.setStatus("queued");
        taskD = tasks.saveAndFlush(taskD);

        TaskDependency depCOnA = new TaskDependency(taskC.getId(), taskA.getId());
        TaskDependency depCOnD = new TaskDependency(taskC.getId(), taskD.getId());
        dependencies.saveAndFlush(depCOnA);
        dependencies.saveAndFlush(depCOnD);

        // Phase 1: Only Task A and Task D have no dependencies and are queued
        List<AgentTask> ready = tasks.findReadyQueuedTasksByRunId(runId);
        List<String> readyIds = ready.stream().map(AgentTask::getId).toList();
        assertThat(readyIds).contains(taskA.getId(), taskD.getId());
        assertThat(readyIds).doesNotContain(taskB.getId(), taskC.getId());

        // Phase 2: Complete Task A
        taskA.setStatus("completed");
        tasks.saveAndFlush(taskA);

        ready = tasks.findReadyQueuedTasksByRunId(runId);
        readyIds = ready.stream().map(AgentTask::getId).toList();
        // Task A completed (no longer queued), Task D still ready (queued, no deps),
        // Task B is now ready (its dependency Task A is completed),
        // Task C is NOT ready (Task D is still queued)
        assertThat(readyIds).doesNotContain(taskA.getId());
        assertThat(readyIds).contains(taskB.getId(), taskD.getId());
        assertThat(readyIds).doesNotContain(taskC.getId());

        // Phase 3: Complete Task D
        taskD.setStatus("completed");
        tasks.saveAndFlush(taskD);

        ready = tasks.findReadyQueuedTasksByRunId(runId);
        readyIds = ready.stream().map(AgentTask::getId).toList();
        // Both Task A and Task D completed, so Task C is now ready!
        assertThat(readyIds).contains(taskB.getId(), taskC.getId());
        assertThat(readyIds).doesNotContain(taskA.getId(), taskD.getId());
    }

    @Test
    @Transactional
    @DisplayName("Finding 5: Batch queries across runs and hypotheses eliminate N+1 roundtrips")
    void batchQueriesLoadEntitiesAcrossMultipleParents() {
        ValidationRun runObj1 = createRun();
        ValidationRun runObj2 = createRun();
        String run1 = runObj1.getId();
        String run2 = runObj2.getId();

        AgentTask t1 = new AgentTask();
        t1.setRunId(run1);
        t1.setRole("problem_investigator");
        t1.setStatus("completed");
        tasks.saveAndFlush(t1);

        AgentTask t2 = new AgentTask();
        t2.setRunId(run2);
        t2.setRole("icp_investigator");
        t2.setStatus("queued");
        tasks.saveAndFlush(t2);

        // Batch tasks query
        List<AgentTask> batchedTasks = tasks.findByRunIdInOrderById(List.of(run1, run2));
        List<String> batchedTaskIds = batchedTasks.stream().map(AgentTask::getId).toList();
        assertThat(batchedTaskIds).contains(t1.getId(), t2.getId());

        // Batch artifacts query
        RunArtifact a1 = new RunArtifact();
        a1.setRunId(run1);
        a1.setTaskId(t1.getId());
        a1.setArtifactType("problem_investigator.result");
        a1.setContentJson("{\"summary\":\"Run 1 summary\"}");
        artifacts.saveAndFlush(a1);

        RunArtifact a2 = new RunArtifact();
        a2.setRunId(run2);
        a2.setTaskId(t2.getId());
        a2.setArtifactType("icp_investigator.result");
        a2.setContentJson("{\"summary\":\"Run 2 summary\"}");
        artifacts.saveAndFlush(a2);

        List<RunArtifact> batchedArtifacts = artifacts.findByRunIdInOrderByCreatedAtAsc(List.of(run1, run2));
        List<String> batchedArtifactIds = batchedArtifacts.stream().map(RunArtifact::getId).toList();
        assertThat(batchedArtifactIds).contains(a1.getId(), a2.getId());

        // Batch hypothesis links query
        dev.anlyzr.domain.hypothesis.Hypothesis h1 = new dev.anlyzr.domain.hypothesis.Hypothesis();
        h1.setProjectId(runObj1.getProjectId());
        h1.setCategory("risk");
        h1.setStatement("Test hypothesis 1");
        h1 = hypotheses.saveAndFlush(h1);

        dev.anlyzr.domain.hypothesis.Hypothesis h2 = new dev.anlyzr.domain.hypothesis.Hypothesis();
        h2.setProjectId(runObj1.getProjectId());
        h2.setCategory("risk");
        h2.setStatement("Test hypothesis 2");
        h2 = hypotheses.saveAndFlush(h2);

        dev.anlyzr.domain.evidence.Evidence ev1 = new dev.anlyzr.domain.evidence.Evidence();
        ev1.setProjectId(runObj1.getProjectId());
        ev1.setSummary("Evidence 1");
        ev1.setDimension("demand");
        ev1 = evidenceRepository.saveAndFlush(ev1);

        dev.anlyzr.domain.evidence.Evidence ev2 = new dev.anlyzr.domain.evidence.Evidence();
        ev2.setProjectId(runObj1.getProjectId());
        ev2.setSummary("Evidence 2");
        ev2.setDimension("demand");
        ev2 = evidenceRepository.saveAndFlush(ev2);

        String hyp1 = h1.getId();
        String hyp2 = h2.getId();
        HypothesisEvidenceLink link1 = new HypothesisEvidenceLink();
        link1.setHypothesisId(hyp1);
        link1.setEvidenceId(ev1.getId());
        link1.setRelationship("supports");

        HypothesisEvidenceLink link2 = new HypothesisEvidenceLink();
        link2.setHypothesisId(hyp2);
        link2.setEvidenceId(ev2.getId());
        link2.setRelationship("contradicts");

        linkRepository.saveAndFlush(link1);
        linkRepository.saveAndFlush(link2);

        List<HypothesisEvidenceLink> batchedLinks = linkRepository.findByHypothesisIdIn(List.of(hyp1, hyp2));
        assertThat(batchedLinks).hasSize(2);
        assertThat(batchedLinks.stream().map(HypothesisEvidenceLink::getHypothesisId).toList())
                .containsExactlyInAnyOrder(hyp1, hyp2);
    }

    @Test
    @DisplayName("Finding 8: McpSessionRelay.lockAndPrune deletes expired pending and processing messages older than 120s")
    void lockAndPruneDeletesExpiredPendingAndProcessingMessages() {
        // Ensure relay lock row exists
        jdbc.update("MERGE INTO mcp_session_relay_lock (id) KEY(id) VALUES (1)");

        String sessionId = UUID.randomUUID().toString();
        jdbc.update("INSERT INTO mcp_sessions (id, owner_id, user_id, expires_at) VALUES (?, ?, ?, ?)",
                sessionId, "owner-test", "user-test", Timestamp.from(Instant.now().plusSeconds(300)));

        String oldProcessingId = UUID.randomUUID().toString();
        String oldPendingId = UUID.randomUUID().toString();
        String freshProcessingId = UUID.randomUUID().toString();
        String freshPendingId = UUID.randomUUID().toString();

        Timestamp past150s = Timestamp.from(Instant.now().minusSeconds(150));
        Timestamp recent10s = Timestamp.from(Instant.now().minusSeconds(10));

        jdbc.update("INSERT INTO mcp_relay_messages (id, session_id, body, state, created_at) VALUES (?, ?, ?, ?, ?)",
                oldProcessingId, sessionId, "{}", "processing", past150s);
        jdbc.update("INSERT INTO mcp_relay_messages (id, session_id, body, state, created_at) VALUES (?, ?, ?, ?, ?)",
                oldPendingId, sessionId, "{}", "pending", past150s);
        jdbc.update("INSERT INTO mcp_relay_messages (id, session_id, body, state, created_at) VALUES (?, ?, ?, ?, ?)",
                freshProcessingId, sessionId, "{}", "processing", recent10s);
        jdbc.update("INSERT INTO mcp_relay_messages (id, session_id, body, state, created_at) VALUES (?, ?, ?, ?, ?)",
                freshPendingId, sessionId, "{}", "pending", recent10s);

        // Trigger claim which runs lockAndPrune
        mcpSessionRelay.claim(UUID.randomUUID().toString(), 1);

        // Stale messages (>120s) must be deleted
        Integer countOldProc = jdbc.queryForObject(
                "SELECT COUNT(*) FROM mcp_relay_messages WHERE id = ?", Integer.class, oldProcessingId);
        Integer countOldPend = jdbc.queryForObject(
                "SELECT COUNT(*) FROM mcp_relay_messages WHERE id = ?", Integer.class, oldPendingId);
        assertThat(countOldProc).isZero();
        assertThat(countOldPend).isZero();

        // Fresh messages must NOT be deleted
        Integer countFreshProc = jdbc.queryForObject(
                "SELECT COUNT(*) FROM mcp_relay_messages WHERE id = ?", Integer.class, freshProcessingId);
        Integer countFreshPend = jdbc.queryForObject(
                "SELECT COUNT(*) FROM mcp_relay_messages WHERE id = ?", Integer.class, freshPendingId);
        assertThat(countFreshProc).isEqualTo(1);
        assertThat(countFreshPend).isEqualTo(1);

        // Cleanup
        jdbc.update("DELETE FROM mcp_relay_messages WHERE id IN (?, ?)", freshProcessingId, freshPendingId);
        jdbc.update("DELETE FROM mcp_sessions WHERE id = ?", sessionId);
    }

    @Test
    @DisplayName("Finding 8: McpSessionManager.pollRelay returns early without acquiring table lock when activeSessions is empty")
    void pollRelayReturnsEarlyWhenActiveSessionsEmpty() throws Exception {
        McpSessionRelay mockRelay = mock(McpSessionRelay.class);
        McpSessionManager manager = new McpSessionManager(
                mockRelay,
                mock(dev.anlyzr.mcp.McpProtocolHandler.class),
                mock(dev.anlyzr.domain.user.McpApiTokenRepository.class)
        );

        Method pollRelayMethod = McpSessionManager.class.getDeclaredMethod("pollRelay");
        pollRelayMethod.setAccessible(true);

        // Invoke pollRelay while activeSessions is empty
        pollRelayMethod.invoke(manager);

        // Verify relay.claim and relay.renew were NEVER called
        verify(mockRelay, never()).claim(anyString(), anyInt());
        verify(mockRelay, never()).renew(anyString(), anyString());
    }
}

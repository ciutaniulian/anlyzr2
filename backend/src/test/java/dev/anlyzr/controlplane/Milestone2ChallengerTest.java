package dev.anlyzr.controlplane;

import dev.anlyzr.domain.evidence.Evidence;
import dev.anlyzr.domain.evidence.EvidenceRepository;
import dev.anlyzr.domain.experiment.Experiment;
import dev.anlyzr.domain.experiment.ExperimentRepository;
import dev.anlyzr.domain.hypothesis.Hypothesis;
import dev.anlyzr.domain.hypothesis.HypothesisRepository;
import dev.anlyzr.domain.project.Project;
import dev.anlyzr.domain.project.ProjectRepository;
import dev.anlyzr.domain.user.McpApiToken;
import dev.anlyzr.domain.user.McpApiTokenRepository;
import dev.anlyzr.domain.user.User;
import dev.anlyzr.domain.user.UserRepository;
import dev.anlyzr.mcp.McpProtocolHandler;
import dev.anlyzr.mcp.McpSession;
import dev.anlyzr.mcp.McpSessionManager;
import dev.anlyzr.mcp.McpSessionRelay;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.util.AopTestUtils;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

@SpringBootTest
@ActiveProfiles("dev")
public class Milestone2ChallengerTest {

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private ProjectRepository projectRepository;

    @Autowired
    private ValidationRunRepository runRepository;

    @Autowired
    private AgentTaskRepository taskRepository;

    @Autowired
    private EvidenceRepository evidenceRepository;

    @Autowired
    private HypothesisRepository hypothesisRepository;

    @Autowired
    private ExperimentRepository experimentRepository;

    @Autowired
    private ValidationBoardService validationBoardService;

    @Autowired
    private McpSessionRelay mcpSessionRelay;

    @Autowired
    private JdbcTemplate jdbc;

    private static String invokeNormalizeText(String input) throws Exception {
        Method method = ValidationBoardService.class.getDeclaredMethod("normalizeText", String.class);
        method.setAccessible(true);
        return (String) method.invoke(null, input);
    }

    private void invokePersist(ValidationRun run, AgentTask task, ValidationBoardService.Result result) throws Exception {
        ValidationBoardService target = AopTestUtils.getTargetObject(validationBoardService);
        Method method = ValidationBoardService.class.getDeclaredMethod("persist", ValidationRun.class, AgentTask.class, ValidationBoardService.Result.class);
        method.setAccessible(true);
        method.invoke(target, run, task, result);
    }

    private ValidationRun createRun() {
        User user = new User();
        user.setEmail("challenger." + System.nanoTime() + "@example.test");
        user.setName("Challenger User");
        user.setRole("founder");
        user.setPassword("hashed-pw");
        user = userRepository.saveAndFlush(user);

        Project project = new Project();
        project.setUserId(user.getId());
        project.setName("Adversarial Test Project");
        project.setOriginalIdea("Challenge board persistence");
        project.setTargetCustomer("B2B");
        project = projectRepository.saveAndFlush(project);

        ValidationRun run = new ValidationRun();
        run.setUserId(user.getId());
        run.setProjectId(project.getId());
        run.setStatus("running");
        run.setPipelineVersion("validation-board-v1");
        run.setIdempotencyKey("run-chal-" + System.nanoTime());
        return runRepository.saveAndFlush(run);
    }

    private AgentTask createTask(String runId, String role) {
        AgentTask task = new AgentTask();
        task.setRunId(runId);
        task.setRole(role);
        task.setStatus("running");
        return taskRepository.saveAndFlush(task);
    }

    // -------------------------------------------------------------------------
    // Finding 6: Text Normalization Unit Rigor
    // -------------------------------------------------------------------------

    @Test
    @DisplayName("Finding 6: normalizeText correctly handles tabs, newlines, multiple spaces, mixed casing, nulls, leading/trailing whitespace")
    void normalizeTextComprehensiveEdgeCases() throws Exception {
        assertThat(invokeNormalizeText(null)).isEqualTo("");
        assertThat(invokeNormalizeText("")).isEqualTo("");
        assertThat(invokeNormalizeText("   ")).isEqualTo("");
        assertThat(invokeNormalizeText("\t\t\n\r  \t")).isEqualTo("");

        // Mixed tabs, newlines, multi-spaces, mixed casing
        assertThat(invokeNormalizeText("   Alpha\t\tBeta\r\n\nGamma    Delta   "))
                .isEqualTo("alpha beta gamma delta");

        // Edge case: accented or non-standard characters with casing
        assertThat(invokeNormalizeText("CUSTOMER   Problem\tStatement"))
                .isEqualTo("customer problem statement");

        // Tabs and newlines collapse into single space
        assertThat(invokeNormalizeText("Early\tadopters\nwill\r\npay\t  $50"))
                .isEqualTo("early adopters will pay $50");
    }

    // -------------------------------------------------------------------------
    // Finding 6: Idempotent Board Persistence Edge Cases
    // -------------------------------------------------------------------------

    @Test
    @Transactional
    @DisplayName("Finding 6: ValidationBoardService.persist deduplicates variations in whitespace, tabs, newlines, casing across multiple calls")
    void persistDeduplicatesNoisyInputAcrossMultipleCalls() throws Exception {
        ValidationRun run = createRun();
        AgentTask task1 = createTask(run.getId(), "experiment_designer");
        ValidationRun run2 = createRun();
        AgentTask task2 = createTask(run2.getId(), "experiment_designer");
        String projectId = run.getProjectId();

        // Call 1: noisy inputs with tabs, newlines, multiple spaces, uppercase
        ValidationBoardService.Result result1 = new ValidationBoardService.Result(
                "Call 1 summary",
                List.of(),
                List.of(
                        new ValidationBoardService.EvidenceInput(null, "  CUSTOMERS\t\tSTRUGGLE\r\nWITH   ONBOARDING  ", "demand", "strong", null, null, null),
                        new ValidationBoardService.EvidenceInput(null, "Distinct evidence 1", "demand", "medium", null, null, null)
                ),
                List.of(),
                List.of(
                        "  EARLY\tADOPTERS\n\nWILL  PAY   UPFRONT  ",
                        "Distinct assumption 1"
                ),
                List.of(
                        new ValidationBoardService.ExperimentInput("smoke_test", "  DEMAND\tEXISTS  ", "  LANDING\tPAGE\r\nSIGNUPS  ", "founders", "conversions", ">5%"),
                        new ValidationBoardService.ExperimentInput("interview", "hyp2", "customer interviews", "founders", "interviews", "10")
                )
        );

        invokePersist(run, task1, result1);

        // Verify initial counts in database
        List<Evidence> evidenceAfterCall1 = evidenceRepository.findByProjectId(projectId);
        List<Hypothesis> hypothesesAfterCall1 = hypothesisRepository.findByProjectIdOrderByCreatedAtAsc(projectId);
        List<Experiment> experimentsAfterCall1 = experimentRepository.findByProjectIdOrderByCreatedAtDesc(projectId);

        assertThat(evidenceAfterCall1).hasSize(2);
        assertThat(hypothesesAfterCall1).hasSize(2);
        assertThat(experimentsAfterCall1).hasSize(2);

        // Call 2: Second task or retry sends identical semantic items with different whitespace/casing, plus same batch duplicates
        ValidationBoardService.Result result2 = new ValidationBoardService.Result(
                "Call 2 summary",
                List.of(),
                List.of(
                        // Duplicate with clean lowercase
                        new ValidationBoardService.EvidenceInput(null, "customers struggle with onboarding", "demand", "strong", null, null, null),
                        // Duplicate with different tabs and spaces
                        new ValidationBoardService.EvidenceInput(null, "customers \t struggle \t with \t onboarding", "demand", "strong", null, null, null),
                        // New distinct item
                        new ValidationBoardService.EvidenceInput(null, "Distinct evidence 2", "economics", "strong", null, null, null)
                ),
                List.of(),
                List.of(
                        // Duplicate with clean lowercase
                        "early adopters will pay upfront",
                        // Duplicate with mixed case and tabs
                        "Early\tadopters\twill\tpay\tupfront",
                        // New distinct assumption
                        "Distinct assumption 2"
                ),
                List.of(
                        // Duplicate with clean lowercase
                        new ValidationBoardService.ExperimentInput("smoke_test", "demand exists", "landing page signups", "founders", "conversions", ">5%"),
                        // Duplicate with mixed whitespace
                        new ValidationBoardService.ExperimentInput("smoke_test", "demand \t exists", "landing \n page \n signups", "founders", "conversions", ">5%"),
                        // New distinct experiment
                        new ValidationBoardService.ExperimentInput("survey", "hyp3", "pricing survey", "founders", "responses", "50")
                )
        );

        invokePersist(run, task2, result2);

        // Verify that duplicates were skipped, and ONLY the genuinely new items were persisted
        List<Evidence> evidenceAfterCall2 = evidenceRepository.findByProjectId(projectId);
        List<Hypothesis> hypothesesAfterCall2 = hypothesisRepository.findByProjectIdOrderByCreatedAtAsc(projectId);
        List<Experiment> experimentsAfterCall2 = experimentRepository.findByProjectIdOrderByCreatedAtDesc(projectId);

        // Was 2, added 1 distinct -> total must be exactly 3 (no duplicate evidence saved!)
        assertThat(evidenceAfterCall2).hasSize(3);
        // Was 2, added 1 distinct -> total must be exactly 3 (no duplicate hypothesis saved!)
        assertThat(hypothesesAfterCall2).hasSize(3);
        // Was 2, added 1 distinct -> total must be exactly 3 (no duplicate experiment saved!)
        assertThat(experimentsAfterCall2).hasSize(3);

        // Call 3: Autonomous multi-iteration replay with everything previously seen
        invokePersist(run, task1, result1);
        invokePersist(run, task2, result2);

        // Counts must still remain exactly 3
        assertThat(evidenceRepository.findByProjectId(projectId)).hasSize(3);
        assertThat(hypothesisRepository.findByProjectIdOrderByCreatedAtAsc(projectId)).hasSize(3);
        assertThat(experimentRepository.findByProjectIdOrderByCreatedAtDesc(projectId)).hasSize(3);
    }

    @Test
    @Transactional
    @DisplayName("Finding 6: ValidationBoardService.persist ignores null, empty, and blank-only items without throwing exceptions")
    void persistIgnoresNullAndBlankInputsGracefully() throws Exception {
        ValidationRun run = createRun();
        AgentTask task = createTask(run.getId(), "experiment_designer");
        String projectId = run.getProjectId();

        ValidationBoardService.Result blankResult = new ValidationBoardService.Result(
                "Blank test summary",
                List.of(),
                List.of(
                        new ValidationBoardService.EvidenceInput(null, null, "demand", "low", null, null, null),
                        new ValidationBoardService.EvidenceInput(null, "", "demand", "low", null, null, null),
                        new ValidationBoardService.EvidenceInput(null, "   \t\r\n   ", "demand", "low", null, null, null)
                ),
                List.of(),
                Arrays.asList(null, "", "   \t\n  "),
                List.of(
                        new ValidationBoardService.ExperimentInput("smoke_test", null, null, null, null, null),
                        new ValidationBoardService.ExperimentInput("smoke_test", "", "", null, null, null),
                        new ValidationBoardService.ExperimentInput("smoke_test", "  \t\n  ", "   ", null, null, null),
                        // Valid experiment should be preserved
                        new ValidationBoardService.ExperimentInput("smoke_test", "Hypothesis test", "Landing page method", "founders", "conversions", ">5%")
                )
        );

        invokePersist(run, task, blankResult);

        // Blank/null evidence must not be saved
        assertThat(evidenceRepository.findByProjectId(projectId)).isEmpty();

        // Blank/null hypotheses must not be saved
        assertThat(hypothesisRepository.findByProjectIdOrderByCreatedAtAsc(projectId)).isEmpty();

        // Only the valid experiment should be saved
        List<Experiment> exps = experimentRepository.findByProjectIdOrderByCreatedAtDesc(projectId);
        assertThat(exps).hasSize(1);
        assertThat(exps.get(0).getHypothesis()).isEqualTo("Hypothesis test");
        assertThat(exps.get(0).getMethod()).isEqualTo("Landing page method");

        // Attempting to persist duplicate of the experiment with noise (tabs, newlines, casing)
        ValidationBoardService.Result duplicateExp = new ValidationBoardService.Result(
                "Duplicate exp test",
                List.of(),
                List.of(),
                List.of(),
                List.of(),
                List.of(
                        new ValidationBoardService.ExperimentInput("smoke_test", "  hypothesis \t test  ", "  LANDING \n PAGE \t METHOD  ", "founders", "conversions", ">5%")
                )
        );
        invokePersist(run, task, duplicateExp);

        // Count should still be 1
        assertThat(experimentRepository.findByProjectIdOrderByCreatedAtDesc(projectId)).hasSize(1);
    }

    // -------------------------------------------------------------------------
    // Finding 8: McpSessionManager.pollRelay Empty & Closed Sessions
    // -------------------------------------------------------------------------

    @Test
    @DisplayName("Finding 8: McpSessionManager.pollRelay never calls claim() or renew() when activeSessions is empty")
    void pollRelayNeverCallsClaimOrRenewWhenEmpty() throws Exception {
        McpSessionRelay mockRelay = mock(McpSessionRelay.class);
        McpProtocolHandler mockProtocol = mock(McpProtocolHandler.class);
        McpApiTokenRepository mockTokens = mock(McpApiTokenRepository.class);

        McpSessionManager manager = new McpSessionManager(mockRelay, mockProtocol, mockTokens);

        Method pollRelay = McpSessionManager.class.getDeclaredMethod("pollRelay");
        pollRelay.setAccessible(true);

        // Run pollRelay with 0 active sessions
        pollRelay.invoke(manager);

        // Verify zero interactions with claim and renew
        verify(mockRelay, never()).claim(anyString(), anyInt());
        verify(mockRelay, never()).renew(anyString(), anyString());
    }

    @Test
    @DisplayName("Finding 8: McpSessionManager.pollRelay removes closed sessions and avoids claim() when all sessions closed")
    void pollRelayCleansUpClosedSessionsAndSkipsClaim() throws Exception {
        McpSessionRelay mockRelay = mock(McpSessionRelay.class);
        McpProtocolHandler mockProtocol = mock(McpProtocolHandler.class);
        McpApiTokenRepository mockTokens = mock(McpApiTokenRepository.class);

        McpSessionManager manager = new McpSessionManager(mockRelay, mockProtocol, mockTokens);

        SseEmitter emitter = new SseEmitter();
        McpSession session = new McpSession("closed-ses-1", "user-1", emitter, Set.of("mcp:read"), null);
        // Mark session as closed
        session.close();

        Field activeSessionsField = McpSessionManager.class.getDeclaredField("activeSessions");
        activeSessionsField.setAccessible(true);
        @SuppressWarnings("unchecked")
        Map<String, McpSession> activeSessions = (Map<String, McpSession>) activeSessionsField.get(manager);
        activeSessions.put("closed-ses-1", session);

        assertThat(manager.getActiveSessionCount()).isEqualTo(1);

        Method pollRelay = McpSessionManager.class.getDeclaredMethod("pollRelay");
        pollRelay.setAccessible(true);
        pollRelay.invoke(manager);

        // The closed session should have been removed from activeSessions
        assertThat(manager.getActiveSessionCount()).isZero();

        // relay.renew must NEVER have been called for closed session
        verify(mockRelay, never()).renew(eq("closed-ses-1"), anyString());

        // relay.claim must NEVER have been called because activeSessions became empty
        verify(mockRelay, never()).claim(anyString(), anyInt());
    }

    @Test
    @DisplayName("Finding 8: McpSessionManager.pollRelay removes sessions with revoked or expired tokens and skips claim()")
    void pollRelayCleansUpInvalidTokenSessionsAndSkipsClaim() throws Exception {
        McpSessionRelay mockRelay = mock(McpSessionRelay.class);
        McpProtocolHandler mockProtocol = mock(McpProtocolHandler.class);
        McpApiTokenRepository mockTokens = mock(McpApiTokenRepository.class);

        McpSessionManager manager = new McpSessionManager(mockRelay, mockProtocol, mockTokens);

        // Token is revoked
        McpApiToken revokedToken = new McpApiToken();
        revokedToken.setUserId("user-1");
        revokedToken.setRevokedAt(Instant.now().minusSeconds(10));
        revokedToken.setExpiresAt(Instant.now().plusSeconds(3600));
        when(mockTokens.findById("token-revoked")).thenReturn(Optional.of(revokedToken));

        SseEmitter emitter = new SseEmitter();
        McpSession session = new McpSession("revoked-ses-1", "user-1", emitter, Set.of("mcp:read"), "token-revoked");

        Field activeSessionsField = McpSessionManager.class.getDeclaredField("activeSessions");
        activeSessionsField.setAccessible(true);
        @SuppressWarnings("unchecked")
        Map<String, McpSession> activeSessions = (Map<String, McpSession>) activeSessionsField.get(manager);
        activeSessions.put("revoked-ses-1", session);

        Method pollRelay = McpSessionManager.class.getDeclaredMethod("pollRelay");
        pollRelay.setAccessible(true);
        pollRelay.invoke(manager);

        // Revoked token session should be removed
        assertThat(manager.getActiveSessionCount()).isZero();
        verify(mockRelay, never()).renew(eq("revoked-ses-1"), anyString());
        verify(mockRelay, never()).claim(anyString(), anyInt());
    }

    // -------------------------------------------------------------------------
    // Finding 8: McpSessionRelay.lockAndPrune Boundary and State Verification
    // -------------------------------------------------------------------------

    @Test
    @DisplayName("Finding 8: McpSessionRelay.lockAndPrune prunes messages older than 120s and preserves messages newer than 120s")
    void lockAndPruneStrictBoundaryVerification() {
        jdbc.update("MERGE INTO mcp_session_relay_lock (id) KEY(id) VALUES (1)");

        String sessionId = UUID.randomUUID().toString();
        jdbc.update("INSERT INTO mcp_sessions (id, owner_id, user_id, expires_at) VALUES (?, ?, ?, ?)",
                sessionId, "owner-chal", "user-chal", Timestamp.from(Instant.now().plusSeconds(300)));

        String msgOldProcessing150s = UUID.randomUUID().toString();
        String msgOldPending150s = UUID.randomUUID().toString();
        String msgOldProcessing122s = UUID.randomUUID().toString();
        String msgOldPending122s = UUID.randomUUID().toString();

        String msgFreshProcessing118s = UUID.randomUUID().toString();
        String msgFreshPending118s = UUID.randomUUID().toString();
        String msgFreshProcessing10s = UUID.randomUUID().toString();
        String msgFreshPending10s = UUID.randomUUID().toString();

        Timestamp tMinus150s = Timestamp.from(Instant.now().minusSeconds(150));
        Timestamp tMinus122s = Timestamp.from(Instant.now().minusSeconds(122));
        Timestamp tMinus118s = Timestamp.from(Instant.now().minusSeconds(118));
        Timestamp tMinus10s = Timestamp.from(Instant.now().minusSeconds(10));

        // Insert messages older than 120s threshold
        jdbc.update("INSERT INTO mcp_relay_messages (id, session_id, body, state, created_at) VALUES (?, ?, ?, ?, ?)",
                msgOldProcessing150s, sessionId, "{}", "processing", tMinus150s);
        jdbc.update("INSERT INTO mcp_relay_messages (id, session_id, body, state, created_at) VALUES (?, ?, ?, ?, ?)",
                msgOldPending150s, sessionId, "{}", "pending", tMinus150s);
        jdbc.update("INSERT INTO mcp_relay_messages (id, session_id, body, state, created_at) VALUES (?, ?, ?, ?, ?)",
                msgOldProcessing122s, sessionId, "{}", "processing", tMinus122s);
        jdbc.update("INSERT INTO mcp_relay_messages (id, session_id, body, state, created_at) VALUES (?, ?, ?, ?, ?)",
                msgOldPending122s, sessionId, "{}", "pending", tMinus122s);

        // Insert messages newer than 120s threshold
        jdbc.update("INSERT INTO mcp_relay_messages (id, session_id, body, state, created_at) VALUES (?, ?, ?, ?, ?)",
                msgFreshProcessing118s, sessionId, "{}", "processing", tMinus118s);
        jdbc.update("INSERT INTO mcp_relay_messages (id, session_id, body, state, created_at) VALUES (?, ?, ?, ?, ?)",
                msgFreshPending118s, sessionId, "{}", "pending", tMinus118s);
        jdbc.update("INSERT INTO mcp_relay_messages (id, session_id, body, state, created_at) VALUES (?, ?, ?, ?, ?)",
                msgFreshProcessing10s, sessionId, "{}", "processing", tMinus10s);
        jdbc.update("INSERT INTO mcp_relay_messages (id, session_id, body, state, created_at) VALUES (?, ?, ?, ?, ?)",
                msgFreshPending10s, sessionId, "{}", "pending", tMinus10s);

        // Trigger lockAndPrune via claim
        mcpSessionRelay.claim(UUID.randomUUID().toString(), 1);

        // Assert all messages >120s old are pruned
        assertThat(countMessage(msgOldProcessing150s)).isZero();
        assertThat(countMessage(msgOldPending150s)).isZero();
        assertThat(countMessage(msgOldProcessing122s)).isZero();
        assertThat(countMessage(msgOldPending122s)).isZero();

        // Assert all messages <120s old are retained
        assertThat(countMessage(msgFreshProcessing118s)).isEqualTo(1);
        assertThat(countMessage(msgFreshPending118s)).isEqualTo(1);
        assertThat(countMessage(msgFreshProcessing10s)).isEqualTo(1);
        assertThat(countMessage(msgFreshPending10s)).isEqualTo(1);

        // Clean up retained test rows
        jdbc.update("DELETE FROM mcp_relay_messages WHERE id IN (?, ?, ?, ?)",
                msgFreshProcessing118s, msgFreshPending118s, msgFreshProcessing10s, msgFreshPending10s);
        jdbc.update("DELETE FROM mcp_sessions WHERE id = ?", sessionId);
    }

    private int countMessage(String id) {
        Integer count = jdbc.queryForObject("SELECT COUNT(*) FROM mcp_relay_messages WHERE id = ?", Integer.class, id);
        return count == null ? 0 : count;
    }
}

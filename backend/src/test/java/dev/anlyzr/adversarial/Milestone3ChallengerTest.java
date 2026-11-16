package dev.anlyzr.adversarial;

import dev.anlyzr.api.audit.OperationalAuditService;
import dev.anlyzr.api.project.ProjectDtos.*;
import dev.anlyzr.api.project.ProjectOutreachService;
import dev.anlyzr.api.project.ProjectService;
import dev.anlyzr.api.project.ReplySynthesisService;
import dev.anlyzr.api.team.TeamMembership;
import dev.anlyzr.api.team.TeamMembershipRepository;
import dev.anlyzr.api.team.TeamPermission;
import dev.anlyzr.api.team.TeamService;
import dev.anlyzr.controlplane.*;
import dev.anlyzr.domain.campaign.Campaign;
import dev.anlyzr.domain.campaign.CampaignRepository;
import dev.anlyzr.domain.outreach.OutreachMessage;
import dev.anlyzr.domain.outreach.OutreachMessageRepository;
import dev.anlyzr.domain.project.Project;
import dev.anlyzr.domain.project.ProjectRepository;
import dev.anlyzr.domain.prospect.Prospect;
import dev.anlyzr.domain.prospect.ProspectRepository;
import dev.anlyzr.domain.subscription.Subscription;
import dev.anlyzr.domain.subscription.SubscriptionRepository;
import dev.anlyzr.domain.user.User;
import dev.anlyzr.domain.user.UserRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.SpyBean;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/**
 * Empirical Adversarial Challenger Test Suite for Milestone 3:
 * 1. ValidationBoardService cancel and retry mechanics:
 *    - Status transitions and task cancellation across queued, running, completed, and failed states.
 *    - Invariant preservation (attemptCount, version, completedAt, cancelRequestedAt).
 *    - Conflict protections and access control enforcement (unauthorized users, permission bounds).
 * 2. ProjectService modularization:
 *    - Method delegation from ProjectService to ProjectOutreachService and ReplySynthesisService.
 *    - Database transactional rollback under mid-flight failures for prospect mutations and message state transitions.
 */
@SpringBootTest(properties = {
        "anlyzr.board.worker.enabled=false",
        "OUTREACH_TRACKING_ENABLED=true",
        "spring.datasource.url=${SPRING_DATASOURCE_URL:jdbc:h2:mem:m3-challenger;DB_CLOSE_DELAY=-1;MODE=PostgreSQL}"
})
@ActiveProfiles("dev")
public class Milestone3ChallengerTest {

    @Autowired private UserRepository userRepository;
    @Autowired private ProjectRepository projectRepository;
    @Autowired private ValidationRunRepository validationRunRepository;
    @Autowired private AgentTaskRepository agentTaskRepository;
    @Autowired private ValidationBoardService validationBoardService;
    @Autowired private ProjectService projectService;
    @Autowired private ProspectRepository prospectRepository;
    @Autowired private OutreachMessageRepository outreachMessageRepository;
    @Autowired private CampaignRepository campaignRepository;
    @Autowired private SubscriptionRepository subscriptionRepository;
    @Autowired private TeamService teamService;
    @Autowired private TeamMembershipRepository teamMembershipRepository;
    @Autowired private JdbcTemplate jdbc;

    @SpyBean private ProjectOutreachService projectOutreachService;
    @SpyBean private ReplySynthesisService replySynthesisService;
    @SpyBean private OperationalAuditService auditService;

    // =========================================================================
    // Helpers
    // =========================================================================

    private User createUser(String role) {
        User u = new User();
        u.setEmail("m3.chal." + UUID.randomUUID() + "@anlyzr.test");
        u.setName("M3 Challenger " + role);
        u.setRole(role);
        u.setPassword("challenger-secret-hash");
        return userRepository.saveAndFlush(u);
    }

    private Project createProject(User user) {
        Project p = new Project();
        p.setUserId(user.getId());
        p.setName("M3 Empirical Challenge Project");
        p.setOriginalIdea("Validate resilient distributed consensus");
        p.setTargetCustomer("Distributed Systems Engineers");
        p.setStage("idea");
        p.setConfidence(50);
        return projectRepository.saveAndFlush(p);
    }

    private ValidationRun createRun(User user, Project project, String status) {
        ValidationRun run = new ValidationRun();
        run.setUserId(user.getId());
        run.setProjectId(project.getId());
        run.setStatus(status);
        run.setPipelineVersion("validation-board-v1");
        run.setInputIdea(project.getOriginalIdea());
        run.setInputTargetCustomer(project.getTargetCustomer());
        run.setAttemptCount(1);
        run.setVersion(1);
        run.setIdempotencyKey("m3-chal-run-" + UUID.randomUUID());
        return validationRunRepository.saveAndFlush(run);
    }

    private AgentTask createTask(String runId, String role, String status) {
        AgentTask t = new AgentTask();
        t.setRunId(runId);
        t.setRole(role);
        t.setStatus(status);
        t.setIteration(1);
        t.setAttemptCount(status.equals("running") || status.equals("completed") ? 1 : 0);
        if ("running".equals(status)) {
            t.setClaimedAt(Instant.now());
            t.setLeaseUntil(Instant.now().plusSeconds(600));
        }
        return agentTaskRepository.saveAndFlush(t);
    }

    // =========================================================================
    // Section 1: ValidationBoardService cancel and retry
    // =========================================================================

    @Test
    @DisplayName("Cancel queued run cancels all child tasks and sets completedAt and cancelRequestedAt")
    void cancel_queuedRun_cancelsAllTasksAndSetsCompletedAt() {
        User owner = createUser("founder");
        Project project = createProject(owner);
        ValidationRun run = createRun(owner, project, "queued");

        AgentTask task1 = createTask(run.getId(), "problem_investigator", "queued");
        AgentTask task2 = createTask(run.getId(), "customer_profiler", "queued");
        AgentTask task3 = createTask(run.getId(), "demand_evaluator", "queued");

        ValidationRun cancelled = validationBoardService.cancel(owner.getId(), project.getId(), run.getId());

        assertThat(cancelled.getStatus()).isEqualTo("cancelled");
        assertThat(cancelled.getCompletedAt()).isNotNull();
        assertThat(cancelled.getCancelRequestedAt()).isNotNull();

        // Verify database persistence
        ValidationRun reloadedRun = validationRunRepository.findById(run.getId()).orElseThrow();
        assertThat(reloadedRun.getStatus()).isEqualTo("cancelled");
        assertThat(reloadedRun.getCompletedAt()).isNotNull();
        assertThat(reloadedRun.getCancelRequestedAt()).isNotNull();

        List<AgentTask> tasks = agentTaskRepository.findByRunIdOrderById(run.getId());
        assertThat(tasks).hasSize(3);
        for (AgentTask t : tasks) {
            assertThat(t.getStatus()).isEqualTo("cancelled");
            assertThat(t.getLeaseUntil()).isNull();
            assertThat(t.getClaimedAt()).isNull();
        }

        // Verify run event emitted
        Integer eventCount = jdbc.queryForObject(
                "SELECT COUNT(*) FROM run_events WHERE run_id = ? AND event_type = 'run.cancelled'",
                Integer.class, run.getId());
        assertThat(eventCount).isGreaterThanOrEqualTo(1);
    }

    @Test
    @DisplayName("Cancel running run cancels active/queued tasks but preserves already completed tasks")
    void cancel_runningRun_cancelsActiveTasksAndPreservesCompleted() {
        User owner = createUser("founder");
        Project project = createProject(owner);
        ValidationRun run = createRun(owner, project, "running");

        AgentTask completedTask = createTask(run.getId(), "problem_investigator", "completed");
        AgentTask runningTask = createTask(run.getId(), "customer_profiler", "running");
        AgentTask queuedTask = createTask(run.getId(), "demand_evaluator", "queued");

        ValidationRun cancelled = validationBoardService.cancel(owner.getId(), project.getId(), run.getId());

        assertThat(cancelled.getStatus()).isEqualTo("cancelled");
        assertThat(cancelled.getCompletedAt()).isNotNull();

        AgentTask t1 = agentTaskRepository.findById(completedTask.getId()).orElseThrow();
        AgentTask t2 = agentTaskRepository.findById(runningTask.getId()).orElseThrow();
        AgentTask t3 = agentTaskRepository.findById(queuedTask.getId()).orElseThrow();

        assertThat(t1.getStatus()).as("Completed task must remain completed").isEqualTo("completed");
        assertThat(t2.getStatus()).as("Running task must be cancelled").isEqualTo("cancelled");
        assertThat(t2.getLeaseUntil()).isNull();
        assertThat(t2.getClaimedAt()).isNull();
        assertThat(t3.getStatus()).as("Queued task must be cancelled").isEqualTo("cancelled");
    }

    @Test
    @DisplayName("Cancel already completed run behaves safely and does not corrupt status or timestamp")
    void cancel_alreadyCompletedRun_behavesSafelyWithoutCorruption() {
        User owner = createUser("founder");
        Project project = createProject(owner);
        ValidationRun run = createRun(owner, project, "completed");
        Instant originalCompletedAt = Instant.now().minusSeconds(120).truncatedTo(java.time.temporal.ChronoUnit.MICROS);
        run.setCompletedAt(originalCompletedAt);
        run = validationRunRepository.saveAndFlush(run);

        AgentTask task = createTask(run.getId(), "judge", "completed");

        ValidationRun result = validationBoardService.cancel(owner.getId(), project.getId(), run.getId());

        assertThat(result.getStatus()).isEqualTo("completed");
        assertThat(result.getCompletedAt()).isEqualTo(originalCompletedAt);

        ValidationRun reloaded = validationRunRepository.findById(run.getId()).orElseThrow();
        assertThat(reloaded.getStatus()).isEqualTo("completed");
        assertThat(reloaded.getCompletedAt()).isEqualTo(originalCompletedAt);

        AgentTask reloadedTask = agentTaskRepository.findById(task.getId()).orElseThrow();
        assertThat(reloadedTask.getStatus()).isEqualTo("completed");
    }

    @Test
    @DisplayName("Cancel already cancelled run is idempotent")
    void cancel_alreadyCancelledRun_isIdempotent() {
        User owner = createUser("founder");
        Project project = createProject(owner);
        ValidationRun run = createRun(owner, project, "cancelled");
        Instant originalCompletedAt = Instant.now().minusSeconds(60).truncatedTo(java.time.temporal.ChronoUnit.MICROS);
        run.setCompletedAt(originalCompletedAt);
        run = validationRunRepository.saveAndFlush(run);

        ValidationRun result = validationBoardService.cancel(owner.getId(), project.getId(), run.getId());

        assertThat(result.getStatus()).isEqualTo("cancelled");
        assertThat(result.getCompletedAt()).isEqualTo(originalCompletedAt);
    }

    @Test
    @DisplayName("Cancel by unauthorized user fails access control with 404")
    void cancel_unauthorizedUser_failsAccessControl() {
        User owner = createUser("founder");
        User outsider = createUser("founder");
        Project project = createProject(owner);
        ValidationRun run = createRun(owner, project, "running");
        AgentTask task = createTask(run.getId(), "problem_investigator", "running");

        assertThatThrownBy(() -> validationBoardService.cancel(outsider.getId(), project.getId(), run.getId()))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> {
                    ResponseStatusException rse = (ResponseStatusException) ex;
                    assertThat(rse.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
                });

        // Verify run was NOT modified
        ValidationRun current = validationRunRepository.findById(run.getId()).orElseThrow();
        assertThat(current.getStatus()).isEqualTo("running");
        assertThat(agentTaskRepository.findById(task.getId()).orElseThrow().getStatus()).isEqualTo("running");
    }

    @Test
    @DisplayName("Cancel by team member without BOARD_RUN permission fails with 403 Forbidden")
    void cancel_teamMemberWithoutBoardRunPermission_failsWithForbidden() {
        User owner = createUser("founder");
        User viewer = createUser("viewer");
        Project project = createProject(owner);
        ValidationRun run = createRun(owner, project, "running");

        // Set up active team subscription for owner
        Subscription sub = new Subscription();
        sub.setUserId(owner.getId());
        sub.setTier("team");
        sub.setStripeStatus("active");
        sub.setCreditsRemaining(100);
        sub.setCreditsTotal(100);
        subscriptionRepository.saveAndFlush(sub);

        // Save a role with only PROJECT_READ (no BOARD_RUN)
        var readerRole = teamService.saveRole(owner.getId(), owner.getId(), null, "ViewerRole",
                Set.of(TeamPermission.PROJECT_READ));

        TeamMembership membership = new TeamMembership();
        membership.setOwnerUserId(owner.getId());
        membership.setMemberUserId(viewer.getId());
        membership.setRoleKey(readerRole.id());
        teamMembershipRepository.saveAndFlush(membership);

        assertThatThrownBy(() -> validationBoardService.cancel(viewer.getId(), project.getId(), run.getId()))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> {
                    ResponseStatusException rse = (ResponseStatusException) ex;
                    assertThat(rse.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
                });
    }

    @Test
    @DisplayName("Retry failed run requeues failed/cancelled tasks, increments attemptCount and clears completedAt")
    void retry_failedRun_requeuesTasksAndClearsCompletedAt() {
        User owner = createUser("founder");
        Project project = createProject(owner);
        ValidationRun run = createRun(owner, project, "failed");
        run.setAttemptCount(1);
        run.setVersion(1);
        run.setCompletedAt(Instant.now().minusSeconds(30));
        run = validationRunRepository.saveAndFlush(run);

        AgentTask t1 = createTask(run.getId(), "problem_investigator", "completed");
        AgentTask t2 = createTask(run.getId(), "customer_profiler", "failed");
        t2.setErrorCode("worker_interrupted");
        t2.setErrorMessage("Worker lease expired");
        t2.setAttemptCount(1);
        t2 = agentTaskRepository.saveAndFlush(t2);

        AgentTask t3 = createTask(run.getId(), "demand_evaluator", "cancelled");

        ValidationRun retried = validationBoardService.retry(owner.getId(), project.getId(), run.getId());

        assertThat(retried.getStatus()).isEqualTo("queued");
        assertThat(retried.getCompletedAt()).isNull();
        assertThat(retried.getCancelRequestedAt()).isNull();
        assertThat(retried.getAttemptCount()).isEqualTo(2);
        assertThat(retried.getVersion()).isEqualTo(2);

        // Verify task state in database
        AgentTask loadedT1 = agentTaskRepository.findById(t1.getId()).orElseThrow();
        AgentTask loadedT2 = agentTaskRepository.findById(t2.getId()).orElseThrow();
        AgentTask loadedT3 = agentTaskRepository.findById(t3.getId()).orElseThrow();

        assertThat(loadedT1.getStatus()).as("Completed tasks must remain completed").isEqualTo("completed");

        assertThat(loadedT2.getStatus()).as("Failed task must be requeued").isEqualTo("queued");
        assertThat(loadedT2.getAttemptCount()).isZero();
        assertThat(loadedT2.getErrorCode()).isNull();
        assertThat(loadedT2.getErrorMessage()).isNull();
        assertThat(loadedT2.getLeaseUntil()).isNull();
        assertThat(loadedT2.getClaimedAt()).isNull();

        assertThat(loadedT3.getStatus()).as("Cancelled task must be requeued").isEqualTo("queued");
        assertThat(loadedT3.getAttemptCount()).isZero();

        // Verify retry event emitted
        Integer eventCount = jdbc.queryForObject(
                "SELECT COUNT(*) FROM run_events WHERE run_id = ? AND event_type = 'run.retried'",
                Integer.class, run.getId());
        assertThat(eventCount).isGreaterThanOrEqualTo(1);
    }

    @Test
    @DisplayName("Retry cancelled run requeues tasks correctly")
    void retry_cancelledRun_requeuesTasks() {
        User owner = createUser("founder");
        Project project = createProject(owner);
        ValidationRun run = createRun(owner, project, "cancelled");
        run.setAttemptCount(0);
        run.setCompletedAt(Instant.now().minusSeconds(10));
        run = validationRunRepository.saveAndFlush(run);

        AgentTask task = createTask(run.getId(), "problem_investigator", "cancelled");

        ValidationRun retried = validationBoardService.retry(owner.getId(), project.getId(), run.getId());

        assertThat(retried.getStatus()).isEqualTo("queued");
        assertThat(retried.getCompletedAt()).isNull();
        assertThat(retried.getAttemptCount()).isEqualTo(1);
        assertThat(agentTaskRepository.findById(task.getId()).orElseThrow().getStatus()).isEqualTo("queued");
    }

    @Test
    @DisplayName("Retry conflict rules: running/completed status, missing inputs, and attempt cap")
    void retry_conflictScenarios_enforcesInvariants() {
        User owner = createUser("founder");
        Project project = createProject(owner);

        // 1. Retry running run -> 409
        ValidationRun runningRun = createRun(owner, project, "running");
        assertThatThrownBy(() -> validationBoardService.retry(owner.getId(), project.getId(), runningRun.getId()))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> assertThat(((ResponseStatusException) ex).getStatusCode()).isEqualTo(HttpStatus.CONFLICT));

        // 2. Retry completed run -> 409
        ValidationRun completedRun = createRun(owner, project, "completed");
        assertThatThrownBy(() -> validationBoardService.retry(owner.getId(), project.getId(), completedRun.getId()))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> assertThat(((ResponseStatusException) ex).getStatusCode()).isEqualTo(HttpStatus.CONFLICT));

        // 3. Retry run without starting inputs -> 409
        ValidationRun missingInputRun = createRun(owner, project, "failed");
        missingInputRun.setInputIdea(null);
        validationRunRepository.saveAndFlush(missingInputRun);
        final String missingRunId = missingInputRun.getId();
        assertThatThrownBy(() -> validationBoardService.retry(owner.getId(), project.getId(), missingRunId))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> assertThat(((ResponseStatusException) ex).getStatusCode()).isEqualTo(HttpStatus.CONFLICT));

        // 4. Retry run exceeding attempt limit (attemptCount >= 2) -> 409
        ValidationRun maxAttemptRun = createRun(owner, project, "failed");
        maxAttemptRun.setAttemptCount(2);
        validationRunRepository.saveAndFlush(maxAttemptRun);
        final String maxRunId = maxAttemptRun.getId();
        assertThatThrownBy(() -> validationBoardService.retry(owner.getId(), project.getId(), maxRunId))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> assertThat(((ResponseStatusException) ex).getStatusCode()).isEqualTo(HttpStatus.CONFLICT));
    }

    // =========================================================================
    // Section 2: ProjectService modularization & transactional rollback
    // =========================================================================

    private Prospect createProspect(String projectId, String state) {
        Prospect p = new Prospect();
        p.setProjectId(projectId);
        p.setCompany("Apex Quantum");
        p.setState(state);
        p.setVerificationState("synthetic");
        return prospectRepository.saveAndFlush(p);
    }

    private Campaign createCampaign(String projectId) {
        Campaign c = new Campaign();
        c.setProjectId(projectId);
        c.setName("Spring Outreach 2026");
        c.setStatus("draft");
        return campaignRepository.saveAndFlush(c);
    }

    @Test
    @DisplayName("ProjectService.saveOutreachMessage delegates to ProjectOutreachService")
    void delegation_saveOutreachMessage_invokesProjectOutreachService() {
        User owner = createUser("founder");
        Project project = createProject(owner);
        Prospect prospect = createProspect(project.getId(), "qualified");

        SaveOutreachMessageReq req = new SaveOutreachMessageReq(
                null, prospect.getId(), null,
                "Adversarial Testing Partnership", "Hi team, let's connect.",
                "draft", null
        );

        BusinessProjectDto result = projectService.saveOutreachMessage(owner.getId(), project.getId(), req);

        assertThat(result).isNotNull();
        assertThat(result.id()).isEqualTo(project.getId());
        verify(projectOutreachService, times(1)).saveOutreachMessage(
                eq(owner.getId()), eq(project.getId()), eq(req)
        );
    }

    @Test
    @DisplayName("ProjectService.updateProspectState delegates to ProjectOutreachService")
    void delegation_updateProspectState_invokesProjectOutreachService() {
        User owner = createUser("founder");
        Project project = createProject(owner);
        Prospect prospect = createProspect(project.getId(), "discovered");

        BusinessProjectDto result = projectService.updateProspectState(
                owner.getId(), project.getId(), prospect.getId(), "qualified", null, null
        );

        assertThat(result).isNotNull();
        verify(projectOutreachService, times(1)).updateProspectState(
                eq(owner.getId()), eq(project.getId()), eq(prospect.getId()), eq("qualified"), isNull(), isNull()
        );
    }

    @Test
    @DisplayName("ProjectService.recordCampaignReplies delegates to ProjectOutreachService")
    void delegation_recordCampaignReplies_invokesProjectOutreachService() {
        User owner = createUser("founder");
        Project project = createProject(owner);
        Campaign campaign = createCampaign(project.getId());
        Prospect prospect = createProspect(project.getId(), "contacted");

        List<ReplyReq> replies = List.of(
                new ReplyReq("positive", "We are interested in a pilot", prospect.getId())
        );

        BusinessProjectDto result = projectService.recordCampaignReplies(
                owner.getId(), project.getId(), campaign.getId(), replies
        );

        assertThat(result).isNotNull();
        verify(projectOutreachService, times(1)).recordCampaignReplies(
                eq(owner.getId()), eq(project.getId()), eq(campaign.getId()), eq(replies)
        );
    }

    @Test
    @DisplayName("ProjectService.synthesizeReplies delegates to ReplySynthesisService")
    void delegation_synthesizeReplies_invokesReplySynthesisService() {
        User owner = createUser("founder");
        Project project = createProject(owner);

        // synthesizeReplies requires replies to exist or will throw 400 Bad Request from ReplySynthesisService
        // We assert that the call reaches replySynthesisService regardless of response
        try {
            projectService.synthesizeReplies(owner.getId(), project.getId());
        } catch (ResponseStatusException ignored) {}

        verify(replySynthesisService, times(1)).synthesizeReplies(
                eq(owner.getId()), eq(project.getId()), any(), any(), any(), anyBoolean(), any()
        );
    }

    @Test
    @DisplayName("Transactional rollback: when prospect update fails midway, prospect mutation is rolled back")
    void transactionalRollback_prospectMutationFailure_rollsBackProspectState() {
        User owner = createUser("founder");
        Project project = createProject(owner);
        Prospect prospect = createProspect(project.getId(), "discovered");
        final String initialCompany = prospect.getCompany();

        // Simulate a database/audit flush error occurring after prospect is saved
        doThrow(new RuntimeException("Simulated audit write failure for PROSPECT_UPDATED"))
                .when(auditService).record(any(), any(), eq("PROSPECT_UPDATED"), any(), any(), any());

        assertThatThrownBy(() -> projectService.updateProspectState(
                owner.getId(), project.getId(), prospect.getId(), "contacted", null, null
        )).isInstanceOf(RuntimeException.class)
          .hasMessageContaining("Simulated audit write failure");

        // Verify that the prospect state in the database was NOT committed as "contacted"
        Prospect reloaded = prospectRepository.findById(prospect.getId()).orElseThrow();
        assertThat(reloaded.getState())
                .as("Prospect state must roll back to 'discovered' on transaction failure")
                .isEqualTo("discovered");
        assertThat(reloaded.getCompany()).isEqualTo(initialCompany);

        // Reset spy
        reset(auditService);
    }

    @Test
    @DisplayName("Transactional rollback: when message state change fails midway, review state mutation is rolled back")
    void transactionalRollback_messageStateFailure_rollsBackMessageReviewState() {
        User owner = createUser("founder");
        Project project = createProject(owner);
        Prospect prospect = createProspect(project.getId(), "qualified");

        OutreachMessage msg = new OutreachMessage();
        msg.setProjectId(project.getId());
        msg.setProspectId(prospect.getId());
        msg.setSubject("Initial Outreach");
        msg.setBody("Hello");
        msg.setReviewState("draft");
        OutreachMessage savedMsg = outreachMessageRepository.saveAndFlush(msg);
        final String savedMsgId = savedMsg.getId();

        // Simulate audit flush failure on OUTREACH_MESSAGE_STATE_CHANGED
        doThrow(new RuntimeException("Simulated audit write failure for OUTREACH_MESSAGE_STATE_CHANGED"))
                .when(auditService).record(any(), any(), eq("OUTREACH_MESSAGE_STATE_CHANGED"), any(), any(), any());

        assertThatThrownBy(() -> projectService.updateOutreachMessageState(
                owner.getId(), project.getId(), savedMsgId, "approved"
        )).isInstanceOf(RuntimeException.class)
          .hasMessageContaining("Simulated audit write failure");

        // Verify that the message in DB remains in "draft"
        OutreachMessage reloaded = outreachMessageRepository.findById(savedMsgId).orElseThrow();
        assertThat(reloaded.getReviewState())
                .as("Message review state must roll back to 'draft'")
                .isEqualTo("draft");

        reset(auditService);
    }

    @Test
    @DisplayName("Transactional rollback: when save new outreach message fails midway, row insertion is rolled back")
    void transactionalRollback_saveOutreachMessageFailure_rollsBackInsertion() {
        User owner = createUser("founder");
        Project project = createProject(owner);
        Prospect prospect = createProspect(project.getId(), "qualified");

        long initialCount = outreachMessageRepository.findByProjectIdOrderByCreatedAtDesc(project.getId()).size();

        SaveOutreachMessageReq req = new SaveOutreachMessageReq(
                null, prospect.getId(), null,
                "New Outreach Pitch", "Pitch content",
                "draft", null
        );

        // Simulate audit failure after outreach message row is saved
        doThrow(new RuntimeException("Simulated audit write failure for OUTREACH_MESSAGE_SAVED"))
                .when(auditService).record(any(), any(), eq("OUTREACH_MESSAGE_SAVED"), any(), any(), any());

        assertThatThrownBy(() -> projectService.saveOutreachMessage(owner.getId(), project.getId(), req))
                .isInstanceOf(RuntimeException.class)
                .hasMessageContaining("Simulated audit write failure");

        // Verify count of messages did not increase
        long postCount = outreachMessageRepository.findByProjectIdOrderByCreatedAtDesc(project.getId()).size();
        assertThat(postCount)
                .as("Message insertion must be rolled back, maintaining initial message count")
                .isEqualTo(initialCount);

        reset(auditService);
    }

    @Test
    @DisplayName("Transactional rollback: business validation failure (verified state without email) rolls back")
    void transactionalRollback_businessValidationFailure_rollsBack() {
        User owner = createUser("founder");
        Project project = createProject(owner);
        Prospect prospect = createProspect(project.getId(), "discovered");

        assertThatThrownBy(() -> projectService.updateProspectState(
                owner.getId(), project.getId(), prospect.getId(), "qualified", "verified", null
        )).isInstanceOf(ResponseStatusException.class)
          .satisfies(ex -> assertThat(((ResponseStatusException) ex).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST));

        Prospect reloaded = prospectRepository.findById(prospect.getId()).orElseThrow();
        assertThat(reloaded.getState()).isEqualTo("discovered");
        assertThat(reloaded.getVerificationState()).isEqualTo("synthetic");
    }
}

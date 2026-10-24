package dev.anlyzr.api.auth;

import dev.anlyzr.api.outreach.CampaignDeliveryListener;
import dev.anlyzr.api.outreach.CampaignDispatcherService;
import dev.anlyzr.api.project.AutonomousValidationService;
import dev.anlyzr.api.team.TeamMembership;
import dev.anlyzr.api.team.TeamMembershipRepository;
import dev.anlyzr.controlplane.ValidationBoardService;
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
import dev.anlyzr.security.JwtUtil;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
        "anlyzr.board.worker.enabled=false",
        "anlyzr.board.rate-limit.max-starts-per-workspace=20",
        "spring.datasource.url=${SPRING_DATASOURCE_URL:jdbc:h2:mem:run-dispatch-audit;DB_CLOSE_DELAY=-1;DB_CLOSE_ON_EXIT=FALSE;MODE=PostgreSQL}"
})
@AutoConfigureMockMvc
@ActiveProfiles("dev")
class RunDispatchAuditIntegrationTest {
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired JwtUtil jwt;
    @Autowired UserRepository users;
    @Autowired ProjectRepository projects;
    @Autowired SubscriptionRepository subscriptions;
    @Autowired TeamMembershipRepository memberships;
    @Autowired CampaignRepository campaigns;
    @Autowired ProspectRepository prospects;
    @Autowired OutreachMessageRepository messages;
    @Autowired ValidationBoardService board;
    @Autowired AutonomousValidationService autonomous;
    @Autowired CampaignDispatcherService dispatcher;
    @Autowired PlatformTransactionManager transactions;
    @MockBean CampaignDeliveryListener deliveryListener;

    @Test
    void boardStartAuditsActualMemberOnceAndRollsBackWithQueuedTasks() throws Exception {
        Workspace workspace = workspace();
        User stranger = user();
        String endpoint = "/api/projects/" + workspace.project().getId() + "/validation-board-runs";
        mvc.perform(post(endpoint).header("Authorization", bearer(stranger)).header("Idempotency-Key", "denied")
                .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isNotFound());
        assertThat(auditCount(workspace.project().getId())).isZero();
        for (int attempt = 0; attempt < 2; attempt++) {
            mvc.perform(post(endpoint).header("Authorization", bearer(workspace.member()))
                    .header("Idempotency-Key", "PRIVATE_IDEMPOTENCY_KEY")
                    .contentType(MediaType.APPLICATION_JSON).content("{}"))
                    .andExpect(status().isAccepted());
        }
        var run = board.start(workspace.member().getId(), workspace.project().getId(), "PRIVATE_IDEMPOTENCY_KEY", null, null);
        assertThat(jdbc.queryForMap("SELECT user_id, action, resource_type, resource_id, outcome FROM audit_events WHERE project_id = ?",
                workspace.project().getId())).containsEntry("user_id", workspace.member().getId())
                .containsEntry("action", "VALIDATION_BOARD_STARTED").containsEntry("resource_type", "VALIDATION_RUN")
                .containsEntry("resource_id", run.getId()).containsEntry("outcome", "SUCCEEDED");
        assertThat(auditCount(workspace.project().getId())).isEqualTo(1);

        assertThatThrownBy(() -> new TransactionTemplate(transactions).executeWithoutResult(status -> {
            board.start(workspace.member().getId(), workspace.project().getId(), "rollback", null, null);
            throw new IllegalStateException("Abort queued board");
        })).isInstanceOf(IllegalStateException.class);
        assertThat(auditCount(workspace.project().getId())).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM validation_runs WHERE project_id = ?", Integer.class,
                workspace.project().getId())).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM agent_tasks WHERE run_id = ?", Integer.class, run.getId())).isEqualTo(10);
    }

    @Test
    void autonomousReplayWritesOneAuditWithoutConstraints() {
        Workspace workspace = workspace();
        var first = autonomous.start(workspace.member().getId(), workspace.project().getId(), "validate_current_idea", 1,
                "PRIVATE_CONSTRAINTS buyer@example.test");
        var replay = autonomous.start(workspace.member().getId(), workspace.project().getId(), "validate_current_idea", 1, null);
        assertThat(replay.getId()).isEqualTo(first.getId());
        assertThat(auditCount(workspace.project().getId())).isEqualTo(1);
        var event = jdbc.queryForMap("SELECT user_id, action, resource_type, resource_id, outcome FROM audit_events WHERE project_id = ?",
                workspace.project().getId());
        assertThat(event).containsEntry("user_id", workspace.member().getId())
                .containsEntry("action", "AUTONOMOUS_VALIDATION_STARTED").containsEntry("resource_id", first.getId());
        assertThat(event.toString()).doesNotContain("PRIVATE_CONSTRAINTS", "buyer@example.test");
    }

    @Test
    void manualClaimAndCompletionKeepUserProvenanceAndAtomicAudits() throws Exception {
        Workspace workspace = workspace();
        var run = board.start(workspace.member().getId(), workspace.project().getId(), UUID.randomUUID().toString(), null, null);
        String endpoint = "/api/projects/" + workspace.project().getId() + "/validation-board-runs/" + run.getId() + "/tasks";
        mvc.perform(post(endpoint + "/claim").header("Authorization", bearer(user())))
                .andExpect(status().isNotFound());
        assertThat(auditCount(workspace.project().getId())).isEqualTo(1);
        var response = mvc.perform(post(endpoint + "/claim").header("Authorization", bearer(workspace.member())))
                .andExpect(status().isOk()).andReturn();
        String taskId = new com.fasterxml.jackson.databind.ObjectMapper().readTree(response.getResponse().getContentAsString()).path("id").asText();
        assertThat(jdbc.queryForMap("SELECT actor_type, actor_id FROM run_events WHERE run_id = ? AND event_type = 'task.claimed'",
                run.getId())).containsEntry("actor_type", "user").containsEntry("actor_id", workspace.member().getId());
        assertThat(auditCount(workspace.project().getId())).isEqualTo(2);

        String completion = endpoint + "/" + taskId + "/complete";
        mvc.perform(post(completion).header("Authorization", bearer(user())).contentType(MediaType.APPLICATION_JSON)
                .content("{\"summary\":\"PRIVATE_MANUAL_RESULT\"}"))
                .andExpect(status().isNotFound());
        assertThat(auditCount(workspace.project().getId())).isEqualTo(2);
        assertThatThrownBy(() -> new TransactionTemplate(transactions).executeWithoutResult(status -> {
            board.complete(workspace.member().getId(), workspace.project().getId(), run.getId(), taskId,
                    new ValidationBoardService.Result("PRIVATE_MANUAL_RESULT", null, null, null, null, null),
                    new ValidationBoardService.Usage(0, 0, 0));
            throw new IllegalStateException("Abort manual completion");
        })).isInstanceOf(IllegalStateException.class);
        assertThat(auditCount(workspace.project().getId())).isEqualTo(2);
        assertThat(jdbc.queryForObject("SELECT status FROM agent_tasks WHERE id = ?", String.class, taskId)).isEqualTo("running");
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM run_artifacts WHERE task_id = ?", Integer.class, taskId)).isZero();

        mvc.perform(post(completion).header("Authorization", bearer(workspace.member())).contentType(MediaType.APPLICATION_JSON)
                .content("{\"summary\":\"PRIVATE_MANUAL_RESULT\"}"))
                .andExpect(status().isNoContent());
        assertThat(jdbc.queryForMap("SELECT actor_type, actor_id FROM run_events WHERE run_id = ? AND event_type = 'task.completed'",
                run.getId())).containsEntry("actor_type", "user").containsEntry("actor_id", workspace.member().getId());
        assertThat(auditCount(workspace.project().getId())).isEqualTo(3);
        var auditEvents = jdbc.queryForList("SELECT user_id, action, resource_type, resource_id, outcome FROM audit_events WHERE project_id = ? AND resource_type = 'AGENT_TASK'",
                workspace.project().getId());
        assertThat(auditEvents).hasSize(2).allSatisfy(event -> {
            assertThat(event).containsEntry("user_id", workspace.member().getId()).containsEntry("resource_id", taskId)
                    .containsEntry("outcome", "SUCCEEDED");
            assertThat(event.toString()).doesNotContain("PRIVATE_MANUAL_RESULT");
        });
        assertThat(auditEvents.stream().map(event -> event.get("action")).toList())
                .containsExactlyInAnyOrder("VALIDATION_TASK_CLAIMED", "VALIDATION_TASK_COMPLETED");
    }

    @Test
    void dispatchAuditUsesAuthenticatedActorAndSharesQueueTransaction() throws Exception {
        Workspace workspace = workspace();
        Campaign campaign = campaign(workspace.project());
        String endpoint = "/api/projects/" + workspace.project().getId() + "/campaigns/" + campaign.getId() + "/dispatch";
        mvc.perform(post(endpoint).header("Authorization", bearer(user())))
                .andExpect(status().isNotFound());
        assertThat(auditCount(workspace.project().getId())).isZero();

        assertThatThrownBy(() -> new TransactionTemplate(transactions).executeWithoutResult(status -> {
            dispatcher.dispatch(workspace.owner().getId(), workspace.project().getId(), campaign.getId());
            throw new IllegalStateException("Abort queue");
        })).isInstanceOf(IllegalStateException.class);
        assertThat(auditCount(workspace.project().getId())).isZero();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM outreach_delivery_log WHERE campaign_id = ?", Integer.class,
                campaign.getId())).isZero();
        assertThat(campaigns.findById(campaign.getId()).orElseThrow().getStatus()).isEqualTo("approved");

        mvc.perform(post(endpoint).header("Authorization", bearer(workspace.owner())))
                .andExpect(status().isOk());
        assertThat(jdbc.queryForMap("SELECT user_id, action, resource_type, resource_id, outcome FROM audit_events WHERE project_id = ?",
                workspace.project().getId())).containsEntry("user_id", workspace.owner().getId())
                .containsEntry("action", "CAMPAIGN_DISPATCH_QUEUED").containsEntry("resource_type", "CAMPAIGN")
                .containsEntry("resource_id", campaign.getId()).containsEntry("outcome", "SUCCEEDED");
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM outreach_delivery_log WHERE campaign_id = ?", Integer.class,
                campaign.getId())).isEqualTo(1);
        mvc.perform(post(endpoint).header("Authorization", bearer(workspace.owner())))
                .andExpect(status().isBadRequest());
        assertThat(auditCount(workspace.project().getId())).isEqualTo(1);
    }

    private Campaign campaign(Project project) {
        Campaign campaign = new Campaign();
        campaign.setProjectId(project.getId()); campaign.setName("PRIVATE_CAMPAIGN_NAME"); campaign.setStatus("approved");
        campaign = campaigns.saveAndFlush(campaign);
        Prospect prospect = new Prospect();
        prospect.setProjectId(project.getId()); prospect.setCompany("PRIVATE_COMPANY");
        prospect.setVerificationState("verified"); prospect.setRecipientEmail("buyer@example.test");
        prospect = prospects.saveAndFlush(prospect);
        OutreachMessage message = new OutreachMessage();
        message.setProjectId(project.getId()); message.setCampaignId(campaign.getId()); message.setProspectId(prospect.getId());
        message.setSubject("PRIVATE_SUBJECT"); message.setBody("PRIVATE_BODY"); message.setReviewState("approved");
        messages.saveAndFlush(message);
        return campaign;
    }

    private Workspace workspace() {
        User owner = user(), member = user();
        Subscription subscription = new Subscription(); subscription.setUserId(owner.getId()); subscription.setTier("team");
        subscriptions.saveAndFlush(subscription);
        TeamMembership membership = new TeamMembership(); membership.setOwnerUserId(owner.getId()); membership.setMemberUserId(member.getId());
        memberships.saveAndFlush(membership);
        Project project = new Project(); project.setUserId(owner.getId()); project.setName("Audit test");
        project.setOriginalIdea("Private idea"); project.setTargetCustomer("Teams");
        return new Workspace(projects.saveAndFlush(project), owner, member);
    }

    private User user() {
        User user = new User(); user.setName("Audit user"); user.setEmail(UUID.randomUUID() + "@example.test");
        user.setPassword("unused"); user.setRole("founder"); return users.saveAndFlush(user);
    }

    private int auditCount(String projectId) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM audit_events WHERE project_id = ?", Integer.class, projectId);
    }
    private String bearer(User user) { return "Bearer " + jwt.generateToken(user.getId(), user.getEmail()); }
    private record Workspace(Project project, User owner, User member) {}
}

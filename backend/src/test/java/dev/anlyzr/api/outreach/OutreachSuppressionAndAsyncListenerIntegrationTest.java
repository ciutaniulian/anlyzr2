package dev.anlyzr.api.outreach;

import dev.anlyzr.api.auth.EmailService;
import dev.anlyzr.domain.campaign.Campaign;
import dev.anlyzr.domain.campaign.CampaignRepository;
import dev.anlyzr.domain.outreach.DeliveryLog;
import dev.anlyzr.domain.outreach.DeliveryLogRepository;
import dev.anlyzr.domain.outreach.EmailSuppression;
import dev.anlyzr.domain.outreach.EmailSuppressionRepository;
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
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
        "anlyzr.board.worker.enabled=false",
        "spring.datasource.url=jdbc:h2:mem:outreach-suppression-async;DB_CLOSE_DELAY=-1;MODE=PostgreSQL",
        "OUTREACH_INBOUND_WEBHOOK_ENABLED=true",
        "OUTREACH_INBOUND_WEBHOOK_SECRET=local-inbound-secret",
        "OUTREACH_REPLY_DOMAIN=replies.example.test",
        "RESEND_API_KEY=re_test_key",
        "RESEND_WEBHOOK_SECRET=whsec_dGVzdC1yZXNlbmQtc2VjcmV0LWtleQ==",
        "OUTREACH_MAX_RETRIES=3",
        "OUTREACH_RATE_LIMIT_PER_HOUR=50"
})
@AutoConfigureMockMvc
@ActiveProfiles("dev")
class OutreachSuppressionAndAsyncListenerIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JwtUtil jwt;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private UserRepository users;
    @Autowired private ProjectRepository projects;
    @Autowired private ProspectRepository prospects;
    @Autowired private CampaignRepository campaigns;
    @Autowired private OutreachMessageRepository messages;
    @Autowired private DeliveryLogRepository deliveries;
    @Autowired private EmailSuppressionRepository suppressions;
    @Autowired private SubscriptionRepository subscriptions;
    @Autowired private CampaignDispatcherService dispatcher;
    @Autowired private OutreachDeliveryAttemptService attempts;
    @MockBean private EmailService emailService;

    @BeforeEach
    void resetEmailMocks() {
        reset(emailService);
    }

    @Test
    @DisplayName("Real async CampaignDeliveryListener (AFTER_COMMIT + @Async) dispatches and sends email without @MockBean")
    void realAsyncCampaignDeliveryListenerDispatchesAfterCommit() throws Exception {
        Fixture f = createFixture("async-valid@example.test", "approved");

        CountDownLatch emailSentLatch = new CountDownLatch(1);
        doAnswer(invocation -> {
            emailSentLatch.countDown();
            return null;
        }).when(emailService).sendOutreachEmail(eq("async-valid@example.test"), any(), eq("Quick question"), anyString(), anyString(), any());

        mvc.perform(post("/api/projects/" + f.project().getId() + "/campaigns/" + f.campaign().getId() + "/dispatch")
                        .header("Authorization", f.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.queuedCount").value(1));

        assertThat(emailSentLatch.await(10, TimeUnit.SECONDS)).isTrue();

        long deadline = System.currentTimeMillis() + 5000;
        while (System.currentTimeMillis() < deadline) {
            Campaign updated = campaigns.findById(f.campaign().getId()).orElseThrow();
            if ("complete".equals(updated.getStatus())) break;
            Thread.sleep(50);
        }

        List<DeliveryLog> logs = deliveries.findByCampaignIdOrderByCreatedAtDesc(f.campaign().getId());
        assertThat(logs).hasSize(1);
        assertThat(logs.getFirst().getStatus()).isEqualTo(DeliveryLog.Status.sent);
        assertThat(campaigns.findById(f.campaign().getId()).orElseThrow().getStatus()).isEqualTo("complete");
    }

    @Test
    @DisplayName("Suppressed, unsubscribed, and bounced recipients cannot be dispatched or claimed")
    void suppressedUnsubscribedAndBouncedRecipientsCannotBeDispatchedOrClaimed() throws Exception {
        // 1. Suppressed via Resend bounce webhook
        Fixture bouncedFixture = createFixture("hardbounce@example.test", "approved");
        String rawBounce = "{\"type\":\"email.bounced\",\"data\":{\"email_id\":\"re-1\",\"to\":[\"HardBounce@Example.test\"]}}";
        String ts = Long.toString(Instant.now().getEpochSecond());
        byte[] key = Base64.getDecoder().decode("dGVzdC1yZXNlbmQtc2VjcmV0LWtleQ==");
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(key, "HmacSHA256"));
        String sig = "v1," + Base64.getEncoder().encodeToString(
                mac.doFinal(("svix-1." + ts + "." + rawBounce).getBytes(StandardCharsets.UTF_8)));

        mvc.perform(post("/api/webhooks/email/resend")
                        .header("svix-id", "svix-1")
                        .header("svix-timestamp", ts)
                        .header("svix-signature", sig)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(rawBounce))
                .andExpect(status().isOk());

        assertThat(suppressions.existsByEmail("hardbounce@example.test")).isTrue();
        assertThat(prospects.findById(bouncedFixture.prospect().getId()).orElseThrow().getState()).isEqualTo("bounced");

        // Dispatching campaign with bounced recipient queues 0 messages
        mvc.perform(post("/api/projects/" + bouncedFixture.project().getId() + "/campaigns/" + bouncedFixture.campaign().getId() + "/dispatch")
                        .header("Authorization", bouncedFixture.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.queuedCount").value(0));
        verifyNoInteractions(emailService);

        // 2. Unsubscribed via SendGrid inbound reply webhook
        Fixture unsubFixture = createFixture("optout@example.test", "contacted");
        DeliveryLog priorDelivery = new DeliveryLog();
        priorDelivery.setProjectId(unsubFixture.project().getId());
        priorDelivery.setCampaignId(unsubFixture.campaign().getId());
        priorDelivery.setOutreachMessageId(unsubFixture.message().getId());
        priorDelivery.setToEmail("optout@example.test");
        priorDelivery.setIdempotencyKey("prior-" + UUID.randomUUID());
        priorDelivery.setStatus(DeliveryLog.Status.sent);
        deliveries.saveAndFlush(priorDelivery);

        mvc.perform(post("/api/webhooks/email/inbound")
                        .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                        .param("key", "local-inbound-secret")
                        .param("from", "OptOut <OptOut@example.test>")
                        .param("to", "reply+" + unsubFixture.campaign().getId() + "@replies.example.test")
                        .param("headers", "Message-ID: <unsub-msg-1>\n")
                        .param("text", "Please unsubscribe and remove me from your mailing list."))
                .andExpect(status().isOk());

        assertThat(suppressions.existsByEmail("optout@example.test")).isTrue();
        assertThat(prospects.findById(unsubFixture.prospect().getId()).orElseThrow().getState()).isEqualTo("not_interested");

        // Second campaign to the same unsubscribed recipient cannot queue
        Campaign secondCampaign = new Campaign();
        secondCampaign.setProjectId(unsubFixture.project().getId());
        secondCampaign.setName("Follow-up Campaign");
        secondCampaign.setStatus("approved");
        secondCampaign = campaigns.saveAndFlush(secondCampaign);

        OutreachMessage followUpMsg = new OutreachMessage();
        followUpMsg.setProjectId(unsubFixture.project().getId());
        followUpMsg.setCampaignId(secondCampaign.getId());
        followUpMsg.setProspectId(unsubFixture.prospect().getId());
        followUpMsg.setSubject("Follow up");
        followUpMsg.setBody("Checking in again");
        followUpMsg.setReviewState("approved");
        followUpMsg = messages.saveAndFlush(followUpMsg);

        CampaignDispatcherService.DispatchStartedDto secondResult =
                dispatcher.dispatch(unsubFixture.project().getId(), secondCampaign.getId());
        assertThat(secondResult.queuedCount()).isZero();

        // 3. Even if a delivery row was already queued before suppression, claim() refuses and marks it failed
        Fixture preQueuedFixture = createFixture("prequeued@example.test", "approved");
        DeliveryLog preQueued = new DeliveryLog();
        preQueued.setProjectId(preQueuedFixture.project().getId());
        preQueued.setCampaignId(preQueuedFixture.campaign().getId());
        preQueued.setOutreachMessageId(preQueuedFixture.message().getId());
        preQueued.setToEmail("prequeued@example.test");
        preQueued.setApprovedSubject("Quick question");
        preQueued.setApprovedBody("Hello there");
        preQueued.setIdempotencyKey("prequeued-" + UUID.randomUUID());
        preQueued.setStatus(DeliveryLog.Status.queued);
        preQueued = deliveries.saveAndFlush(preQueued);

        suppressions.saveAndFlush(new EmailSuppression("prequeued@example.test", "unsubscribed", "manual"));

        int claimed = attempts.claim(preQueuedFixture.project().getId(), preQueued.getId(), 50);
        assertThat(claimed).isEqualTo(-1);
        DeliveryLog afterClaim = deliveries.findById(preQueued.getId()).orElseThrow();
        assertThat(afterClaim.getStatus()).isEqualTo(DeliveryLog.Status.failed);
        assertThat(afterClaim.getErrorMessage()).contains("suppressed");
        verifyNoInteractions(emailService);
    }

    @Test
    @DisplayName("Empty campaign approval rejects with 400 before deducting user credits")
    void emptyCampaignApprovalDoesNotBurnUserCredits() throws Exception {
        User owner = new User();
        owner.setName("Credit Guard");
        owner.setEmail(UUID.randomUUID() + "@example.test");
        owner.setPassword("unused");
        owner.setRole("founder");
        owner = users.saveAndFlush(owner);

        Subscription sub = new Subscription();
        sub.setUserId(owner.getId());
        sub.setTier("pro");
        sub.setStripeStatus("active");
        sub.setCreditsRemaining(10);
        sub.setCreditsTotal(500);
        subscriptions.saveAndFlush(sub);

        Project project = new Project();
        project.setUserId(owner.getId());
        project.setName("Credit Project");
        project.setOriginalIdea("Idea");
        project.setTargetCustomer("Buyers");
        project = projects.saveAndFlush(project);

        Campaign emptyCampaign = new Campaign();
        emptyCampaign.setProjectId(project.getId());
        emptyCampaign.setName("Empty Campaign");
        emptyCampaign.setStatus("draft");
        emptyCampaign = campaigns.saveAndFlush(emptyCampaign);

        String bearer = "Bearer " + jwt.generateToken(owner.getId(), owner.getEmail());

        mvc.perform(post("/api/projects/" + project.getId() + "/campaigns/" + emptyCampaign.getId() + "/approve")
                        .header("Authorization", bearer))
                .andExpect(status().isBadRequest());

        Subscription after = subscriptions.findByUserId(owner.getId()).orElseThrow();
        assertThat(after.getCreditsRemaining()).isEqualTo(10);
    }

    private Fixture createFixture(String recipientEmail, String prospectState) {
        User owner = new User();
        owner.setName("Owner");
        owner.setEmail(UUID.randomUUID() + "@example.test");
        owner.setPassword("unused");
        owner.setRole("founder");
        owner = users.saveAndFlush(owner);

        Subscription sub = new Subscription();
        sub.setUserId(owner.getId());
        sub.setTier("pro");
        sub.setStripeStatus("active");
        sub.setCreditsRemaining(100);
        sub.setCreditsTotal(500);
        subscriptions.saveAndFlush(sub);

        Project project = new Project();
        project.setUserId(owner.getId());
        project.setName("Suppression Test Project");
        project.setOriginalIdea("Validation workflow");
        project.setTargetCustomer("Engineering Leaders");
        project = projects.saveAndFlush(project);

        Prospect prospect = new Prospect();
        prospect.setProjectId(project.getId());
        prospect.setCompany("Acme Test");
        prospect.setRecipientEmail(recipientEmail);
        prospect.setVerificationState("verified");
        prospect.setState(prospectState);
        prospect = prospects.saveAndFlush(prospect);

        Campaign campaign = new Campaign();
        campaign.setProjectId(project.getId());
        campaign.setName("Initial Outreach");
        campaign.setStatus("approved");
        campaign.getReadyProspectIds().add(prospect.getId());
        campaign = campaigns.saveAndFlush(campaign);

        OutreachMessage message = new OutreachMessage();
        message.setProjectId(project.getId());
        message.setCampaignId(campaign.getId());
        message.setProspectId(prospect.getId());
        message.setSubject("Quick question");
        message.setBody("Hello there");
        message.setReviewState("approved");
        message = messages.saveAndFlush(message);

        String bearer = "Bearer " + jwt.generateToken(owner.getId(), owner.getEmail());
        return new Fixture(owner, project, prospect, campaign, message, bearer);
    }

    private record Fixture(User owner, Project project, Prospect prospect, Campaign campaign, OutreachMessage message, String bearer) {}
}

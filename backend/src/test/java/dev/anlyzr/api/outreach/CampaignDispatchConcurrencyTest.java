package dev.anlyzr.api.outreach;

import dev.anlyzr.api.auth.EmailService;
import dev.anlyzr.domain.outreach.DeliveryLog;
import dev.anlyzr.domain.outreach.DeliveryLogRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;
import dev.anlyzr.security.AuthenticatedUser;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;

import java.util.UUID;
import java.util.Optional;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("dev")
@TestPropertySource(properties = "OUTREACH_RATE_LIMIT_PER_HOUR=1")
class CampaignDispatchConcurrencyTest {

    @Autowired private CampaignDispatcherService dispatcher;
    @Autowired private DeliveryLogRepository deliveries;
    @Autowired private OutreachDeliveryAttemptService attempts;
    @Autowired private JdbcTemplate jdbc;
    @MockBean private EmailService emailService;
    @Autowired private MockMvc mvc;

    @Test
    void providerReviewIsTenantGuardedAuditedAndNeverResendsOrAcceptsStaleAcknowledgements() throws Exception {
        String owner = UUID.randomUUID().toString();
        String member = UUID.randomUUID().toString();
        String outsider = UUID.randomUUID().toString();
        String project = UUID.randomUUID().toString();
        String campaign = UUID.randomUUID().toString();
        String prospect = UUID.randomUUID().toString();
        for (String actor : new String[]{owner, member, outsider})
            jdbc.update("INSERT INTO users (id, name, email, password) VALUES (?, 'Test', ?, 'test')", actor, actor + "@example.com");
        jdbc.update("INSERT INTO subscriptions (id, user_id, tier, credits_remaining, credits_total) VALUES (?, ?, 'team', 2500, 2500)", UUID.randomUUID().toString(), owner);
        jdbc.update("INSERT INTO team_memberships (id, owner_user_id, member_user_id, joined_at) VALUES (?, ?, ?, CURRENT_TIMESTAMP)", UUID.randomUUID().toString(), owner, member);
        jdbc.update("INSERT INTO projects (id, user_id, name, original_idea, target_customer) VALUES (?, ?, 'Test', 'Test', 'Test')", project, owner);
        jdbc.update("INSERT INTO prospects (id, project_id, company, recipient_email, verification_state) VALUES (?, ?, 'Test', 'buyer@example.com', 'verified')", prospect, project);
        jdbc.update("INSERT INTO campaigns (id, project_id, name, status) VALUES (?, ?, 'Test', 'needs_review')", campaign, project);
        for (boolean sent : new boolean[]{true, false}) {
            String message = UUID.randomUUID().toString();
            String delivery = UUID.randomUUID().toString();
            jdbc.update("INSERT INTO outreach_messages (id, project_id, prospect_id, campaign_id, subject, body, review_state) VALUES (?, ?, ?, ?, 'Question', 'Hello', 'approved')", message, project, prospect, campaign);
            jdbc.update("INSERT INTO outreach_delivery_log (id, outreach_message_id, campaign_id, project_id, to_email, status, attempt_count, idempotency_key, last_attempted_at) VALUES (?, ?, ?, ?, 'buyer@example.com', 'uncertain', 2, ?, CURRENT_TIMESTAMP)", delivery, message, campaign, project, delivery);
            String url = "/api/projects/" + project + "/campaigns/" + campaign + "/deliveries/" + delivery + "/reconcile";
            String body = "{\"outcome\":\"provider_confirmed_" + (sent ? "sent" : "not_sent") + "\",\"attemptCount\":2,\"finalProviderReview\":true}";
            var attacker = authentication(new UsernamePasswordAuthenticationToken(new AuthenticatedUser(outsider, outsider + "@example.com", "USER"), null, java.util.List.of()));
            var actor = authentication(new UsernamePasswordAuthenticationToken(new AuthenticatedUser(sent ? owner : member, "test@example.com", "USER"), null, java.util.List.of()));
            mvc.perform(post(url).with(attacker).contentType("application/json").content(body)).andExpect(status().isNotFound());
            mvc.perform(post(url).with(actor).contentType("application/json").content(body.replace(":true", ":false"))).andExpect(status().isBadRequest());
            mvc.perform(post(url).with(actor).contentType("application/json").content(body.replace("\"attemptCount\":2", "\"attemptCount\":1"))).andExpect(status().isConflict());
            ExecutorService reviewers = Executors.newFixedThreadPool(2);
            try {
                var first = reviewers.submit(() -> mvc.perform(post(url).with(actor).contentType("application/json").content(body)).andReturn().getResponse().getStatus());
                var second = reviewers.submit(() -> mvc.perform(post(url).with(actor).contentType("application/json").content(body)).andReturn().getResponse().getStatus());
                assertThat(java.util.List.of(first.get(10, TimeUnit.SECONDS), second.get(10, TimeUnit.SECONDS)))
                        .containsExactlyInAnyOrder(204, 409);
            } finally {
                reviewers.shutdownNow();
            }
            mvc.perform(post(url).with(actor).contentType("application/json").content(body)).andExpect(status().isConflict());
            attempts.sent(delivery, 2);
            attempts.uncertain(delivery, 2, "late provider acknowledgement");
            dispatcher.sendBatch(project, campaign);
            assertThat(deliveries.findById(delivery).orElseThrow().getStatus()).isEqualTo(sent ? DeliveryLog.Status.sent : DeliveryLog.Status.failed);
            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM audit_events WHERE resource_id = ? AND action = ?", Long.class, delivery,
                    sent ? "OUTREACH_DELIVERY_CONFIRMED_SENT" : "OUTREACH_DELIVERY_CONFIRMED_NOT_SENT")).isEqualTo(1);
        }
        org.mockito.Mockito.verifyNoInteractions(emailService);
        assertThat(jdbc.queryForObject("SELECT status FROM campaigns WHERE id = ?", String.class, campaign)).isEqualTo("failed");
        String fenced = UUID.randomUUID().toString();
        String message = UUID.randomUUID().toString();
        jdbc.update("INSERT INTO outreach_messages (id, project_id, prospect_id, campaign_id, subject, body, review_state) VALUES (?, ?, ?, ?, 'Question', 'Hello', 'approved')", message, project, prospect, campaign);
        jdbc.update("INSERT INTO outreach_delivery_log (id, outreach_message_id, campaign_id, project_id, to_email, status, attempt_count, idempotency_key) VALUES (?, ?, ?, ?, 'buyer@example.com', 'sending', 3, ?)", fenced, message, campaign, project, fenced);
        attempts.sent(fenced, 2);
        attempts.uncertain(fenced, 2, "obsolete attempt");
        assertThat(deliveries.findById(fenced).orElseThrow().getStatus()).isEqualTo(DeliveryLog.Status.sending);
    }

    @Test
    void concurrentBatchesSendEachQueuedDeliveryOnce() throws Exception {
        String suffix = UUID.randomUUID().toString();
        String userId = UUID.randomUUID().toString();
        String projectId = UUID.randomUUID().toString();
        String prospectId = UUID.randomUUID().toString();
        String campaignId = UUID.randomUUID().toString();
        String messageId = UUID.randomUUID().toString();
        String deliveryId = UUID.randomUUID().toString();

        jdbc.update("INSERT INTO users (id, name, email, password) VALUES (?, 'Test', ?, 'test')", userId, suffix + "@example.com");
        jdbc.update("INSERT INTO projects (id, user_id, name, original_idea, target_customer) VALUES (?, ?, 'Test', 'Test', 'Test')", projectId, userId);
        jdbc.update("INSERT INTO prospects (id, project_id, company, recipient_email, verification_state) VALUES (?, ?, 'Test', 'buyer@example.com', 'verified')", prospectId, projectId);
        jdbc.update("INSERT INTO campaigns (id, project_id, name, status) VALUES (?, ?, 'Test', 'dispatching')", campaignId, projectId);
        jdbc.update("INSERT INTO outreach_messages (id, project_id, prospect_id, campaign_id, subject, body, review_state) VALUES (?, ?, ?, ?, 'Question', 'Hello', 'approved')", messageId, projectId, prospectId, campaignId);
        jdbc.update("INSERT INTO outreach_delivery_log (id, outreach_message_id, campaign_id, project_id, to_email, status, idempotency_key, approved_subject, approved_body) VALUES (?, ?, ?, ?, 'buyer@example.com', 'queued', ?, 'Question', 'Hello')", deliveryId, messageId, campaignId, projectId, suffix);

        CountDownLatch sending = new CountDownLatch(1);
        CountDownLatch allowCompletion = new CountDownLatch(1);
        CountDownLatch secondStarted = new CountDownLatch(1);
        doAnswer(invocation -> {
            sending.countDown();
            if (!allowCompletion.await(10, TimeUnit.SECONDS)) throw new AssertionError("Timed out waiting to release provider call");
            return null;
        }).when(emailService).sendOutreachEmail(anyString(), anyString(), anyString(), anyString(), anyString(), any());

        ExecutorService workers = Executors.newFixedThreadPool(2);
        try {
            Future<?> first = workers.submit(() -> dispatcher.sendBatch(projectId, campaignId));
            assertThat(sending.await(10, TimeUnit.SECONDS)).isTrue();
            Future<?> second = workers.submit(() -> {
                secondStarted.countDown();
                dispatcher.sendBatch(projectId, campaignId);
            });
            assertThat(secondStarted.await(10, TimeUnit.SECONDS)).isTrue();
            second.get(10, TimeUnit.SECONDS);
            allowCompletion.countDown();
            first.get(10, TimeUnit.SECONDS);
        } finally {
            allowCompletion.countDown();
            workers.shutdownNow();
        }

        verify(emailService, times(1)).sendOutreachEmail(anyString(), anyString(), anyString(), anyString(), anyString(), any());
        assertThat(deliveries.findById(deliveryId).orElseThrow().getStatus()).isEqualTo(DeliveryLog.Status.sent);
    }

    @Test
    void separateCampaignsShareTheProjectHourlyCap() throws Exception {
        String suffix = UUID.randomUUID().toString();
        String userId = UUID.randomUUID().toString();
        String projectId = UUID.randomUUID().toString();
        String prospectId = UUID.randomUUID().toString();
        jdbc.update("INSERT INTO users (id, name, email, password) VALUES (?, 'Test', ?, 'test')", userId, suffix + "@example.com");
        jdbc.update("INSERT INTO projects (id, user_id, name, original_idea, target_customer) VALUES (?, ?, 'Test', 'Test', 'Test')", projectId, userId);
        jdbc.update("INSERT INTO prospects (id, project_id, company, recipient_email, verification_state) VALUES (?, ?, 'Test', 'buyer@example.com', 'verified')", prospectId, projectId);
        String[] campaigns = {UUID.randomUUID().toString(), UUID.randomUUID().toString()};
        String[] deliveriesByCampaign = {UUID.randomUUID().toString(), UUID.randomUUID().toString()};
        for (int i = 0; i < 2; i++) {
            String messageId = UUID.randomUUID().toString();
            jdbc.update("INSERT INTO campaigns (id, project_id, name, status) VALUES (?, ?, 'Test', 'dispatching')", campaigns[i], projectId);
            jdbc.update("INSERT INTO outreach_messages (id, project_id, prospect_id, campaign_id, subject, body, review_state) VALUES (?, ?, ?, ?, 'Question', 'Hello', 'approved')", messageId, projectId, prospectId, campaigns[i]);
            jdbc.update("INSERT INTO outreach_delivery_log (id, outreach_message_id, campaign_id, project_id, to_email, status, idempotency_key, approved_subject, approved_body) VALUES (?, ?, ?, ?, 'buyer@example.com', 'queued', ?, 'Question', 'Hello')", deliveriesByCampaign[i], messageId, campaigns[i], projectId, suffix + i);
        }
        ExecutorService workers = Executors.newFixedThreadPool(2);
        try {
            Future<?> one = workers.submit(() -> dispatcher.sendBatch(projectId, campaigns[0]));
            Future<?> two = workers.submit(() -> dispatcher.sendBatch(projectId, campaigns[1]));
            one.get(10, TimeUnit.SECONDS);
            two.get(10, TimeUnit.SECONDS);
        } finally {
            workers.shutdownNow();
        }
        long sent = java.util.Arrays.stream(deliveriesByCampaign)
                .map(deliveries::findById).map(Optional::orElseThrow)
                .filter(d -> d.getStatus() == DeliveryLog.Status.sent).count();
        assertThat(sent).isEqualTo(1);
        verify(emailService, times(1)).sendOutreachEmail(anyString(), anyString(), anyString(), anyString(), anyString(), any());
    }

    @Test
    void uncertainProviderOutcomeIsNeverRetriedAutomatically() throws Exception {
        String suffix = UUID.randomUUID().toString();
        String userId = UUID.randomUUID().toString();
        String projectId = UUID.randomUUID().toString();
        String prospectId = UUID.randomUUID().toString();
        String campaignId = UUID.randomUUID().toString();
        String messageId = UUID.randomUUID().toString();
        String deliveryId = UUID.randomUUID().toString();
        jdbc.update("INSERT INTO users (id, name, email, password) VALUES (?, 'Test', ?, 'test')", userId, suffix + "@example.com");
        jdbc.update("INSERT INTO projects (id, user_id, name, original_idea, target_customer) VALUES (?, ?, 'Test', 'Test', 'Test')", projectId, userId);
        jdbc.update("INSERT INTO prospects (id, project_id, company, recipient_email, verification_state) VALUES (?, ?, 'Test', 'buyer@example.com', 'verified')", prospectId, projectId);
        jdbc.update("INSERT INTO campaigns (id, project_id, name, status) VALUES (?, ?, 'Test', 'dispatching')", campaignId, projectId);
        jdbc.update("INSERT INTO outreach_messages (id, project_id, prospect_id, campaign_id, subject, body, review_state) VALUES (?, ?, ?, ?, 'Question', 'Hello', 'approved')", messageId, projectId, prospectId, campaignId);
        jdbc.update("INSERT INTO outreach_delivery_log (id, outreach_message_id, campaign_id, project_id, to_email, status, idempotency_key, approved_subject, approved_body) VALUES (?, ?, ?, ?, 'buyer@example.com', 'queued', ?, 'Question', 'Hello')", deliveryId, messageId, campaignId, projectId, suffix);
        doThrow(new IllegalStateException("provider acknowledgement timed out"))
                .when(emailService).sendOutreachEmail(anyString(), anyString(), anyString(), anyString(), anyString(), any());

        dispatcher.sendBatch(projectId, campaignId);
        assertThat(deliveries.findById(deliveryId).orElseThrow().getStatus()).isEqualTo(DeliveryLog.Status.uncertain);
        dispatcher.sendBatch(projectId, campaignId);
        verify(emailService, times(1)).sendOutreachEmail(anyString(), anyString(), anyString(), anyString(), anyString(), any());
    }

    @Test
    void committedClaimSurvivesWorkerDeathWithoutResending() throws Exception {
        String suffix = UUID.randomUUID().toString();
        String userId = UUID.randomUUID().toString();
        String projectId = UUID.randomUUID().toString();
        String prospectId = UUID.randomUUID().toString();
        String campaignId = UUID.randomUUID().toString();
        String messageId = UUID.randomUUID().toString();
        String deliveryId = UUID.randomUUID().toString();
        jdbc.update("INSERT INTO users (id, name, email, password) VALUES (?, 'Test', ?, 'test')", userId, suffix + "@example.com");
        jdbc.update("INSERT INTO projects (id, user_id, name, original_idea, target_customer) VALUES (?, ?, 'Test', 'Test', 'Test')", projectId, userId);
        jdbc.update("INSERT INTO prospects (id, project_id, company, recipient_email, verification_state) VALUES (?, ?, 'Test', 'buyer@example.com', 'verified')", prospectId, projectId);
        jdbc.update("INSERT INTO campaigns (id, project_id, name, status) VALUES (?, ?, 'Test', 'dispatching')", campaignId, projectId);
        jdbc.update("INSERT INTO outreach_messages (id, project_id, prospect_id, campaign_id, subject, body, review_state) VALUES (?, ?, ?, ?, 'Question', 'Hello', 'approved')", messageId, projectId, prospectId, campaignId);
        jdbc.update("INSERT INTO outreach_delivery_log (id, outreach_message_id, campaign_id, project_id, to_email, status, idempotency_key, approved_subject, approved_body) VALUES (?, ?, ?, ?, 'buyer@example.com', 'queued', ?, 'Question', 'Hello')", deliveryId, messageId, campaignId, projectId, suffix);

        assertThat(attempts.claim(projectId, deliveryId, 1)).isEqualTo(1);
        dispatcher.sendBatch(projectId, campaignId);
        assertThat(deliveries.findById(deliveryId).orElseThrow().getStatus()).isEqualTo(DeliveryLog.Status.sending);
        DeliveryLog abandoned = deliveries.findById(deliveryId).orElseThrow();
        abandoned.setLastAttemptedAt(java.time.Instant.now().minusSeconds(600));
        deliveries.saveAndFlush(abandoned);
        dispatcher.retryFailed();
        assertThat(deliveries.findById(deliveryId).orElseThrow().getStatus()).isEqualTo(DeliveryLog.Status.uncertain);
        assertThat(jdbc.queryForObject("SELECT status FROM campaigns WHERE id = ?", String.class, campaignId))
                .isEqualTo("needs_review");
    }
}

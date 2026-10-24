package dev.anlyzr.api.outreach;

import dev.anlyzr.api.auth.EmailService;
import dev.anlyzr.domain.outreach.DeliveryLog;
import dev.anlyzr.domain.outreach.DeliveryLogRepository;
import dev.anlyzr.security.AuthenticatedUser;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;
import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:outreach-retry;DB_CLOSE_DELAY=-1;MODE=PostgreSQL",
        "OUTREACH_MAX_RETRIES=3", "OUTREACH_RATE_LIMIT_PER_HOUR=50"})
@AutoConfigureMockMvc
@ActiveProfiles("dev")
class OutreachRetryIntegrationTest {
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired OutreachDeliveryAttemptService attempts;
    @Autowired CampaignDispatcherService dispatcher;
    @Autowired DeliveryLogRepository deliveries;
    @MockBean CampaignDeliveryListener listener;
    @MockBean EmailService email;
    String owner, project, campaign, delivery, message, url;

    @BeforeEach
    void fixture() {
        owner = UUID.randomUUID().toString();
        project = UUID.randomUUID().toString();
        campaign = UUID.randomUUID().toString();
        delivery = UUID.randomUUID().toString();
        message = UUID.randomUUID().toString();
        String prospect = UUID.randomUUID().toString();
        jdbc.update("INSERT INTO users (id,name,email,password) VALUES (?, 'Test', ?, 'test')", owner, owner + "@example.com");
        jdbc.update("INSERT INTO projects (id,user_id,name,original_idea,target_customer) VALUES (?, ?, 'Test','Test','Test')", project, owner);
        jdbc.update("INSERT INTO prospects (id,project_id,company,recipient_email,verification_state) VALUES (?, ?, 'Test','buyer@example.com','verified')", prospect, project);
        jdbc.update("INSERT INTO campaigns (id,project_id,name,status) VALUES (?, ?, 'Test','needs_review')", campaign, project);
        jdbc.update("INSERT INTO outreach_messages (id,project_id,prospect_id,campaign_id,subject,body,review_state) VALUES (?, ?, ?, ?, 'Question','Hello','approved')", message, project, prospect, campaign);
        jdbc.update("INSERT INTO outreach_delivery_log (id,outreach_message_id,campaign_id,project_id,to_email,status,attempt_count,idempotency_key,approved_subject,approved_body,last_attempted_at) VALUES (?, ?, ?, ?, 'buyer@example.com','uncertain',1,?,'Question','Hello',CURRENT_TIMESTAMP)", delivery, message, campaign, project, delivery);
        url = "/api/projects/" + project + "/campaigns/" + campaign + "/deliveries/" + delivery + "/retry";
    }

    private int retry(String actor, int attempt) throws Exception {
        return mvc.perform(post(url).with(authentication(new UsernamePasswordAuthenticationToken(
                        new AuthenticatedUser(actor, "test@example.com", "USER"), null, List.of())))
                .contentType("application/json").content("{\"attemptCount\":" + attempt + "}"))
                .andReturn().getResponse().getStatus();
    }

    private void confirmUnsent() {
        dispatcher.reconcileDelivery(owner, project, campaign, delivery,
                OutreachDeliveryAttemptService.ReconciliationOutcome.provider_confirmed_not_sent, 1);
    }

    @Test
    void concurrentExplicitRetriesQueueOnceAndUseExistingSender() throws Exception {
        confirmUnsent();
        try (var workers = Executors.newFixedThreadPool(2)) {
            var first = workers.submit(() -> retry(owner, 1));
            var second = workers.submit(() -> retry(owner, 1));
            assertThat(List.of(first.get(10, TimeUnit.SECONDS), second.get(10, TimeUnit.SECONDS)))
                    .containsExactlyInAnyOrder(204, 409);
        }
        attempts.sent(delivery, 1);
        attempts.uncertain(delivery, 1, "late callback");
        dispatcher.sendBatch(project, campaign);
        var result = deliveries.findById(delivery).orElseThrow();
        assertThat(result.getStatus()).isEqualTo(DeliveryLog.Status.sent);
        assertThat(result.getAttemptCount()).isEqualTo(2);
        assertThat(result.isConfirmedNotSent()).isFalse();
        verify(email, times(1)).sendOutreachEmail(anyString(), anyString(), anyString(), anyString(), anyString(), any());
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM outreach_send_attempts WHERE delivery_id=?", Integer.class, delivery)).isEqualTo(1);
        assertThat(retry(owner, 2)).isEqualTo(409);
    }

    @Test
    void refusesUnreviewedHistoricalFailedForeignStaleAndExhaustedAttempts() throws Exception {
        assertThat(retry(owner, 1)).isEqualTo(409);
        jdbc.update("UPDATE outreach_delivery_log SET status='failed' WHERE id=?", delivery);
        assertThat(retry(owner, 1)).isEqualTo(409);
        jdbc.update("UPDATE outreach_delivery_log SET status='uncertain' WHERE id=?", delivery);
        confirmUnsent();
        assertThat(retry(UUID.randomUUID().toString(), 1)).isEqualTo(404);
        assertThat(retry(owner, 2)).isEqualTo(409);
        assertThat(retry(owner, 0)).isEqualTo(400);
        jdbc.update("UPDATE outreach_delivery_log SET attempt_count=3 WHERE id=?", delivery);
        assertThat(retry(owner, 3)).isEqualTo(409);
        verifyNoInteractions(email);
    }

    @Test
    void changedApprovedContentPreventsSendingAfterRetry() throws Exception {
        confirmUnsent();
        jdbc.update("UPDATE outreach_messages SET body='Changed' WHERE id=?", message);
        assertThat(retry(owner, 1)).isEqualTo(204);
        dispatcher.sendBatch(project, campaign);
        var result = deliveries.findById(delivery).orElseThrow();
        assertThat(result.getStatus()).isEqualTo(DeliveryLog.Status.failed);
        assertThat(result.getAttemptCount()).isEqualTo(1);
        assertThat(result.isConfirmedNotSent()).isFalse();
        verifyNoInteractions(email);
    }
}

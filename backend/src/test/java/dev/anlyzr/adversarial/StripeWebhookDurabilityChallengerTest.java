package dev.anlyzr.adversarial;

import com.fasterxml.jackson.databind.ObjectMapper;
import dev.anlyzr.api.subscription.SubscriptionService;
import dev.anlyzr.domain.subscription.StripeEventRecord;
import dev.anlyzr.domain.subscription.StripeEventRepository;
import org.junit.jupiter.api.Disabled;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(classes = dev.anlyzr.AnlyzrApplication.class, properties = {
        "anlyzr.board.rate-limit.max-starts=1000",
        "anlyzr.research.rate-limit.max-requests=1000"
})
@AutoConfigureMockMvc
@ActiveProfiles("dev")
public class StripeWebhookDurabilityChallengerTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private StripeEventRepository stripeEventRepository;
    @Autowired private SubscriptionService subscriptionService;
    @Autowired private dev.anlyzr.domain.user.UserRepository userRepository;

    @Test
    @DisplayName("CHALLENGE 3A: When webhook handler throws exception, FAILED status MUST be committed to stripe_events via REQUIRES_NEW")
    void stripeWebhookFailureMustPersistRecordWhenHandlerThrows() throws Exception {
        String failedEventId = "evt_fail_test_" + UUID.randomUUID().toString().replace("-", "");
        String failedEventType = "checkout.session.completed";

        String payload = objectMapper.writeValueAsString(Map.of(
                "id", failedEventId,
                "type", failedEventType,
                "data", Map.of(
                        "object", Map.of(
                                "id", "cs_mock_session_123",
                                "client_reference_id", "non_existent_user_999",
                                "customer", "cus_mock_cust_123",
                                "subscription", "sub_mock_sub_123"
                        )
                )
        ));

        mockMvc.perform(post("/api/subscription/webhook")
                        .contentType(MediaType.APPLICATION_JSON)
                        .header("Stripe-Signature", "mock_signature_test")
                        .content(payload))
                .andExpect(status().isInternalServerError());

        // Under Worker 1's implementation, this assertion FAILS because the outer transaction
        // held an uncommitted row lock on stripe_events, causing the inner REQUIRES_NEW transaction
        // to deadlock and time out. As a result, findById returns empty!
        Optional<StripeEventRecord> recordedOpt = stripeEventRepository.findById(failedEventId);
        assertThat(recordedOpt)
                .as("Stripe event row must be persisted with FAILED status even when handler throws")
                .isPresent();
        assertThat(recordedOpt.get().getStatus()).isEqualTo("FAILED");
        assertThat(recordedOpt.get().getErrorMessage())
                .as("Error message must not be null or blank")
                .isNotNull()
                .isNotBlank();
    }

    @Test
    @DisplayName("CHALLENGE 3B: Direct service call failure must persist FAILED row to stripe_events and rethrow")
    void stripeWebhookFailureMustPersistRecordOnDirectCall() {
        String failedEventId = "evt_unhandled_" + UUID.randomUUID().toString().replace("-", "");
        String failedEventType = "checkout.session.completed";

        String payload = "{\"id\":\"" + failedEventId + "\",\"type\":\"" + failedEventType + "\",\"data\":{\"object\":{\"id\":\"cs_123\",\"client_reference_id\":\"non_existent_user_id_456\"}}}";

        assertThatThrownBy(() -> subscriptionService.processWebhook(payload, "mock_signature"))
                .isInstanceOf(RuntimeException.class);

        // Under Worker 1's implementation, this assertion FAILS due to lock timeout / concurrent update exception
        Optional<StripeEventRecord> recordedOpt = stripeEventRepository.findById(failedEventId);
        assertThat(recordedOpt)
                .as("Stripe event row must be persisted with FAILED status even on unhandled exception")
                .isPresent();
        assertThat(recordedOpt.get().getStatus()).isEqualTo("FAILED");
        assertThat(recordedOpt.get().getErrorMessage())
                .as("Error message must not be null or blank")
                .isNotNull()
                .isNotBlank();
    }

    @Test
    @DisplayName("CHALLENGE 3C: customer.subscription.updated failure persists FAILED status and non-null errorMessage")
    void stripeWebhook_subscriptionUpdated_persistsFailedRecordOnException() throws Exception {
        String eventId = "evt_sub_upd_" + UUID.randomUUID().toString().replace("-", "");
        String payload = objectMapper.writeValueAsString(Map.of(
                "id", eventId,
                "type", "customer.subscription.updated",
                "data", Map.of(
                        "object", Map.of(
                                "id", "sub_upd_123",
                                "customer", "cus_upd_123",
                                "status", "active",
                                "metadata", Map.of(
                                        "userId", "non_existent_user_for_sub_upd",
                                        "tier", "pro",
                                        "interval", "monthly"
                                )
                        )
                )
        ));

        mockMvc.perform(post("/api/subscription/webhook")
                        .contentType(MediaType.APPLICATION_JSON)
                        .header("Stripe-Signature", "mock_signature")
                        .content(payload))
                .andExpect(status().isInternalServerError());

        Optional<StripeEventRecord> record = stripeEventRepository.findById(eventId);
        assertThat(record).isPresent();
        assertThat(record.get().getStatus()).isEqualTo("FAILED");
        assertThat(record.get().getErrorMessage()).isNotNull().isNotBlank();
        assertThat(record.get().getProcessedAt()).isNotNull();
    }

    @Test
    @DisplayName("CHALLENGE 3D: customer.subscription.deleted failure persists FAILED status and non-null errorMessage")
    void stripeWebhook_subscriptionDeleted_persistsFailedRecordOnException() throws Exception {
        String eventId = "evt_sub_del_" + UUID.randomUUID().toString().replace("-", "");
        String payload = objectMapper.writeValueAsString(Map.of(
                "id", eventId,
                "type", "customer.subscription.deleted",
                "data", Map.of(
                        "object", Map.of(
                                "id", "sub_del_123",
                                "customer", "cus_del_123",
                                "metadata", Map.of(
                                        "userId", "non_existent_user_for_sub_del"
                                )
                        )
                )
        ));

        mockMvc.perform(post("/api/subscription/webhook")
                        .contentType(MediaType.APPLICATION_JSON)
                        .header("Stripe-Signature", "mock_signature")
                        .content(payload))
                .andExpect(status().isInternalServerError());

        Optional<StripeEventRecord> record = stripeEventRepository.findById(eventId);
        assertThat(record).isPresent();
        assertThat(record.get().getStatus()).isEqualTo("FAILED");
        assertThat(record.get().getErrorMessage()).isNotNull().isNotBlank();
        assertThat(record.get().getProcessedAt()).isNotNull();
    }

    @Test
    @DisplayName("CHALLENGE 3E: Redelivery of previously FAILED event succeeds and transitions to COMPLETED when error condition resolved")
    void stripeWebhook_failedEventTransitionsToCompletedUponSuccessfulRedelivery() throws Exception {
        String eventId = "evt_retry_" + UUID.randomUUID().toString().replace("-", "");
        String retryUserId = UUID.randomUUID().toString();

        String payload = objectMapper.writeValueAsString(Map.of(
                "id", eventId,
                "type", "checkout.session.completed",
                "data", Map.of(
                        "object", Map.of(
                                "id", "cs_retry_123",
                                "client_reference_id", retryUserId,
                                "customer", "cus_retry_123",
                                "subscription", "sub_retry_123"
                        )
                )
        ));

        // 1st delivery attempt: fails because user does not exist
        mockMvc.perform(post("/api/subscription/webhook")
                        .contentType(MediaType.APPLICATION_JSON)
                        .header("Stripe-Signature", "mock_signature")
                        .content(payload))
                .andExpect(status().isInternalServerError());

        Optional<StripeEventRecord> failedRecord = stripeEventRepository.findById(eventId);
        assertThat(failedRecord).isPresent();
        assertThat(failedRecord.get().getStatus()).isEqualTo("FAILED");
        assertThat(failedRecord.get().getErrorMessage()).isNotNull().isNotBlank();

        // Resolve condition: create user in DB
        dev.anlyzr.domain.user.User u = new dev.anlyzr.domain.user.User();
        u.setId(retryUserId);
        u.setName("Retry User");
        u.setEmail("retry_" + UUID.randomUUID() + "@test.local");
        u.setPassword("hashedpass");
        u.setRole("founder");
        userRepository.save(u);

        // 2nd delivery attempt (Stripe webhook retry): should succeed and transition from FAILED to COMPLETED
        mockMvc.perform(post("/api/subscription/webhook")
                        .contentType(MediaType.APPLICATION_JSON)
                        .header("Stripe-Signature", "mock_signature")
                        .content(payload))
                .andExpect(status().isOk());

        Optional<StripeEventRecord> completedRecord = stripeEventRepository.findById(eventId);
        assertThat(completedRecord).isPresent();
        assertThat(completedRecord.get().getStatus()).isEqualTo("COMPLETED");
        assertThat(completedRecord.get().getErrorMessage()).isNull();
        assertThat(completedRecord.get().getProcessedAt()).isNotNull();
    }
}

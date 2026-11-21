package dev.anlyzr.api.subscription;

import dev.anlyzr.api.auth.AuthController.AuthResponse;
import dev.anlyzr.api.auth.AuthController.RegisterRequest;
import dev.anlyzr.domain.subscription.StripeEventRecord;
import dev.anlyzr.domain.subscription.StripeEventRepository;
import dev.anlyzr.domain.subscription.Subscription;
import dev.anlyzr.domain.subscription.SubscriptionRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.*;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.HexFormat;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {
                "anlyzr.board.worker.enabled=false",
                "STRIPE_API_KEY=sk_test_production_client_integration_key",
                "STRIPE_WEBHOOK_SECRET=whsec_production_client_integration_secret",
                "STRIPE_PRICE_BUILDER_MONTHLY=price_builder_monthly",
                "STRIPE_PRICE_BUILDER_YEARLY=price_builder_yearly",
                "STRIPE_PRICE_PRO_MONTHLY=price_pro_monthly",
                "STRIPE_PRICE_PRO_YEARLY=price_pro_yearly",
                "STRIPE_PRICE_TEAM_MONTHLY=price_team_monthly",
                "STRIPE_PRICE_TEAM_YEARLY=price_team_yearly"
        }
)
@ActiveProfiles("dev")
class ProductionStripeWebhookIntegrationTest {

    private static final String WEBHOOK_SECRET = "whsec_production_client_integration_secret";

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private SubscriptionRepository subscriptionRepository;

    @Autowired
    private StripeEventRepository stripeEventRepository;

    @Autowired
    private JdbcTemplate jdbc;

    @BeforeEach
    void setupClient() {
        restTemplate.getRestTemplate().setRequestFactory(new JdkClientHttpRequestFactory());
    }

    private record UserSession(String userId, String email, String token) {}

    private UserSession createTestUser() {
        String email = "prod.stripe." + System.nanoTime() + "@anlyzr.dev";
        ResponseEntity<AuthResponse> response = restTemplate.postForEntity(
                "/api/auth/register",
                new RegisterRequest("Stripe HMAC User", email, "password123"),
                AuthResponse.class
        );
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(response.getBody()).isNotNull();
        return new UserSession(
                response.getBody().user().id(),
                email,
                response.getBody().token()
        );
    }

    private String signHeader(String payload) throws Exception {
        long timestamp = Instant.now().getEpochSecond();
        String signedPayload = timestamp + "." + payload;
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(WEBHOOK_SECRET.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        String sig = HexFormat.of().formatHex(mac.doFinal(signedPayload.getBytes(StandardCharsets.UTF_8)));
        return "t=" + timestamp + ",v1=" + sig;
    }

    private ResponseEntity<String> postSignedWebhook(String payload) throws Exception {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.set("Stripe-Signature", signHeader(payload));
        return restTemplate.postForEntity("/api/subscription/webhook", new HttpEntity<>(payload, headers), String.class);
    }

    @Test
    void rejectsMockOrInvalidSignatureWhenProductionStripeClientIsActive() {
        UserSession user = createTestUser();
        String payload = String.format("""
            {
              "id": "evt_bad_sig_%d",
              "type": "checkout.session.completed",
              "data": {
                "object": {
                  "client_reference_id": "%s",
                  "payment_status": "paid",
                  "metadata": { "tier": "pro", "interval": "monthly" }
                }
              }
            }
            """, System.nanoTime(), user.userId());

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.set("Stripe-Signature", "mock_signature_test");

        ResponseEntity<String> response = restTemplate.postForEntity(
                "/api/subscription/webhook",
                new HttpEntity<>(payload, headers),
                String.class
        );
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void checkoutSessionCompleted_verifiesPaymentStatusBeforeActivatingEntitlements() throws Exception {
        UserSession user = createTestUser();
        String unpaidEventId = "evt_checkout_unpaid_" + System.nanoTime();
        String unpaidPayload = String.format("""
            {
              "id": "%s",
              "type": "checkout.session.completed",
              "data": {
                "object": {
                  "client_reference_id": "%s",
                  "customer": "cus_unpaid_%d",
                  "subscription": "sub_unpaid_%d",
                  "payment_status": "unpaid",
                  "metadata": {
                    "userId": "%s",
                    "tier": "pro",
                    "interval": "monthly"
                  }
                }
              }
            }
            """, unpaidEventId, user.userId(), System.nanoTime(), System.nanoTime(), user.userId());

        ResponseEntity<String> unpaidRes = postSignedWebhook(unpaidPayload);
        assertThat(unpaidRes.getStatusCode()).isEqualTo(HttpStatus.OK);

        Subscription subAfterUnpaid = subscriptionRepository.findByUserId(user.userId()).orElseThrow();
        assertThat(subAfterUnpaid.getTier()).isEqualTo("free");
        assertThat(subAfterUnpaid.getCreditsTotal()).isEqualTo(25);

        String paidEventId = "evt_checkout_paid_" + System.nanoTime();
        String customerId = "cus_paid_" + System.nanoTime();
        String subId = "sub_paid_" + System.nanoTime();
        String paidPayload = String.format("""
            {
              "id": "%s",
              "type": "checkout.session.completed",
              "data": {
                "object": {
                  "client_reference_id": "%s",
                  "customer": "%s",
                  "subscription": "%s",
                  "payment_status": "paid",
                  "metadata": {
                    "userId": "%s",
                    "tier": "pro",
                    "interval": "monthly"
                  }
                }
              }
            }
            """, paidEventId, user.userId(), customerId, subId, user.userId());

        ResponseEntity<String> paidRes = postSignedWebhook(paidPayload);
        assertThat(paidRes.getStatusCode()).isEqualTo(HttpStatus.OK);

        Subscription subAfterPaid = subscriptionRepository.findByUserId(user.userId()).orElseThrow();
        assertThat(subAfterPaid.getTier()).isEqualTo("pro");
        assertThat(subAfterPaid.getCreditsTotal()).isEqualTo(500);
        assertThat(subAfterPaid.getCreditsRemaining()).isEqualTo(500);
        assertThat(subAfterPaid.getStripeCustomerId()).isEqualTo(customerId);
        assertThat(subAfterPaid.getStripeSubscriptionId()).isEqualTo(subId);
        assertThat(subAfterPaid.getStripeStatus()).isEqualTo("active");
    }

    @Test
    void customerSubscriptionUpdated_resolvesTierAndIntervalFromPriceIdEvenWhenMetadataIsStaleOrMissing() throws Exception {
        UserSession user = createTestUser();
        String customerId = "cus_portal_" + System.nanoTime();
        String subId = "sub_portal_" + System.nanoTime();

        Subscription sub = subscriptionRepository.findByUserId(user.userId()).orElseThrow();
        sub.setTier("builder");
        sub.setBillingInterval("monthly");
        sub.setCreditsTotal(100);
        sub.setCreditsRemaining(40);
        sub.setStripeCustomerId(customerId);
        sub.setStripeSubscriptionId(subId);
        sub.setStripeStatus("active");
        subscriptionRepository.saveAndFlush(sub);

        // 1. Customer Portal upgrade to Pro Yearly while metadata.tier is still stale ("builder")
        String upgradeEventId = "evt_portal_upgrade_" + System.nanoTime();
        String upgradePayload = String.format("""
            {
              "id": "%s",
              "type": "customer.subscription.updated",
              "data": {
                "object": {
                  "id": "%s",
                  "customer": "%s",
                  "status": "active",
                  "items": {
                    "data": [
                      {
                        "price": {
                          "id": "price_pro_yearly",
                          "recurring": { "interval": "year" }
                        }
                      }
                    ]
                  },
                  "metadata": {
                    "tier": "builder",
                    "interval": "monthly"
                  }
                }
              }
            }
            """, upgradeEventId, subId, customerId);

        ResponseEntity<String> upgradeRes = postSignedWebhook(upgradePayload);
        assertThat(upgradeRes.getStatusCode()).isEqualTo(HttpStatus.OK);

        Subscription afterUpgrade = subscriptionRepository.findByUserId(user.userId()).orElseThrow();
        assertThat(afterUpgrade.getTier()).isEqualTo("pro");
        assertThat(afterUpgrade.getBillingInterval()).isEqualTo("yearly");
        assertThat(afterUpgrade.getCreditsTotal()).isEqualTo(500);
        assertThat(afterUpgrade.getCreditsRemaining()).isEqualTo(500);

        // User spends 200 credits today -> 300 remaining
        afterUpgrade.setCreditsRemaining(300);
        afterUpgrade.setLastCreditReset(LocalDate.now(ZoneOffset.UTC));
        subscriptionRepository.saveAndFlush(afterUpgrade);

        // 2. Subsequent subscription.updated on same tier with missing metadata does NOT downgrade to builder and does NOT reset spent credits
        String sameTierEventId = "evt_portal_same_" + System.nanoTime();
        String sameTierPayload = String.format("""
            {
              "id": "%s",
              "type": "customer.subscription.updated",
              "data": {
                "object": {
                  "id": "%s",
                  "customer": "%s",
                  "status": "active",
                  "items": {
                    "data": [
                      {
                        "price": {
                          "id": "price_pro_yearly"
                        }
                      }
                    ]
                  },
                  "metadata": {}
                }
              }
            }
            """, sameTierEventId, subId, customerId);

        ResponseEntity<String> sameTierRes = postSignedWebhook(sameTierPayload);
        assertThat(sameTierRes.getStatusCode()).isEqualTo(HttpStatus.OK);

        Subscription afterSameTier = subscriptionRepository.findByUserId(user.userId()).orElseThrow();
        assertThat(afterSameTier.getTier()).isEqualTo("pro");
        assertThat(afterSameTier.getBillingInterval()).isEqualTo("yearly");
        assertThat(afterSameTier.getCreditsRemaining()).isEqualTo(300);
    }

    @Test
    void invoicePaymentFailed_marksPastDue_andInvoicePaid_restoresActiveStatus() throws Exception {
        UserSession user = createTestUser();
        String customerId = "cus_inv_" + System.nanoTime();
        String subId = "sub_inv_" + System.nanoTime();

        Subscription sub = subscriptionRepository.findByUserId(user.userId()).orElseThrow();
        sub.setTier("pro");
        sub.setBillingInterval("monthly");
        sub.setCreditsTotal(500);
        sub.setCreditsRemaining(180);
        sub.setLastCreditReset(LocalDate.now(ZoneOffset.UTC));
        sub.setStripeCustomerId(customerId);
        sub.setStripeSubscriptionId(subId);
        sub.setStripeStatus("active");
        subscriptionRepository.saveAndFlush(sub);

        // 1. invoice.payment_failed -> marks stripeStatus = "past_due", preserves spent credits (180)
        String failedEvtId = "evt_inv_failed_" + System.nanoTime();
        String failedPayload = String.format("""
            {
              "id": "%s",
              "type": "invoice.payment_failed",
              "data": {
                "object": {
                  "id": "in_failed_1",
                  "customer": "%s",
                  "subscription": "%s"
                }
              }
            }
            """, failedEvtId, customerId, subId);

        ResponseEntity<String> failedRes = postSignedWebhook(failedPayload);
        assertThat(failedRes.getStatusCode()).isEqualTo(HttpStatus.OK);

        Subscription afterFail = subscriptionRepository.findByUserId(user.userId()).orElseThrow();
        assertThat(afterFail.getStripeStatus()).isEqualTo("past_due");
        assertThat(afterFail.getTier()).isEqualTo("pro");
        assertThat(afterFail.getCreditsRemaining()).isEqualTo(180);

        // 2. invoice.paid -> marks stripeStatus = "active", transitions from non-active to active
        String paidEvtId = "evt_inv_paid_" + System.nanoTime();
        String paidPayload = String.format("""
            {
              "id": "%s",
              "type": "invoice.paid",
              "data": {
                "object": {
                  "id": "in_paid_1",
                  "customer": "%s",
                  "subscription": "%s",
                  "lines": {
                    "data": [
                      {
                        "price": { "id": "price_pro_monthly" }
                      }
                    ]
                  }
                }
              }
            }
            """, paidEvtId, customerId, subId);

        ResponseEntity<String> paidRes = postSignedWebhook(paidPayload);
        assertThat(paidRes.getStatusCode()).isEqualTo(HttpStatus.OK);

        Subscription afterPaid = subscriptionRepository.findByUserId(user.userId()).orElseThrow();
        assertThat(afterPaid.getStripeStatus()).isEqualTo("active");
        assertThat(afterPaid.getTier()).isEqualTo("pro");
        assertThat(afterPaid.getCreditsRemaining()).isEqualTo(500);
    }

    @Test
    void concurrentAndProcessingDuplicateWebhookDeliveries_executeHandlerOnlyOnce() throws Exception {
        UserSession user = createTestUser();
        String eventId = "evt_concurrent_race_" + System.nanoTime();
        String payload = String.format("""
            {
              "id": "%s",
              "type": "checkout.session.completed",
              "data": {
                "object": {
                  "client_reference_id": "%s",
                  "customer": "cus_race_%d",
                  "subscription": "sub_race_%d",
                  "payment_status": "paid",
                  "metadata": {
                    "userId": "%s",
                    "tier": "team",
                    "interval": "monthly"
                  }
                }
              }
            }
            """, eventId, user.userId(), System.nanoTime(), System.nanoTime(), user.userId());

        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        try (var pool = Executors.newFixedThreadPool(2)) {
            var c1 = pool.submit(() -> {
                ready.countDown();
                start.await();
                return postSignedWebhook(payload).getStatusCode();
            });
            var c2 = pool.submit(() -> {
                ready.countDown();
                start.await();
                return postSignedWebhook(payload).getStatusCode();
            });
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            start.countDown();

            List<HttpStatusCode> statuses = List.of(c1.get(15, TimeUnit.SECONDS), c2.get(15, TimeUnit.SECONDS));
            assertThat(statuses).containsOnly(HttpStatus.OK);
        }

        // Verify tier update audit event was recorded strictly ONCE across concurrent duplicate deliveries
        Integer auditCount = jdbc.queryForObject(
                "SELECT COUNT(*) FROM audit_events WHERE user_id = ? AND action = ? AND resource_id = ?",
                Integer.class, user.userId(), "BILLING_WEBHOOK_TIER_UPDATED", user.userId()
        );
        assertThat(auditCount).isEqualTo(1);

        // Also verify an event already in PROCESSING state is skipped by duplicate deliveries
        String inFlightEventId = "evt_in_flight_" + System.nanoTime();
        StripeEventRecord inFlight = new StripeEventRecord();
        inFlight.setId(inFlightEventId);
        inFlight.setEventType("checkout.session.completed");
        inFlight.setStatus("PROCESSING");
        stripeEventRepository.saveAndFlush(inFlight);

        String inFlightPayload = String.format("""
            {
              "id": "%s",
              "type": "checkout.session.completed",
              "data": {
                "object": {
                  "client_reference_id": "%s",
                  "payment_status": "paid",
                  "metadata": {
                    "userId": "%s",
                    "tier": "builder",
                    "interval": "monthly"
                  }
                }
              }
            }
            """, inFlightEventId, user.userId(), user.userId());

        ResponseEntity<String> duplicateInFlightRes = postSignedWebhook(inFlightPayload);
        assertThat(duplicateInFlightRes.getStatusCode()).isEqualTo(HttpStatus.OK);

        // Subscription must remain on "team" (not overwritten by the duplicate delivery while PROCESSING)
        Subscription sub = subscriptionRepository.findByUserId(user.userId()).orElseThrow();
        assertThat(sub.getTier()).isEqualTo("team");
    }
}

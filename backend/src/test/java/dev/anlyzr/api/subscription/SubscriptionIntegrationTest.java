package dev.anlyzr.api.subscription;

import dev.anlyzr.api.auth.AuthController.AuthResponse;
import dev.anlyzr.api.auth.AuthController.RegisterRequest;
import dev.anlyzr.api.subscription.SubscriptionController.CheckoutReq;
import dev.anlyzr.api.subscription.SubscriptionController.CheckoutRes;
import dev.anlyzr.api.subscription.SubscriptionController.SubscriptionDto;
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

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("dev")
class SubscriptionIntegrationTest {

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private SubscriptionRepository subscriptionRepository;

    @Autowired
    private dev.anlyzr.domain.subscription.StripeEventRepository stripeEventRepository;

    @Autowired
    private SubscriptionService subscriptionService;

    @Autowired
    private JdbcTemplate jdbc;

    @BeforeEach
    void setupClient() {
        restTemplate.getRestTemplate().setRequestFactory(new JdkClientHttpRequestFactory());
    }

    @Test
    void teamTierIncludesImplementedCollaborationAndKeepsCredits() {
        Subscription team = new Subscription();
        team.setTier("team");
        team.setCreditsRemaining(120);
        team.setCreditsTotal(200);

        SubscriptionDto dto = subscriptionService.toDto(team);

        assertThat(dto.tier()).isEqualTo("team");
        assertThat(dto.creditsRemaining()).isEqualTo(120);
        assertThat(dto.creditsTotal()).isEqualTo(200);
        assertThat(dto.limits()).filteredOn(limit -> "team_collaboration".equals(limit.key()))
                .singleElement().satisfies(limit -> {
                    assertThat(limit.included()).isTrue();
                    assertThat(limit.note()).isNull();
                });

        team.setStripeStatus("past_due");
        assertThat(subscriptionService.toDto(team).limits())
                .filteredOn(limit -> "team_collaboration".equals(limit.key()))
                .singleElement().satisfies(limit -> assertThat(limit.included()).isFalse());
    }

    private record UserSession(String userId, String email, String token) {}

    private UserSession createTestUser() {
        String email = "sub.user." + System.nanoTime() + "@anlyzr.dev";
        ResponseEntity<AuthResponse> response = restTemplate.postForEntity(
                "/api/auth/register",
                new RegisterRequest("Subscription User", email, "password123"),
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

    private HttpHeaders authHeaders(String token) {
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(token);
        headers.setContentType(MediaType.APPLICATION_JSON);
        return headers;
    }

    @Test
    void getSubscription_authenticatedUser_returnsFreeTierByDefault() {
        UserSession user = createTestUser();

        HttpEntity<Void> entity = new HttpEntity<>(authHeaders(user.token()));
        ResponseEntity<SubscriptionDto> response = restTemplate.exchange(
                "/api/subscription",
                HttpMethod.GET,
                entity,
                SubscriptionDto.class
        );

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().tier()).isEqualTo("free");
        assertThat(response.getBody().creditsRemaining()).isEqualTo(25);
        assertThat(response.getBody().creditsTotal()).isEqualTo(25);
        assertThat(response.getBody().limits()).isNotEmpty();
    }

    @Test
    void getSubscription_unauthenticated_returnsUnauthorized() {
        ResponseEntity<String> response = restTemplate.getForEntity("/api/subscription", String.class);
        assertThat(response.getStatusCode()).isIn(HttpStatus.UNAUTHORIZED, HttpStatus.FORBIDDEN);
    }

    @Test
    void beginCheckout_authenticatedUser_returnsCheckoutSession() {
        UserSession user = createTestUser();

        HttpEntity<CheckoutReq> entity = new HttpEntity<>(
                new CheckoutReq("pro", "monthly"),
                authHeaders(user.token())
        );

        ResponseEntity<CheckoutRes> response = restTemplate.postForEntity(
                "/api/subscription/checkout",
                entity,
                CheckoutRes.class
        );

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().checkoutUrl()).isNotEmpty();
        assertThat(response.getBody().sessionId()).startsWith("cs_");
    }

    @Test
    void beginCheckout_freeTier_returnsBadRequest() {
        UserSession user = createTestUser();

        HttpEntity<CheckoutReq> entity = new HttpEntity<>(
                new CheckoutReq("free", "monthly"),
                authHeaders(user.token())
        );

        ResponseEntity<String> response = restTemplate.postForEntity(
                "/api/subscription/checkout",
                entity,
                String.class
        );

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void openBillingPortal_authenticatedUser_returnsPortalUrl() {
        UserSession user = createTestUser();

        HttpEntity<Void> entity = new HttpEntity<>(authHeaders(user.token()));
        ResponseEntity<SubscriptionController.PortalRes> response = restTemplate.postForEntity(
                "/api/subscription/portal",
                entity,
                SubscriptionController.PortalRes.class
        );

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().portalUrl()).contains("/settings");
    }

    @Test
    void openBillingPortal_unauthenticated_returnsUnauthorized() {
        ResponseEntity<String> response = restTemplate.postForEntity("/api/subscription/portal", null, String.class);
        assertThat(response.getStatusCode()).isIn(HttpStatus.UNAUTHORIZED, HttpStatus.FORBIDDEN);
    }

    @Test
    void webhook_checkoutSessionCompleted_upgradesUserSubscription() {
        UserSession user = createTestUser();
        String eventId = "evt_test_checkout_" + System.nanoTime();
        String customerId = "cus_test_" + System.nanoTime();
        String subId = "sub_test_" + System.nanoTime();

        String payload = String.format("""
            {
              "id": "%s",
              "type": "checkout.session.completed",
              "data": {
                "object": {
                  "client_reference_id": "%s",
                  "customer": "%s",
                  "subscription": "%s",
                  "metadata": {
                    "userId": "%s",
                    "tier": "pro",
                    "interval": "monthly"
                  }
                }
              }
            }
            """, eventId, user.userId(), customerId, subId, user.userId());

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.set("Stripe-Signature", "mock_signature_test");

        HttpEntity<String> entity = new HttpEntity<>(payload, headers);
        ResponseEntity<String> response = restTemplate.postForEntity(
                "/api/subscription/webhook",
                entity,
                String.class
        );

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).contains("\"received\":true");

        Subscription sub = subscriptionRepository.findByUserId(user.userId()).orElseThrow();
        assertThat(sub.getTier()).isEqualTo("pro");
        assertThat(sub.getBillingInterval()).isEqualTo("monthly");
        assertThat(sub.getCreditsTotal()).isEqualTo(500);
        assertThat(sub.getCreditsRemaining()).isEqualTo(500);
        assertThat(sub.getStripeCustomerId()).isEqualTo(customerId);
        assertThat(sub.getStripeSubscriptionId()).isEqualTo(subId);
        assertThat(sub.getStripeStatus()).isEqualTo("active");
        assertThat(jdbc.queryForObject(
                "SELECT COUNT(*) FROM audit_events WHERE user_id = ? AND action = ? AND resource_id = ?",
                Integer.class, user.userId(), "BILLING_WEBHOOK_TIER_UPDATED", user.userId())).isEqualTo(1);
    }

    @Test
    void webhook_subscriptionUpdated_resolvesByStripeCustomerIdWhenMetadataOmitted() {
        UserSession user = createTestUser();
        String customerId = "cus_resolv_" + System.nanoTime();
        String subId = "sub_resolv_" + System.nanoTime();

        Subscription sub = subscriptionRepository.findByUserId(user.userId()).orElseThrow();
        sub.setStripeCustomerId(customerId);
        sub.setStripeSubscriptionId(subId);
        subscriptionRepository.save(sub);

        String eventId = "evt_update_nometa_" + System.nanoTime();
        String payload = String.format("""
            {
              "id": "%s",
              "type": "customer.subscription.updated",
              "data": {
                "object": {
                  "id": "%s",
                  "customer": "%s",
                  "status": "active",
                  "metadata": {
                    "tier": "team",
                    "interval": "yearly"
                  }
                }
              }
            }
            """, eventId, subId, customerId);

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.set("Stripe-Signature", "mock_sig");

        ResponseEntity<String> response = restTemplate.postForEntity(
                "/api/subscription/webhook",
                new HttpEntity<>(payload, headers),
                String.class
        );

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        Subscription reloaded = subscriptionRepository.findByUserId(user.userId()).orElseThrow();
        assertThat(reloaded.getTier()).isEqualTo("team");
        assertThat(reloaded.getBillingInterval()).isEqualTo("yearly");
        assertThat(reloaded.getCreditsTotal()).isEqualTo(2500);
    }

    @Test
    void webhook_idempotentProcessing_ignoresDuplicateEvent() {
        UserSession user = createTestUser();
        String eventId = "evt_duplicate_" + System.nanoTime();

        String payload = String.format("""
            {
              "id": "%s",
              "type": "checkout.session.completed",
              "data": {
                "object": {
                  "metadata": {
                    "userId": "%s",
                    "tier": "builder",
                    "interval": "yearly"
                  }
                }
              }
            }
            """, eventId, user.userId());

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.set("Stripe-Signature", "mock_sig");

        // First delivery
        ResponseEntity<String> res1 = restTemplate.postForEntity("/api/subscription/webhook", new HttpEntity<>(payload, headers), String.class);
        assertThat(res1.getStatusCode()).isEqualTo(HttpStatus.OK);

        Subscription sub = subscriptionRepository.findByUserId(user.userId()).orElseThrow();
        assertThat(sub.getTier()).isEqualTo("builder");
        assertThat(sub.getCreditsTotal()).isEqualTo(100);

        // Manually alter remaining credits to verify duplicate delivery does not overwrite
        sub.setCreditsRemaining(60);
        subscriptionRepository.save(sub);

        // Second delivery of identical event ID
        ResponseEntity<String> res2 = restTemplate.postForEntity("/api/subscription/webhook", new HttpEntity<>(payload, headers), String.class);
        assertThat(res2.getStatusCode()).isEqualTo(HttpStatus.OK);

        Subscription reloaded = subscriptionRepository.findByUserId(user.userId()).orElseThrow();
        assertThat(reloaded.getCreditsRemaining()).isEqualTo(60); // Not re-initialized
    }

    @Test
    void webhook_customerSubscriptionUpdated_handlesTierUpgradeAndDowngrade() {
        UserSession user = createTestUser();
        String eventId = "evt_upgrade_" + System.nanoTime();

        String payload = String.format("""
            {
              "id": "%s",
              "type": "customer.subscription.updated",
              "data": {
                "object": {
                  "status": "active",
                  "metadata": {
                    "userId": "%s",
                    "tier": "team",
                    "interval": "yearly"
                  }
                }
              }
            }
            """, eventId, user.userId());

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.set("Stripe-Signature", "mock_signature");

        ResponseEntity<String> response = restTemplate.postForEntity(
                "/api/subscription/webhook",
                new HttpEntity<>(payload, headers),
                String.class
        );

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        Subscription sub = subscriptionRepository.findByUserId(user.userId()).orElseThrow();
        assertThat(sub.getTier()).isEqualTo("team");
        assertThat(sub.getBillingInterval()).isEqualTo("yearly");
        assertThat(sub.getCreditsTotal()).isEqualTo(2500);
        assertThat(sub.getCreditsRemaining()).isEqualTo(2500);
    }

    @Test
    void webhook_customerSubscriptionDeleted_revertsToFreeTier() {
        UserSession user = createTestUser();

        // First upgrade user to pro
        Subscription sub = subscriptionRepository.findByUserId(user.userId()).orElseThrow();
        sub.setTier("pro");
        sub.setCreditsTotal(500);
        sub.setCreditsRemaining(320);
        subscriptionRepository.save(sub);

        String eventId = "evt_cancel_" + System.nanoTime();
        String payload = String.format("""
            {
              "id": "%s",
              "type": "customer.subscription.deleted",
              "data": {
                "object": {
                  "metadata": {
                    "userId": "%s"
                  }
                }
              }
            }
            """, eventId, user.userId());

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.set("Stripe-Signature", "mock_signature");

        ResponseEntity<String> response = restTemplate.postForEntity(
                "/api/subscription/webhook",
                new HttpEntity<>(payload, headers),
                String.class
        );

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        Subscription cancelledSub = subscriptionRepository.findByUserId(user.userId()).orElseThrow();
        assertThat(cancelledSub.getTier()).isEqualTo("free");
        assertThat(cancelledSub.getCreditsTotal()).isEqualTo(25);
        assertThat(cancelledSub.getCreditsRemaining()).isEqualTo(25);
    }

    @Test
    void webhook_persistsEventRecordInDatabase_andPreventsDuplicateExecution() {
        UserSession user = createTestUser();
        String eventId = "evt_persist_" + System.nanoTime();

        String payload = String.format("""
            {
              "id": "%s",
              "type": "checkout.session.completed",
              "data": {
                "object": {
                  "client_reference_id": "%s",
                  "metadata": {
                    "tier": "builder",
                    "interval": "monthly"
                  }
                }
              }
            }
            """, eventId, user.userId());

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.set("Stripe-Signature", "mock_signature");

        ResponseEntity<String> res1 = restTemplate.postForEntity(
                "/api/subscription/webhook",
                new HttpEntity<>(payload, headers),
                String.class
        );
        assertThat(res1.getStatusCode()).isEqualTo(HttpStatus.OK);

        // Verify entity is durably saved in database
        var recordOpt = stripeEventRepository.findById(eventId);
        assertThat(recordOpt).isPresent();
        assertThat(recordOpt.get().getStatus()).isEqualTo("COMPLETED");
        assertThat(recordOpt.get().getEventType()).isEqualTo("checkout.session.completed");
        assertThat(recordOpt.get().getProcessedAt()).isNotNull();

        // Duplicate delivery must return 200 OK without double-processing
        ResponseEntity<String> res2 = restTemplate.postForEntity(
                "/api/subscription/webhook",
                new HttpEntity<>(payload, headers),
                String.class
        );
        assertThat(res2.getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    @Test
    void dailyCreditReset_whenResetDateIsPast_replenishesCredits() {
        UserSession user = createTestUser();
        Subscription sub = subscriptionRepository.findByUserId(user.userId()).orElseThrow();
        sub.setCreditsRemaining(3);
        sub.setLastCreditReset(java.time.LocalDate.now().minusDays(1));
        subscriptionRepository.save(sub);

        HttpEntity<Void> entity = new HttpEntity<>(authHeaders(user.token()));
        ResponseEntity<SubscriptionDto> response = restTemplate.exchange(
                "/api/subscription",
                HttpMethod.GET,
                entity,
                SubscriptionDto.class
        );

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().creditsRemaining()).isEqualTo(25);
        assertThat(response.getBody().creditsTotal()).isEqualTo(25);
    }

    @Test
    void creditConsumption_exhaustedCredits_throwsPaymentRequired() {
        UserSession user = createTestUser();
        Subscription sub = subscriptionRepository.findByUserId(user.userId()).orElseThrow();
        sub.setCreditsRemaining(0);
        sub.setLastCreditReset(java.time.LocalDate.now());
        subscriptionRepository.save(sub);

        org.junit.jupiter.api.Assertions.assertThrows(
                org.springframework.web.server.ResponseStatusException.class,
                () -> subscriptionService.consumeCredits(user.userId(), 1)
        );
    }
}

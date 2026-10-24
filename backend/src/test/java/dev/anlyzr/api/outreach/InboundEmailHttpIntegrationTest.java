package dev.anlyzr.api.outreach;

import dev.anlyzr.domain.user.*;
import dev.anlyzr.domain.project.*;
import dev.anlyzr.domain.campaign.*;
import dev.anlyzr.domain.prospect.*;
import dev.anlyzr.domain.outreach.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.util.LinkedMultiValueMap;
import static org.assertj.core.api.Assertions.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "anlyzr.board.worker.enabled=false", "OUTREACH_INBOUND_WEBHOOK_ENABLED=true",
        "OUTREACH_INBOUND_WEBHOOK_SECRET=local-inbound-secret", "OUTREACH_REPLY_DOMAIN=replies.example.test",
        "STRIPE_API_KEY=sk_test_local_fixture", "STRIPE_WEBHOOK_SECRET=whsec_local_webhook_fixture"})
@ActiveProfiles("dev")
class InboundEmailHttpIntegrationTest {
    @DynamicPropertySource static void database(DynamicPropertyRegistry registry) {
        String configured = System.getProperty("spring.datasource.url", System.getenv("SPRING_DATASOURCE_URL"));
        if (configured == null || configured.isBlank()) registry.add("spring.datasource.url",
                () -> "jdbc:h2:mem:inbound-http;DB_CLOSE_DELAY=-1;MODE=PostgreSQL");
    }
    @Autowired TestRestTemplate rest;
    @Autowired UserRepository users;
    @Autowired ProjectRepository projects;
    @Autowired CampaignRepository campaigns;
    @Autowired ProspectRepository prospects;
    @Autowired OutreachMessageRepository messages;
    @Autowired DeliveryLogRepository deliveries;
    @Autowired JdbcTemplate jdbc;
    @Autowired dev.anlyzr.domain.subscription.SubscriptionRepository subscriptions;
    @org.junit.jupiter.api.BeforeEach void requestFactory() {
        rest.getRestTemplate().setRequestFactory(new org.springframework.http.client.JdkClientHttpRequestFactory());
    }

    @Test void actualStripeSignatureGatesPersistedUpgradeAndReplayDoesNotRestoreSpentCredits() throws Exception {
        var fixture = fixture("stripe");
        String user = fixture.project().getUserId();
        String event = "evt_local_" + System.nanoTime();
        String payload = """
                {"id":"%s","type":"checkout.session.completed","data":{"object":{
                  "client_reference_id":"%s","customer":"cus_local","subscription":"sub_local",
                  "metadata":{"userId":"%s","tier":"pro","interval":"monthly"}}}}
                """.formatted(event, user, user);
        var headers = new HttpHeaders(); headers.setContentType(MediaType.APPLICATION_JSON);
        headers.set("Stripe-Signature", "invalid");
        assertThat(rest.postForEntity("/api/subscription/webhook", new HttpEntity<>(payload, headers), String.class)
                .getStatusCode().value()).isEqualTo(400);
        assertThat(subscriptions.findByUserId(user)).isEmpty();
        long time = java.time.Instant.now().getEpochSecond();
        javax.crypto.Mac mac = javax.crypto.Mac.getInstance("HmacSHA256");
        mac.init(new javax.crypto.spec.SecretKeySpec("whsec_local_webhook_fixture".getBytes(java.nio.charset.StandardCharsets.UTF_8), "HmacSHA256"));
        headers.set("Stripe-Signature", "t="+time+",v1="+java.util.HexFormat.of().formatHex(
                mac.doFinal((time+"."+payload).getBytes(java.nio.charset.StandardCharsets.UTF_8))));
        assertThat(rest.postForEntity("/api/subscription/webhook", new HttpEntity<>(payload, headers), String.class)
                .getStatusCode().value()).isEqualTo(200);
        var subscription = subscriptions.findByUserId(user).orElseThrow();
        assertThat(subscription.getTier()).isEqualTo("pro");
        subscription.setCreditsRemaining(490); subscriptions.saveAndFlush(subscription);
        assertThat(rest.postForEntity("/api/subscription/webhook", new HttpEntity<>(payload, headers), String.class)
                .getStatusCode().value()).isEqualTo(200);
        assertThat(subscriptions.findByUserId(user).orElseThrow().getCreditsRemaining()).isEqualTo(490);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM stripe_events WHERE id = ?", Integer.class, event)).isEqualTo(1);
    }

    @Test void authenticatedHttpReplyPersistsEvidenceOnceAndCannotCrossCampaignOrSender() {
        var first = fixture("first");
        var second = fixture("second");
        assertThat(post(first, "bad-secret", "buyer@example.test", "one").getStatusCode().value()).isEqualTo(401);
        assertNoEvidence(first);
        assertThat(post(first, "local-inbound-secret", "stranger@example.test", "unknown").getStatusCode().is2xxSuccessful()).isTrue();
        assertNoEvidence(first);
        assertThat(post(first, "local-inbound-secret", "Buyer <buyer@example.test>", "one").getStatusCode().is2xxSuccessful()).isTrue();
        assertThat(post(first, "local-inbound-secret", "buyer@example.test", "one").getStatusCode().is2xxSuccessful()).isTrue();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM inbound_replies WHERE campaign_id = ?", Integer.class, first.campaign().getId())).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM evidence WHERE project_id = ? AND status = 'verified'", Integer.class, first.project().getId())).isEqualTo(1);
        assertThat(prospects.findById(first.prospect().getId()).orElseThrow().getState()).isEqualTo("replied");
        assertNoEvidence(second);
        // Even corrupted linkage from another tenant cannot be ingested as evidence for this campaign.
        jdbc.update("UPDATE outreach_delivery_log SET outreach_message_id = ? WHERE id = ?", second.message().getId(), first.delivery().getId());
        assertThat(post(first, "local-inbound-secret", "buyer@example.test", "two").getStatusCode().is2xxSuccessful()).isTrue();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM inbound_replies WHERE campaign_id = ?", Integer.class, first.campaign().getId())).isEqualTo(1);
        assertNoEvidence(second);
    }

    private void assertNoEvidence(Fixture fixture) {
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM evidence WHERE project_id = ?", Integer.class, fixture.project().getId())).isZero();
    }
    private ResponseEntity<String> post(Fixture fixture, String key, String from, String id) {
        var form = new LinkedMultiValueMap<String,String>();
        form.add("key", key); form.add("from", from);
        form.add("to", "reply+" + fixture.campaign().getId() + "@replies.example.test");
        form.add("headers", "Message-ID: <" + id + ">\n");
        form.add("text", "Interested in a pilot\n> Old quoted message");
        var headers = new HttpHeaders(); headers.setContentType(MediaType.APPLICATION_FORM_URLENCODED);
        return rest.postForEntity("/api/webhooks/email/inbound", new HttpEntity<>(form, headers), String.class);
    }
    private Fixture fixture(String prefix) {
        User user = new User(); user.setEmail(prefix + System.nanoTime() + "@example.test"); user.setName(prefix); user.setRole("founder"); user.setPassword("hash");
        user = users.saveAndFlush(user);
        Project project = new Project(); project.setUserId(user.getId()); project.setName(prefix); project.setOriginalIdea("Inbound fixture"); project.setTargetCustomer("Teams");
        project = projects.saveAndFlush(project);
        Campaign campaign = new Campaign(); campaign.setProjectId(project.getId()); campaign.setName(prefix); campaign = campaigns.saveAndFlush(campaign);
        Prospect prospect = new Prospect(); prospect.setProjectId(project.getId()); prospect.setCompany("Local buyer"); prospect.setRecipientEmail("buyer@example.test"); prospect = prospects.saveAndFlush(prospect);
        OutreachMessage message = new OutreachMessage(); message.setProjectId(project.getId()); message.setCampaignId(campaign.getId()); message.setProspectId(prospect.getId()); message.setSubject("Interview"); message.setBody("body"); message = messages.saveAndFlush(message);
        DeliveryLog delivery = new DeliveryLog(); delivery.setProjectId(project.getId()); delivery.setCampaignId(campaign.getId()); delivery.setOutreachMessageId(message.getId()); delivery.setToEmail("buyer@example.test"); delivery.setIdempotencyKey("inbound-"+System.nanoTime()); delivery.setStatus(DeliveryLog.Status.sent); delivery = deliveries.saveAndFlush(delivery);
        return new Fixture(project, campaign, prospect, message, delivery);
    }
    private record Fixture(Project project, Campaign campaign, Prospect prospect, OutreachMessage message, DeliveryLog delivery) {}
}


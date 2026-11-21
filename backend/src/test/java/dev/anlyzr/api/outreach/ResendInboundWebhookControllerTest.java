package dev.anlyzr.api.outreach;

import org.junit.jupiter.api.Test;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Base64;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;

class ResendInboundWebhookControllerTest {
    @Test void signedWebhookFetchesBodyThroughActualHttpAndFailureDoesNotIngest() throws Exception {
        var config = mock(dev.anlyzr.config.EmailProperties.class);
        var inbound = mock(InboundEmailWebhookController.class);
        byte[] key = "fixture-signing-secret".getBytes(StandardCharsets.UTF_8);
        String secret = "whsec_" + Base64.getEncoder().encodeToString(key);
        when(config.isOutreachInboundWebhookEnabled()).thenReturn(true);
        when(config.getResendWebhookSecret()).thenReturn(secret);
        when(config.getResendApiKey()).thenReturn("local-resend-key");
        var calls = new java.util.concurrent.atomic.AtomicInteger();
        var authorization = new java.util.concurrent.atomic.AtomicReference<String>();
        var server = com.sun.net.httpserver.HttpServer.create(new java.net.InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/emails/receiving/email-1", exchange -> {
            authorization.set(exchange.getRequestHeaders().getFirst("Authorization"));
            int status = calls.getAndIncrement() == 0 ? 200 : 503;
            byte[] response = "{\"text\":\"Interested in a pilot\"}".getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(status, response.length); exchange.getResponseBody().write(response); exchange.close();
        });
        server.start();
        try {
            var controller = new ResendInboundWebhookController(config, inbound, new com.fasterxml.jackson.databind.ObjectMapper(),
                    java.net.http.HttpClient.newHttpClient(), java.net.URI.create("http://127.0.0.1:" + server.getAddress().getPort()));
            String body = "{\"type\":\"email.received\",\"data\":{\"email_id\":\"email-1\",\"from\":\"buyer@example.test\",\"to\":[\"reply+campaign@reply.example.test\"]}}";
            String timestamp = Long.toString(Instant.now().getEpochSecond());
            Mac mac = Mac.getInstance("HmacSHA256"); mac.init(new SecretKeySpec(key, "HmacSHA256"));
            String signature = "v1," + Base64.getEncoder().encodeToString(mac.doFinal(("event-1."+timestamp+"."+body).getBytes(StandardCharsets.UTF_8)));
            assertThat(controller.receive(body, "event-1", timestamp, signature).getStatusCode().value()).isEqualTo(200);
            assertThat(authorization.get()).isEqualTo("Bearer local-resend-key");
            verify(inbound).ingest("buyer@example.test", "reply+campaign@reply.example.test", "email-1", "Interested in a pilot", "");
            assertThatThrownBy(() -> controller.receive(body, "event-1", timestamp, signature))
                    .isInstanceOfSatisfying(org.springframework.web.server.ResponseStatusException.class,
                            failure -> assertThat(failure.getStatusCode().value()).isEqualTo(502));
            verifyNoMoreInteractions(inbound);
            assertThatThrownBy(() -> controller.receive(body+" ", "event-1", timestamp, signature))
                    .isInstanceOf(org.springframework.web.server.ResponseStatusException.class);
            assertThat(calls).hasValue(2);
        } finally { server.stop(0); }
    }
    @Test void verifiesRawBodyAndRejectsReplay() throws Exception {
        String body = "{\"type\":\"email.received\"}";
        String id = "msg-1";
        String timestamp = Long.toString(Instant.now().getEpochSecond());
        byte[] key = "test-signing-secret".getBytes(StandardCharsets.UTF_8);
        String secret = "whsec_" + Base64.getEncoder().encodeToString(key);
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(key, "HmacSHA256"));
        String signature = "v1," + Base64.getEncoder().encodeToString(mac.doFinal(
                (id + "." + timestamp + "." + body).getBytes(StandardCharsets.UTF_8)));

        assertThat(ResendInboundWebhookController.validSignature(body, id, timestamp, signature, secret)).isTrue();
        assertThat(ResendInboundWebhookController.validSignature(body + " ", id, timestamp, signature, secret)).isFalse();
        assertThat(ResendInboundWebhookController.validSignature(body, id,
                Long.toString(Instant.now().minusSeconds(3600).getEpochSecond()), signature, secret)).isFalse();
    }

    @Test void bounceAndComplaintEventsRecordSuppressionsWithoutFetchingReceivingApi() throws Exception {
        var config = mock(dev.anlyzr.config.EmailProperties.class);
        var inbound = mock(InboundEmailWebhookController.class);
        byte[] key = "fixture-signing-secret".getBytes(StandardCharsets.UTF_8);
        String secret = "whsec_" + Base64.getEncoder().encodeToString(key);
        when(config.isOutreachInboundWebhookEnabled()).thenReturn(true);
        when(config.getResendWebhookSecret()).thenReturn(secret);
        when(config.getResendApiKey()).thenReturn("local-resend-key");

        var controller = new ResendInboundWebhookController(config, inbound, new com.fasterxml.jackson.databind.ObjectMapper(),
                java.net.http.HttpClient.newHttpClient(), java.net.URI.create("http://127.0.0.1:9"));
        String timestamp = Long.toString(Instant.now().getEpochSecond());
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(key, "HmacSHA256"));

        String bounceBody = "{\"type\":\"email.bounced\",\"data\":{\"email_id\":\"email-b1\",\"to\":[\"HardBounce@Example.test\"]}}";
        String bounceSig = "v1," + Base64.getEncoder().encodeToString(mac.doFinal(("evt-b1." + timestamp + "." + bounceBody).getBytes(StandardCharsets.UTF_8)));
        assertThat(controller.receive(bounceBody, "evt-b1", timestamp, bounceSig).getStatusCode().value()).isEqualTo(200);
        verify(inbound).recordSuppression("HardBounce@Example.test", "bounced", "resend_webhook", "bounced");

        String complaintBody = "{\"type\":\"email.complained\",\"data\":{\"email_id\":\"email-c1\",\"to\":[\"Complainer@Example.test\"]}}";
        String complaintSig = "v1," + Base64.getEncoder().encodeToString(mac.doFinal(("evt-c1." + timestamp + "." + complaintBody).getBytes(StandardCharsets.UTF_8)));
        assertThat(controller.receive(complaintBody, "evt-c1", timestamp, complaintSig).getStatusCode().value()).isEqualTo(200);
        verify(inbound).recordSuppression("Complainer@Example.test", "complained", "resend_webhook", "not_interested");
    }
}

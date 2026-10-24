package dev.anlyzr.api.subscription;

import com.fasterxml.jackson.databind.ObjectMapper;
import dev.anlyzr.config.StripeProperties;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.test.util.ReflectionTestUtils;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;

class StripeWebhookSignatureTest {

    private StripeProperties stripeProperties;
    private ProductionStripeClient stripeClient;
    private final String webhookSecret = "whsec_test_secret_for_unit_tests_12345";

    @BeforeEach
    void setup() {
        MockEnvironment env = new MockEnvironment();
        stripeProperties = new StripeProperties(env);
        ReflectionTestUtils.setField(stripeProperties, "apiKey", "sk_test_123");
        ReflectionTestUtils.setField(stripeProperties, "webhookSecret", webhookSecret);

        stripeClient = new ProductionStripeClient(stripeProperties, new ObjectMapper());
    }

    private String computeHmacHex(String secret, String message) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        byte[] bytes = mac.doFinal(message.getBytes(StandardCharsets.UTF_8));
        StringBuilder sb = new StringBuilder();
        for (byte b : bytes) {
            sb.append(String.format("%02x", b));
        }
        return sb.toString();
    }

    @Test
    void verifiesValidSignatureSuccessfully() throws Exception {
        String payload = "{\"id\":\"evt_123\",\"type\":\"checkout.session.completed\"}";
        long timestamp = Instant.now().getEpochSecond();
        String signature = computeHmacHex(webhookSecret, timestamp + "." + payload);
        String header = "t=" + timestamp + ",v1=" + signature;

        boolean verified = stripeClient.verifyWebhookSignature(payload, header);
        assertThat(verified).isTrue();
    }

    @Test
    void rejectsTamperedPayload() throws Exception {
        String payload = "{\"id\":\"evt_123\",\"type\":\"checkout.session.completed\"}";
        long timestamp = Instant.now().getEpochSecond();
        String signature = computeHmacHex(webhookSecret, timestamp + "." + payload);
        String header = "t=" + timestamp + ",v1=" + signature;

        String tamperedPayload = "{\"id\":\"evt_123\",\"type\":\"checkout.session.tampered\"}";
        boolean verified = stripeClient.verifyWebhookSignature(tamperedPayload, header);
        assertThat(verified).isFalse();
    }

    @Test
    void rejectsExpiredTimestamp() throws Exception {
        String payload = "{\"id\":\"evt_123\",\"type\":\"checkout.session.completed\"}";
        // 10 minutes ago (exceeds 300 second tolerance)
        long expiredTimestamp = Instant.now().getEpochSecond() - 600;
        String signature = computeHmacHex(webhookSecret, expiredTimestamp + "." + payload);
        String header = "t=" + expiredTimestamp + ",v1=" + signature;

        boolean verified = stripeClient.verifyWebhookSignature(payload, header);
        assertThat(verified).isFalse();
    }

    @Test
    void rejectsNullOrMalformedHeaders() {
        String payload = "{\"id\":\"evt_123\"}";

        assertThat(stripeClient.verifyWebhookSignature(payload, null)).isFalse();
        assertThat(stripeClient.verifyWebhookSignature(payload, "")).isFalse();
        assertThat(stripeClient.verifyWebhookSignature(null, "t=123,v1=abc")).isFalse();
        assertThat(stripeClient.verifyWebhookSignature(payload, "malformed-header-without-equal")).isFalse();
    }
}

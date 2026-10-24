package dev.anlyzr.api.subscription;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import dev.anlyzr.config.StripeProperties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

public class ProductionStripeClient implements StripeClient {

    private static final Logger log = LoggerFactory.getLogger(ProductionStripeClient.class);
    private static final long SIGNATURE_TOLERANCE_SECONDS = 300; // 5 minutes

    private final StripeProperties stripeProperties;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;
    private final URI apiBase;

    public ProductionStripeClient(StripeProperties stripeProperties, ObjectMapper objectMapper) {
        this(stripeProperties, objectMapper, HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build(),
                URI.create("https://api.stripe.com"));
    }

    ProductionStripeClient(StripeProperties stripeProperties, ObjectMapper objectMapper, HttpClient httpClient, URI apiBase) {
        this.stripeProperties = stripeProperties;
        this.objectMapper = objectMapper;
        this.httpClient = httpClient;
        this.apiBase = apiBase;
    }

    @Override
    public CheckoutSession createCheckoutSession(
            String userId,
            String userEmail,
            String customerId,
            String tier,
            String interval,
            String priceId,
            String successUrl,
            String cancelUrl
    ) {
        try {
            List<String> formParams = new ArrayList<>();
            formParams.add(param("mode", "subscription"));
            formParams.add(param("client_reference_id", userId));
            if (customerId != null && !customerId.isBlank()) {
                formParams.add(param("customer", customerId));
            } else if (userEmail != null && !userEmail.isBlank()) {
                formParams.add(param("customer_email", userEmail));
            }
            formParams.add(param("line_items[0][price]", priceId));
            formParams.add(param("line_items[0][quantity]", "1"));
            formParams.add(param("subscription_data[metadata][userId]", userId));
            formParams.add(param("subscription_data[metadata][tier]", tier));
            formParams.add(param("subscription_data[metadata][interval]", interval));
            formParams.add(param("metadata[userId]", userId));
            formParams.add(param("metadata[tier]", tier));
            formParams.add(param("metadata[interval]", interval));
            formParams.add(param("success_url", successUrl));
            formParams.add(param("cancel_url", cancelUrl));

            String requestBody = String.join("&", formParams);

            HttpRequest request = HttpRequest.newBuilder()
                    .uri(apiBase.resolve("/v1/checkout/sessions"))
                    .header("Authorization", "Bearer " + stripeProperties.getApiKey())
                    .header("Content-Type", "application/x-www-form-urlencoded")
                    .POST(HttpRequest.BodyPublishers.ofString(requestBody, StandardCharsets.UTF_8))
                    .timeout(Duration.ofSeconds(20))
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());

            if (response.statusCode() >= 200 && response.statusCode() < 300) {
                JsonNode root = objectMapper.readTree(response.body());
                String id = requiredText(root, "id");
                String url = requiredText(root, "url");
                return new CheckoutSession(id, url);
            } else {
                throw new IllegalStateException("Stripe checkout HTTP " + response.statusCode());
            }
        } catch (Exception e) {
            if (e instanceof InterruptedException) Thread.currentThread().interrupt();
            log.error("Error creating Stripe checkout session: {}", e.getMessage(), e);
            throw new IllegalStateException("Stripe checkout error: " + e.getMessage(), e);
        }
    }

    @Override
    public String createCustomerPortalSession(String customerId, String returnUrl) {
        if (customerId == null || customerId.isBlank()) {
            throw new IllegalArgumentException("Stripe Customer ID is required to create a billing portal session");
        }

        try {
            List<String> formParams = new ArrayList<>();
            formParams.add(param("customer", customerId));
            if (returnUrl != null && !returnUrl.isBlank()) {
                formParams.add(param("return_url", returnUrl));
            }

            String requestBody = String.join("&", formParams);

            HttpRequest request = HttpRequest.newBuilder()
                    .uri(apiBase.resolve("/v1/billing_portal/sessions"))
                    .header("Authorization", "Bearer " + stripeProperties.getApiKey())
                    .header("Content-Type", "application/x-www-form-urlencoded")
                    .POST(HttpRequest.BodyPublishers.ofString(requestBody, StandardCharsets.UTF_8))
                    .timeout(Duration.ofSeconds(20))
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());

            if (response.statusCode() >= 200 && response.statusCode() < 300) {
                JsonNode root = objectMapper.readTree(response.body());
                return requiredText(root, "url");
            } else {
                throw new IllegalStateException("Stripe customer portal HTTP " + response.statusCode());
            }
        } catch (Exception e) {
            if (e instanceof InterruptedException) Thread.currentThread().interrupt();
            log.error("Error creating Stripe customer portal session: {}", e.getMessage(), e);
            throw new IllegalStateException("Stripe customer portal error: " + e.getMessage(), e);
        }
    }

    @Override
    public boolean verifyWebhookSignature(String payload, String signatureHeader) {
        if (payload == null || signatureHeader == null || signatureHeader.isBlank()) {
            return false;
        }

        String webhookSecret = stripeProperties.getWebhookSecret();
        if (webhookSecret == null || webhookSecret.isBlank()) {
            log.error("Stripe webhook secret is not configured");
            return false;
        }

        try {
            long timestamp = -1;
            List<String> signatures = new ArrayList<>();

            // Parse Stripe-Signature header: t=1492774577,v1=5257a869e7ecebeda32affa62cd4908f483a625b4c473857bee11fb77cf7f1c9
            String[] parts = signatureHeader.split(",");
            for (String part : parts) {
                String[] pair = part.trim().split("=", 2);
                if (pair.length == 2) {
                    if ("t".equals(pair[0])) {
                        try {
                            timestamp = Long.parseLong(pair[1]);
                        } catch (NumberFormatException ignored) {}
                    } else if ("v1".equals(pair[0])) {
                        signatures.add(pair[1]);
                    }
                }
            }

            if (timestamp == -1 || signatures.isEmpty()) {
                log.warn("Invalid Stripe-Signature header format");
                return false;
            }

            // Check timestamp tolerance to prevent replay attacks
            long now = Instant.now().getEpochSecond();
            if (Math.abs(now - timestamp) > SIGNATURE_TOLERANCE_SECONDS) {
                log.warn("Stripe webhook timestamp is outside tolerance window (timestamp={}, now={})", timestamp, now);
                return false;
            }

            // Compute expected signature: HMAC-SHA256 of timestamp + "." + payload
            String signedPayload = timestamp + "." + payload;
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(webhookSecret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            byte[] hashBytes = mac.doFinal(signedPayload.getBytes(StandardCharsets.UTF_8));
            String expectedSignature = java.util.HexFormat.of().formatHex(hashBytes);

            for (String sig : signatures) {
                if (MessageDigest.isEqual(
                        expectedSignature.getBytes(StandardCharsets.UTF_8),
                        sig.getBytes(StandardCharsets.UTF_8)
                )) {
                    return true;
                }
            }

            log.warn("Stripe webhook signature mismatch");
            return false;
        } catch (Exception e) {
            log.error("Failed to verify Stripe webhook signature: {}", e.getMessage());
            return false;
        }
    }

    private String param(String key, String value) {
        return URLEncoder.encode(key, StandardCharsets.UTF_8) + "=" + URLEncoder.encode(value != null ? value : "", StandardCharsets.UTF_8);
    }

    private static String requiredText(JsonNode root, String name) {
        JsonNode value = root == null ? null : root.get(name);
        if (value == null || !value.isTextual() || value.asText().isBlank())
            throw new IllegalStateException("Invalid Stripe response: missing " + name);
        return value.asText();
    }
}

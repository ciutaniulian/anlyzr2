package dev.anlyzr.api.subscription;

import dev.anlyzr.common.IdGenerator;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

public class MockStripeClient implements StripeClient {

    private static final Logger log = LoggerFactory.getLogger(MockStripeClient.class);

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
        String mockSessionId = "cs_test_" + IdGenerator.newId();
        // In local/test mode, successUrl direct simulation URL
        String checkoutUrl = successUrl.contains("?")
                ? successUrl + "&session_id=" + mockSessionId + "&mock_tier=" + tier
                : successUrl + "?session_id=" + mockSessionId + "&mock_tier=" + tier;

        log.info("[MockStripeClient] Generated mock checkout session {} for user {} (customer: {}) on tier {} (priceId: {})",
                mockSessionId, userId, customerId, tier, priceId);

        return new CheckoutSession(mockSessionId, checkoutUrl);
    }

    @Override
    public String createCustomerPortalSession(String customerId, String returnUrl) {
        log.info("[MockStripeClient] Generated mock customer portal session for customer: {}", customerId);
        return returnUrl.contains("?")
                ? returnUrl + "&portal=mock_session"
                : returnUrl + "?portal=mock_session";
    }

    @Override
    public boolean verifyWebhookSignature(String payload, String signatureHeader) {
        if (payload == null || payload.isBlank()) {
            return false;
        }
        // Safe mock adapter: accepts mock signatures or passes through in local testing
        if (signatureHeader == null || signatureHeader.isBlank() || signatureHeader.contains("mock")) {
            log.info("[MockStripeClient] Accepted mock webhook signature");
            return true;
        }
        // If signature header is provided in standard format, accept in mock mode for easy testing
        log.info("[MockStripeClient] Verifying signature in mock mode: {}", signatureHeader);
        return true;
    }
}

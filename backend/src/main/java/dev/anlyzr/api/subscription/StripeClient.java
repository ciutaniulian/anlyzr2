package dev.anlyzr.api.subscription;

public interface StripeClient {

    record CheckoutSession(String sessionId, String checkoutUrl) {}

    default CheckoutSession createCheckoutSession(
            String userId,
            String userEmail,
            String tier,
            String interval,
            String priceId,
            String successUrl,
            String cancelUrl
    ) {
        return createCheckoutSession(userId, userEmail, null, tier, interval, priceId, successUrl, cancelUrl);
    }

    CheckoutSession createCheckoutSession(
            String userId,
            String userEmail,
            String customerId,
            String tier,
            String interval,
            String priceId,
            String successUrl,
            String cancelUrl
    );

    String createCustomerPortalSession(String customerId, String returnUrl);

    boolean verifyWebhookSignature(String payload, String signatureHeader);
}

package dev.anlyzr.config;

import jakarta.annotation.PostConstruct;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

@Component
public class StripeProperties {

    private static final Logger log = LoggerFactory.getLogger(StripeProperties.class);

    private final Environment environment;

    @Value("${STRIPE_API_KEY:}")
    private String apiKey;

    @Value("${STRIPE_WEBHOOK_SECRET:}")
    private String webhookSecret;

    @Value("${STRIPE_SUCCESS_URL:}")
    private String successUrl;

    @Value("${STRIPE_CANCEL_URL:}")
    private String cancelUrl;

    @Value("${STRIPE_PRICE_BUILDER_MONTHLY:price_builder_monthly}")
    private String priceBuilderMonthly;

    @Value("${STRIPE_PRICE_BUILDER_YEARLY:price_builder_yearly}")
    private String priceBuilderYearly;

    @Value("${STRIPE_PRICE_PRO_MONTHLY:price_pro_monthly}")
    private String priceProMonthly;

    @Value("${STRIPE_PRICE_PRO_YEARLY:price_pro_yearly}")
    private String priceProYearly;

    @Value("${STRIPE_PRICE_TEAM_MONTHLY:price_team_monthly}")
    private String priceTeamMonthly;

    @Value("${STRIPE_PRICE_TEAM_YEARLY:price_team_yearly}")
    private String priceTeamYearly;

    public StripeProperties(Environment environment) {
        this.environment = environment;
    }

    @PostConstruct
    public void validate() {
        boolean isProd = environment.matchesProfiles("prod");
        boolean hasMockKey = apiKey == null || apiKey.isBlank() ||
                "test".equalsIgnoreCase(apiKey.trim()) ||
                "mock".equalsIgnoreCase(apiKey.trim()) ||
                apiKey.trim().startsWith("mock_");

        if (isProd) {
            if (hasMockKey) {
                throw new IllegalStateException(
                        "Production profile requires a valid STRIPE_API_KEY. Current value is missing or test/mock."
                );
            }
            if (webhookSecret == null || webhookSecret.isBlank() || "mock".equalsIgnoreCase(webhookSecret.trim())) {
                throw new IllegalStateException(
                        "Production profile requires a valid STRIPE_WEBHOOK_SECRET for webhook signature verification."
                );
            }
            log.info("Production Stripe configuration initialized successfully.");
        } else {
            if (hasMockKey) {
                log.warn("Stripe API key is not configured or set to test/mock. Using safe local mock Stripe adapter.");
            } else {
                log.info("Stripe configuration initialized in non-prod environment.");
            }
        }
    }

    public boolean isMock() {
        return apiKey == null || apiKey.isBlank() ||
                "test".equalsIgnoreCase(apiKey.trim()) ||
                "mock".equalsIgnoreCase(apiKey.trim()) ||
                apiKey.trim().startsWith("mock_");
    }

    public record ResolvedPrice(String tier, String interval) {}

    public java.util.Optional<ResolvedPrice> resolveTierAndIntervalByPriceId(String priceId) {
        if (priceId == null || priceId.isBlank()) {
            return java.util.Optional.empty();
        }
        String trimmed = priceId.trim();
        if (trimmed.equals(priceBuilderMonthly)) {
            return java.util.Optional.of(new ResolvedPrice("builder", "monthly"));
        }
        if (trimmed.equals(priceBuilderYearly)) {
            return java.util.Optional.of(new ResolvedPrice("builder", "yearly"));
        }
        if (trimmed.equals(priceProMonthly)) {
            return java.util.Optional.of(new ResolvedPrice("pro", "monthly"));
        }
        if (trimmed.equals(priceProYearly)) {
            return java.util.Optional.of(new ResolvedPrice("pro", "yearly"));
        }
        if (trimmed.equals(priceTeamMonthly)) {
            return java.util.Optional.of(new ResolvedPrice("team", "monthly"));
        }
        if (trimmed.equals(priceTeamYearly)) {
            return java.util.Optional.of(new ResolvedPrice("team", "yearly"));
        }
        return java.util.Optional.empty();
    }

    public String resolvePriceId(String tier, String interval) {
        String normalizedTier = tier != null ? tier.toLowerCase().trim() : "free";
        String normalizedInterval = interval != null ? interval.toLowerCase().trim() : "monthly";

        return switch (normalizedTier) {
            case "builder" -> "yearly".equals(normalizedInterval) ? priceBuilderYearly : priceBuilderMonthly;
            case "pro" -> "yearly".equals(normalizedInterval) ? priceProYearly : priceProMonthly;
            case "team" -> "yearly".equals(normalizedInterval) ? priceTeamYearly : priceTeamMonthly;
            default -> throw new IllegalArgumentException("Unsupported subscription tier for checkout: " + tier);
        };
    }

    public String getApiKey() {
        return apiKey != null ? apiKey.trim() : "";
    }

    public String getWebhookSecret() {
        return webhookSecret != null ? webhookSecret.trim() : "";
    }

    public String getSuccessUrl(String appBaseUrl) {
        if (successUrl != null && !successUrl.isBlank()) {
            return successUrl.trim();
        }
        return appBaseUrl + "/settings?checkout=success&session_id={CHECKOUT_SESSION_ID}";
    }

    public String getCancelUrl(String appBaseUrl) {
        if (cancelUrl != null && !cancelUrl.isBlank()) {
            return cancelUrl.trim();
        }
        return appBaseUrl + "/settings?checkout=cancel";
    }
}

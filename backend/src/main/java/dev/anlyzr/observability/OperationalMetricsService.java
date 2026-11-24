package dev.anlyzr.observability;

import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import org.springframework.stereotype.Service;

/**
 * Wraps Micrometer counters exported to CloudWatch under the Anlyzr/Operations namespace.
 */
@Service
public class OperationalMetricsService {

    private final Counter http5xx;
    private final Counter frontendError;
    private final Counter stripeWebhookFailure;
    private final Counter outreachDeliveryFailure;
    private final Counter aiProviderFailure;

    private final Counter userRegistered;
    private final Counter projectCreated;
    private final Counter researchCompleted;
    private final Counter campaignDispatched;
    private final Counter subscriptionUpgraded;

    public OperationalMetricsService(MeterRegistry meterRegistry) {
        this.http5xx = Counter.builder("Http5xx")
                .description("Total HTTP 5xx responses handled by the API")
                .register(meterRegistry);
        this.frontendError = Counter.builder("FrontendError")
                .description("Total client-side errors ingested from the frontend")
                .register(meterRegistry);
        this.stripeWebhookFailure = Counter.builder("StripeWebhookFailure")
                .description("Total failed Stripe webhook processing attempts")
                .register(meterRegistry);
        this.outreachDeliveryFailure = Counter.builder("OutreachDeliveryFailure")
                .description("Total failed outreach email deliveries")
                .register(meterRegistry);
        this.aiProviderFailure = Counter.builder("AiProviderFailure")
                .description("Total AI provider failures during board or research execution")
                .register(meterRegistry);

        this.userRegistered = Counter.builder("UserRegistered")
                .description("Total newly registered users")
                .register(meterRegistry);
        this.projectCreated = Counter.builder("ProjectCreated")
                .description("Total newly created validation projects")
                .register(meterRegistry);
        this.researchCompleted = Counter.builder("ResearchCompleted")
                .description("Total completed market research runs")
                .register(meterRegistry);
        this.campaignDispatched = Counter.builder("CampaignDispatched")
                .description("Total outreach campaigns dispatched")
                .register(meterRegistry);
        this.subscriptionUpgraded = Counter.builder("SubscriptionUpgraded")
                .description("Total subscription tier upgrades")
                .register(meterRegistry);
    }

    public void recordHttp5xx() {
        http5xx.increment();
    }

    public void recordFrontendError() {
        frontendError.increment();
    }

    public void recordStripeWebhookFailure() {
        stripeWebhookFailure.increment();
    }

    public void recordOutreachDeliveryFailure() {
        outreachDeliveryFailure.increment();
    }

    public void recordAiProviderFailure() {
        aiProviderFailure.increment();
    }

    public void recordUserRegistered() {
        userRegistered.increment();
    }

    public void recordProjectCreated() {
        projectCreated.increment();
    }

    public void recordResearchCompleted() {
        researchCompleted.increment();
    }

    public void recordCampaignDispatched() {
        campaignDispatched.increment();
    }

    public void recordSubscriptionUpgraded() {
        subscriptionUpgraded.increment();
    }
}

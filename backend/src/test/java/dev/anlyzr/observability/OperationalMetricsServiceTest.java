package dev.anlyzr.observability;

import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class OperationalMetricsServiceTest {

    @Test
    void registersAndIncrementsAllOperationalAndFunnelCounters() {
        SimpleMeterRegistry registry = new SimpleMeterRegistry();
        OperationalMetricsService service = new OperationalMetricsService(registry);

        service.recordHttp5xx();
        service.recordFrontendError();
        service.recordStripeWebhookFailure();
        service.recordOutreachDeliveryFailure();
        service.recordAiProviderFailure();

        service.recordUserRegistered();
        service.recordProjectCreated();
        service.recordResearchCompleted();
        service.recordCampaignDispatched();
        service.recordSubscriptionUpgraded();

        assertThat(registry.get("Http5xx").counter().count()).isEqualTo(1.0);
        assertThat(registry.get("FrontendError").counter().count()).isEqualTo(1.0);
        assertThat(registry.get("StripeWebhookFailure").counter().count()).isEqualTo(1.0);
        assertThat(registry.get("OutreachDeliveryFailure").counter().count()).isEqualTo(1.0);
        assertThat(registry.get("AiProviderFailure").counter().count()).isEqualTo(1.0);

        assertThat(registry.get("UserRegistered").counter().count()).isEqualTo(1.0);
        assertThat(registry.get("ProjectCreated").counter().count()).isEqualTo(1.0);
        assertThat(registry.get("ResearchCompleted").counter().count()).isEqualTo(1.0);
        assertThat(registry.get("CampaignDispatched").counter().count()).isEqualTo(1.0);
        assertThat(registry.get("SubscriptionUpgraded").counter().count()).isEqualTo(1.0);
    }
}

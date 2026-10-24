package dev.anlyzr.api.outreach;

import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

@Component
public class CampaignDeliveryListener {
    private final CampaignDispatcherService dispatcher;

    public CampaignDeliveryListener(CampaignDispatcherService dispatcher) {
        this.dispatcher = dispatcher;
    }

    @Async("outreachDispatchExecutor")
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    public void onDispatchRequested(CampaignDispatcherService.DispatchRequested request) {
        dispatcher.sendBatch(request.projectId(), request.campaignId());
    }
}

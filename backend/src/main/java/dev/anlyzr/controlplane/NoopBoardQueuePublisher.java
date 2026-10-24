package dev.anlyzr.controlplane;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(name = "anlyzr.board.sqs.enabled", havingValue = "false", matchIfMissing = true)
public class NoopBoardQueuePublisher implements BoardQueuePublisher {
    private final ObjectProvider<ValidationBoardWorker> workerProvider;

    @Value("${anlyzr.board.dispatch:}")
    private String dispatchMode;

    @Value("${anlyzr.board.worker.inline:false}")
    private boolean inlineWorker;

    public NoopBoardQueuePublisher(ObjectProvider<ValidationBoardWorker> workerProvider) {
        this.workerProvider = workerProvider;
    }

    @Override
    public void publish(String runId) {
        if ("inline".equalsIgnoreCase(dispatchMode) || inlineWorker) {
            ValidationBoardWorker worker = workerProvider.getIfAvailable();
            if (worker != null) {
                worker.processAvailable();
            }
        }
    }
}

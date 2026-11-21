package dev.anlyzr.controlplane;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import software.amazon.awssdk.auth.credentials.DefaultCredentialsProvider;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.sqs.SqsClient;
import software.amazon.awssdk.services.sqs.model.*;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.Executor;

/** SQS accelerates run-scoped DB sweeps; durable DB polling recovers retries and expired leases. */
@Component
@ConditionalOnProperty(name="anlyzr.board.sqs.enabled", havingValue="true")
public class SqsBoardQueueConsumer {
    private static final Logger log = LoggerFactory.getLogger(SqsBoardQueueConsumer.class);
    private final SqsClient sqs;
    private final String queueUrl;
    private final ValidationBoardWorker worker;
    private final Executor boardWorkerExecutor;
    private final ObjectMapper json = new ObjectMapper();

    @Autowired
    public SqsBoardQueueConsumer(@Value("${anlyzr.board.sqs.queue-url}") String queueUrl,
                                 @Value("${anlyzr.board.sqs.region}") String region,
                                 ValidationBoardWorker worker,
                                 @Autowired(required = false) @Qualifier("boardWorkerExecutor") Executor boardWorkerExecutor) {
        this(queueUrl, SqsClient.builder().region(Region.of(region))
                .credentialsProvider(DefaultCredentialsProvider.create()).build(), worker, boardWorkerExecutor);
    }

    SqsBoardQueueConsumer(String queueUrl, SqsClient sqs, ValidationBoardWorker worker) {
        this(queueUrl, sqs, worker, null);
    }

    SqsBoardQueueConsumer(String queueUrl, SqsClient sqs, ValidationBoardWorker worker, Executor boardWorkerExecutor) {
        this.queueUrl = queueUrl;
        this.sqs = sqs;
        this.worker = worker;
        this.boardWorkerExecutor = boardWorkerExecutor;
    }

    @Scheduled(fixedDelayString="${anlyzr.board.worker.poll-ms:5000}")
    public void poll() {
        List<Message> messages = sqs.receiveMessage(ReceiveMessageRequest.builder().queueUrl(queueUrl)
                .waitTimeSeconds(20).maxNumberOfMessages(5).build()).messages();
        if (messages == null || messages.isEmpty()) {
            return;
        }
        if (boardWorkerExecutor == null) {
            for (Message message : messages) {
                handleMessage(message);
            }
            return;
        }
        List<CompletableFuture<Void>> futures = new ArrayList<>(messages.size());
        for (Message message : messages) {
            futures.add(CompletableFuture.runAsync(() -> handleMessage(message), boardWorkerExecutor));
        }
        CompletableFuture.allOf(futures.toArray(CompletableFuture[]::new)).join();
    }

    private void handleMessage(Message message) {
        try {
            var body = json.readTree(message.body());
            var run = body == null ? null : body.get("runId");
            if (run == null || !run.isTextual() || run.asText().isBlank() || run.asText().length() > 255) {
                log.warn("Invalid board queue message {}; retained for redrive", message.messageId());
                return;
            }
            if (worker.processRun(run.asText())) {
                sqs.deleteMessage(DeleteMessageRequest.builder()
                        .queueUrl(queueUrl).receiptHandle(message.receiptHandle()).build());
            }
        } catch (Exception failure) {
            // Never acknowledge work whose durable result could not be confirmed.
            log.warn("Board queue message {} retained after {}", message.messageId(), failure.getClass().getSimpleName());
        }
    }

    @jakarta.annotation.PreDestroy
    public void close() { sqs.close(); }
}

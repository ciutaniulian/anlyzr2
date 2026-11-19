package dev.anlyzr.controlplane;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import software.amazon.awssdk.auth.credentials.DefaultCredentialsProvider;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.sqs.SqsClient;
import software.amazon.awssdk.services.sqs.model.*;

/** SQS accelerates run-scoped DB sweeps; durable DB polling recovers retries and expired leases. */
@Component
@ConditionalOnProperty(name="anlyzr.board.sqs.enabled", havingValue="true")
public class SqsBoardQueueConsumer {
    private static final Logger log = LoggerFactory.getLogger(SqsBoardQueueConsumer.class);
    private final SqsClient sqs;
    private final String queueUrl;
    private final ValidationBoardWorker worker;
    private final ObjectMapper json = new ObjectMapper();

    @Autowired
    public SqsBoardQueueConsumer(@Value("${anlyzr.board.sqs.queue-url}") String queueUrl,
                                 @Value("${anlyzr.board.sqs.region}") String region, ValidationBoardWorker worker) {
        this(queueUrl, SqsClient.builder().region(Region.of(region))
                .credentialsProvider(DefaultCredentialsProvider.create()).build(), worker);
    }

    SqsBoardQueueConsumer(String queueUrl, SqsClient sqs, ValidationBoardWorker worker) {
        this.queueUrl = queueUrl;
        this.sqs = sqs;
        this.worker = worker;
    }

    @Scheduled(fixedDelayString="${anlyzr.board.worker.poll-ms:5000}")
    public void poll() {
        for (Message message : sqs.receiveMessage(ReceiveMessageRequest.builder().queueUrl(queueUrl)
                .waitTimeSeconds(20).maxNumberOfMessages(5).build()).messages()) {
            try {
                var body = json.readTree(message.body());
                var run = body == null ? null : body.get("runId");
                if (run == null || !run.isTextual() || run.asText().isBlank() || run.asText().length() > 255) {
                    log.warn("Invalid board queue message {}; retained for redrive", message.messageId());
                    continue;
                }
                if (worker.processRun(run.asText())) sqs.deleteMessage(DeleteMessageRequest.builder()
                        .queueUrl(queueUrl).receiptHandle(message.receiptHandle()).build());
            } catch (Exception failure) {
                // Never acknowledge work whose durable result could not be confirmed.
                log.warn("Board queue message {} retained after {}", message.messageId(), failure.getClass().getSimpleName());
            }
        }
    }

    @jakarta.annotation.PreDestroy
    public void close() { sqs.close(); }
}

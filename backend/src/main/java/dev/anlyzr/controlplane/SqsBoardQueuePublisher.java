package dev.anlyzr.controlplane;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import software.amazon.awssdk.auth.credentials.DefaultCredentialsProvider;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.sqs.SqsClient;
import software.amazon.awssdk.services.sqs.model.SendMessageRequest;

/** Uses the AWS default credential chain; no access keys are persisted in application data. */
@Component
@ConditionalOnProperty(name="anlyzr.board.sqs.enabled", havingValue="true")
public class SqsBoardQueuePublisher implements BoardQueuePublisher {
    private final SqsClient sqs;
    private final String queueUrl;
    private final ObjectMapper json = new ObjectMapper();

    @Autowired
    public SqsBoardQueuePublisher(@Value("${anlyzr.board.sqs.queue-url}") String queueUrl,
                                 @Value("${anlyzr.board.sqs.region}") String region) {
        this(queueUrl, SqsClient.builder().region(Region.of(region))
                .credentialsProvider(DefaultCredentialsProvider.create()).build());
    }

    SqsBoardQueuePublisher(String queueUrl, SqsClient sqs) {
        this.queueUrl = queueUrl;
        this.sqs = sqs;
    }

    @Override public void publish(String runId) {
        if (runId == null || runId.isBlank() || runId.length() > 255) throw new IllegalArgumentException("Invalid board run ID");
        String body = json.createObjectNode().put("runId", runId).toString();
        sqs.sendMessage(SendMessageRequest.builder().queueUrl(queueUrl).messageBody(body).build());
    }

    @jakarta.annotation.PreDestroy
    public void close() { sqs.close(); }
}

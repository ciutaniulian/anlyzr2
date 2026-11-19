package dev.anlyzr.controlplane;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.Test;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.sqs.SqsClient;
import java.net.InetSocketAddress;
import java.net.URI;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class SqsBoardQueueContractTest {
    private final ObjectMapper json = new ObjectMapper();

    @Test void sdkPublishesEscapedRunAndAcknowledgesOnlyDurableMatchingSweeps() throws Exception {
        List<JsonNode> published = new CopyOnWriteArrayList<>();
        List<String> acknowledged = new CopyOnWriteArrayList<>();
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", exchange -> {
            String action = exchange.getRequestHeaders().getFirst("X-Amz-Target");
            JsonNode request = json.readTree(exchange.getRequestBody());
            Object response;
            if (action.endsWith("SendMessage")) {
                published.add(json.readTree(request.path("MessageBody").asText()));
                response = Map.of("MessageId", "published", "MD5OfMessageBody", md5(request.path("MessageBody").asText()));
            } else if (action.endsWith("ReceiveMessage")) {
                response = Map.of("Messages", List.of(
                        message("ready", "{\"runId\":\"run-ready\"}"),
                        message("duplicate", "{\"runId\":\"run-ready\"}"),
                        message("failed", "{\"runId\":\"run-failed\"}"),
                        message("malformed", "not-json"),
                        message("missing", "{\"unrelated\":true}")));
            } else {
                acknowledged.add(request.path("ReceiptHandle").asText());
                response = Map.of();
            }
            byte[] body = json.writeValueAsBytes(response);
            exchange.getResponseHeaders().set("Content-Type", "application/x-amz-json-1.0");
            exchange.sendResponseHeaders(200, body.length);
            exchange.getResponseBody().write(body);
            exchange.close();
        });
        server.start();
        try (SqsClient sqs = client(server)) {
            String queue = "http://127.0.0.1:" + server.getAddress().getPort() + "/queue";
            new SqsBoardQueuePublisher(queue, sqs).publish("run-\"escaped");
            assertThat(published).singleElement().satisfies(body ->
                    assertThat(body.path("runId").asText()).isEqualTo("run-\"escaped"));
            ValidationBoardWorker worker = mock(ValidationBoardWorker.class);
            when(worker.processRun("run-ready")).thenReturn(true);
            when(worker.processRun("run-failed")).thenReturn(false);
            new SqsBoardQueueConsumer(queue, sqs, worker).poll();
            assertThat(acknowledged).containsExactly("receipt-ready", "receipt-duplicate");
            verify(worker, times(2)).processRun("run-ready");
            verify(worker).processRun("run-failed");
            verifyNoMoreInteractions(worker);
        } finally { server.stop(0); }
    }

    @Test void thrownPersistenceFailureDoesNotAcknowledgeOrStopOtherMessages() {
        SqsClient sqs = mock(SqsClient.class);
        ValidationBoardWorker worker = mock(ValidationBoardWorker.class);
        when(sqs.receiveMessage(any(software.amazon.awssdk.services.sqs.model.ReceiveMessageRequest.class)))
                .thenReturn(software.amazon.awssdk.services.sqs.model.ReceiveMessageResponse.builder().messages(
                        software.amazon.awssdk.services.sqs.model.Message.builder().body("{\"runId\":\"broken\"}").build(),
                        software.amazon.awssdk.services.sqs.model.Message.builder().body("{\"runId\":\"good\"}").receiptHandle("good-receipt").build()).build());
        when(worker.processRun("broken")).thenThrow(new IllegalStateException("DB unavailable"));
        when(worker.processRun("good")).thenReturn(true);
        new SqsBoardQueueConsumer("queue", sqs, worker).poll();
        var receiveCaptor = org.mockito.ArgumentCaptor.forClass(software.amazon.awssdk.services.sqs.model.ReceiveMessageRequest.class);
        verify(sqs).receiveMessage(receiveCaptor.capture());
        assertThat(receiveCaptor.getValue().waitTimeSeconds()).isEqualTo(20);
        verify(sqs).deleteMessage(argThat((software.amazon.awssdk.services.sqs.model.DeleteMessageRequest request) ->
                "good-receipt".equals(request.receiptHandle())));
    }

    private Map<String,String> message(String id, String body) {
        return Map.of("MessageId", id, "ReceiptHandle", "receipt-"+id, "Body", body, "MD5OfBody", md5(body));
    }
    private SqsClient client(HttpServer server) {
        return SqsClient.builder().region(Region.US_EAST_1)
                .credentialsProvider(StaticCredentialsProvider.create(AwsBasicCredentials.create("test", "test")))
                .endpointOverride(URI.create("http://127.0.0.1:" + server.getAddress().getPort())).build();
    }
    private String md5(String value) {
        try { return java.util.HexFormat.of().formatHex(java.security.MessageDigest.getInstance("MD5")
                .digest(value.getBytes(java.nio.charset.StandardCharsets.UTF_8))); }
        catch (java.security.NoSuchAlgorithmException failure) { throw new AssertionError(failure); }
    }
}

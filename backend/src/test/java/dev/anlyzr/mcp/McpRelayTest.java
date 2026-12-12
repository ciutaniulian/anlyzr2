package dev.anlyzr.mcp;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import dev.anlyzr.api.auth.McpApiTokenService;
import dev.anlyzr.domain.user.User;
import dev.anlyzr.domain.user.UserRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.concurrent.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("dev")
public class McpRelayTest {

    @LocalServerPort
    private int port;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private McpSessionManager sessionManager;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private McpApiTokenService mcpApiTokens;

    @Autowired
    private dev.anlyzr.security.JwtUtil jwtUtil;

    @Autowired
    private dev.anlyzr.domain.user.McpApiTokenRepository mcpTokenRepository;

    @Autowired
    private McpAuditEventRepository auditEvents;

    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(5))
            .build();

    private String user1ApiKey;
    private String user2ApiKey;
    private User user1;
    private User user2;

    @BeforeEach
    void setUp() {
        user1 = new User();
        user1.setName("MCP Test User 1");
        user1.setEmail("mcp.user1." + System.nanoTime() + "@anlyzr.dev");
        user1.setPassword(passwordEncoder.encode("password123"));
        user1.setRole("founder");
        userRepository.save(user1);

        user2 = new User();
        user2.setName("MCP Test User 2");
        user2.setEmail("mcp.user2." + System.nanoTime() + "@anlyzr.dev");
        user2.setPassword(passwordEncoder.encode("password123"));
        user2.setRole("founder");
        userRepository.save(user2);
        user1ApiKey = mcpApiTokens.issue(user1.getId(), "Test user 1", java.util.List.of("mcp:read", "mcp:write"), null).apiKey();
        user2ApiKey = mcpApiTokens.issue(user2.getId(), "Test user 2", java.util.List.of("mcp:read", "mcp:write"), null).apiKey();
    }

    @AfterEach
    void tearDown() {
        sessionManager.closeAllSessions();
        // Board runs may still be processing asynchronously after the SSE test.
        // In-memory test users are left for context shutdown to avoid cascading
        // deletes racing with the worker's task writes.
    }

    private String getBaseUrl() {
        return "http://localhost:" + port;
    }

    @Test
    @org.junit.jupiter.api.extension.ExtendWith(org.springframework.boot.test.system.OutputCaptureExtension.class)
    void completingSsePreservesAuthenticationOnAsyncDispatch(
            org.springframework.boot.test.system.CapturedOutput output) throws Exception {
        BlockingQueue<String> events = new LinkedBlockingQueue<>();
        HttpRequest request = HttpRequest.newBuilder(URI.create(getBaseUrl() + "/api/mcp/sse"))
                .header("X-API-Key", user1ApiKey).GET().build();
        CompletableFuture<HttpResponse<Void>> response = httpClient.sendAsync(request,
                HttpResponse.BodyHandlers.fromLineSubscriber(new QueueLineSubscriber(events)));
        String endpoint = pollUntilContains(events, "data:/api/mcp/messages?sessionId=");
        String sessionId = endpoint.substring(endpoint.indexOf("sessionId=") + 10).trim();

        sessionManager.closeAllSessions();
        assertThat(response.get(10, TimeUnit.SECONDS).statusCode()).isEqualTo(200);
        String completion = "SSE connection completed for session " + sessionId;
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(5);
        while (!output.getAll().contains(completion) && System.nanoTime() < deadline) {
            Thread.sleep(10);
        }
        assertThat(output.getAll()).contains(completion)
                .doesNotContain("response is already committed", "AccessDeniedException");
    }

    @Test
    void healthEndpointsAuthenticateTokensAndRequireReadScope() throws Exception {
        var issued = mcpApiTokens.issue(user1.getId(), "Health check", java.util.List.of("mcp:read"), null);
        for (String endpoint : java.util.List.of("/health", "/capabilities")) {
            var request = HttpRequest.newBuilder(URI.create(getBaseUrl() + "/api/mcp" + endpoint));
            assertThat(httpClient.send(request.GET().build(), HttpResponse.BodyHandlers.ofString()).statusCode()).isEqualTo(401);
            var response = httpClient.send(request.header("X-API-Key", issued.apiKey()).build(), HttpResponse.BodyHandlers.ofString());
            assertThat(response.statusCode()).isEqualTo(200);
            assertThat(objectMapper.readTree(response.body()).path("status").asText()).isEqualTo("ready");
        }
        var token = mcpTokenRepository.findById(issued.id()).orElseThrow();
        token.setScopes("mcp:write");
        mcpTokenRepository.saveAndFlush(token);
        var writeOnly = HttpRequest.newBuilder(URI.create(getBaseUrl() + "/api/mcp/health"))
                .header("X-API-Key", issued.apiKey()).GET().build();
        assertThat(httpClient.send(writeOnly, HttpResponse.BodyHandlers.ofString()).statusCode()).isEqualTo(403);
        assertThat(sessionManager.getActiveSessionCount()).isZero();
    }

    @Test
    @DisplayName("GET /api/mcp/sse without credentials returns 401 Unauthorized")
    void testMissingApiKeyReturns401() throws Exception {
        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create(getBaseUrl() + "/api/mcp/sse"))
                .header("Accept", "text/event-stream")
                .GET()
                .build();

        HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
        assertThat(response.statusCode()).isEqualTo(401);
    }

    @Test
    @DisplayName("GET /api/mcp/sse with invalid credentials returns 401 Unauthorized")
    void testInvalidApiKeyReturns401() throws Exception {
        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create(getBaseUrl() + "/api/mcp/sse"))
                .header("Accept", "text/event-stream")
                .header("X-API-Key", "invalid_api_key_xyz")
                .GET()
                .build();

        HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
        assertThat(response.statusCode()).isEqualTo(401);
    }

    @Test
    @DisplayName("GET /api/mcp/sse connects and emits initial endpoint event with sessionId")
    void testConnectSseWithApiKeyHeaderAndReceiveEndpointEvent() throws Exception {
        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create(getBaseUrl() + "/api/mcp/sse"))
                .header("Accept", "text/event-stream")
                .header("X-API-Key", user1ApiKey)
                .GET()
                .build();

        CompletableFuture<String> initialEventFuture = new CompletableFuture<>();

        CompletableFuture<HttpResponse<Void>> responseFuture = httpClient.sendAsync(
                request,
                HttpResponse.BodyHandlers.fromLineSubscriber(new LineCollector(initialEventFuture))
        );

        String initialLines = initialEventFuture.get(10, TimeUnit.SECONDS);
        assertThat(initialLines).contains("event:endpoint");
        assertThat(initialLines).contains("data:/api/mcp/messages?sessionId=");
        assertThat(sessionManager.getActiveSessionCount()).isGreaterThanOrEqualTo(1);
        assertThat(auditEvents.findByUserIdOrderByCreatedAtAsc(user1.getId()).stream()
                .anyMatch(event -> "SESSION_ATTEMPTED".equals(event.getEventType()) && event.getTokenId() != null)).isTrue();

        responseFuture.cancel(true);
    }

    @Test
    @DisplayName("GET /api/mcp/sse rejects API keys in query parameters")
    void testQueryParamApiKeyRejected() throws Exception {
        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create(getBaseUrl() + "/api/mcp/sse?apiKey=" + user1ApiKey))
                .header("Accept", "text/event-stream")
                .GET()
                .build();

        HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
        assertThat(response.statusCode()).isEqualTo(401);

        HttpRequest post = HttpRequest.newBuilder()
                .uri(URI.create(getBaseUrl() + "/api/mcp/messages?sessionId=missing&apiKey=" + user1ApiKey))
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString("{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"ping\"}"))
                .build();
        assertThat(httpClient.send(post, HttpResponse.BodyHandlers.ofString()).statusCode()).isEqualTo(401);
    }

    @Test
    @DisplayName("MCP tokens are stored as hashes, shown once, and revoked immediately")
    void testTokenLifecycle() throws Exception {
        String plaintext = user1ApiKey;
        var token = mcpApiTokens.authenticate(plaintext).orElseThrow();
        assertThat(token.getTokenHash()).isNotEqualTo(plaintext);
        assertThat(token.getTokenHash()).hasSize(64);
        assertThat(mcpApiTokens.list(user1.getId())).allSatisfy(metadata ->
                assertThat(metadata.toString()).doesNotContain(plaintext));

        mcpApiTokens.revoke(user1.getId(), token.getId());
        assertThat(mcpApiTokens.authenticate(plaintext)).isEmpty();
        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create(getBaseUrl() + "/api/mcp/sse"))
                .header("Accept", "text/event-stream")
                .header("X-API-Key", plaintext)
                .GET().build();
        assertThat(httpClient.send(request, HttpResponse.BodyHandlers.ofString()).statusCode()).isEqualTo(401);
    }

    @Test
    @DisplayName("Token API returns a secret only on issuance and enforces owner revocation")
    void testTokenApiIssueListAndRevoke() throws Exception {
        String user1Jwt = jwtUtil.generateToken(user1.getId(), user1.getEmail());
        String user2Jwt = jwtUtil.generateToken(user2.getId(), user2.getEmail());
        HttpRequest issue = HttpRequest.newBuilder()
                .uri(URI.create(getBaseUrl() + "/api/auth/api-keys"))
                .header("Authorization", "Bearer " + user1Jwt)
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString("{\"name\":\"Read only\",\"scopes\":[\"mcp:read\"]}"))
                .build();
        HttpResponse<String> issued = httpClient.send(issue, HttpResponse.BodyHandlers.ofString());
        assertThat(issued.statusCode()).isEqualTo(201);
        JsonNode issuedJson = objectMapper.readTree(issued.body());
        String secret = issuedJson.path("apiKey").asText();
        String tokenId = issuedJson.path("id").asText();
        assertThat(secret).startsWith("anlyzr_");
        assertThat(issuedJson.path("expiresAt").asText()).isNotBlank();
        assertThat(issuedJson.path("scopes").get(0).asText()).isEqualTo("mcp:read");

        HttpRequest list = HttpRequest.newBuilder()
                .uri(URI.create(getBaseUrl() + "/api/auth/api-keys"))
                .header("Authorization", "Bearer " + user1Jwt).GET().build();
        HttpResponse<String> listed = httpClient.send(list, HttpResponse.BodyHandlers.ofString());
        assertThat(listed.statusCode()).isEqualTo(200);
        assertThat(listed.body()).contains(tokenId).doesNotContain(secret).doesNotContain("tokenHash");

        HttpRequest crossUserRevoke = HttpRequest.newBuilder()
                .uri(URI.create(getBaseUrl() + "/api/auth/api-keys/" + tokenId))
                .header("Authorization", "Bearer " + user2Jwt).DELETE().build();
        assertThat(httpClient.send(crossUserRevoke, HttpResponse.BodyHandlers.ofString()).statusCode()).isEqualTo(404);
        assertThat(mcpApiTokens.authenticate(secret)).isPresent();

        HttpRequest revoke = HttpRequest.newBuilder()
                .uri(URI.create(getBaseUrl() + "/api/auth/api-keys/" + tokenId))
                .header("Authorization", "Bearer " + user1Jwt).DELETE().build();
        assertThat(httpClient.send(revoke, HttpResponse.BodyHandlers.ofString()).statusCode()).isEqualTo(204);
        assertThat(mcpApiTokens.authenticate(secret)).isEmpty();
        var events = auditEvents.findByUserIdOrderByCreatedAtAsc(user1.getId());
        assertThat(events.stream().filter(event -> tokenId.equals(event.getTokenId()))
                .map(McpAuditEvent::getEventType).toList()).contains("TOKEN_ISSUED", "TOKEN_REVOKED");
    }

    @Test
    @DisplayName("Token issuance rejects invalid scopes and expiry, and expired tokens cannot authenticate")
    void testTokenScopeAndExpiryValidation() {
        var defaultToken = mcpApiTokens.issue(user1.getId(), "Default scope", null, null);
        assertThat(defaultToken.scopes()).containsExactly("mcp:read");
        assertThat(McpApiTokenService.scopes(mcpApiTokens.authenticate(defaultToken.apiKey()).orElseThrow()))
                .containsExactly("mcp:read");
        assertThatThrownBy(() -> mcpApiTokens.issue(user1.getId(), "Bad scope",
                java.util.List.of("mcp:admin"), null)).isInstanceOf(org.springframework.web.server.ResponseStatusException.class);
        assertThatThrownBy(() -> mcpApiTokens.issue(user1.getId(), "Past expiry",
                java.util.List.of("mcp:read"), java.time.Instant.now().minusSeconds(1)))
                .isInstanceOf(org.springframework.web.server.ResponseStatusException.class);
        var issued = mcpApiTokens.issue(user1.getId(), "Expires soon",
                java.util.List.of("mcp:read"), java.time.Instant.now().plusSeconds(60));
        var stored = mcpApiTokens.authenticate(issued.apiKey()).orElseThrow();
        stored.setExpiresAt(java.time.Instant.now().minusSeconds(1));
        mcpTokenRepository.saveAndFlush(stored);
        assertThat(mcpApiTokens.authenticate(issued.apiKey())).isEmpty();
    }

    @Test
    @DisplayName("Read-only MCP tokens cannot execute write tools")
    void testReadOnlyTokenCannotWrite() throws Exception {
        String readOnlyKey = mcpApiTokens.issue(user1.getId(), "Read only", java.util.List.of("mcp:read"), null).apiKey();
        BlockingQueue<String> eventQueue = new LinkedBlockingQueue<>();
        HttpRequest sseRequest = HttpRequest.newBuilder()
                .uri(URI.create(getBaseUrl() + "/api/mcp/sse"))
                .header("Accept", "text/event-stream")
                .header("X-API-Key", readOnlyKey)
                .GET().build();
        CompletableFuture<HttpResponse<Void>> sseFuture = httpClient.sendAsync(
                sseRequest, HttpResponse.BodyHandlers.fromLineSubscriber(new QueueLineSubscriber(eventQueue)));
        try {
            String endpointData = pollUntilContains(eventQueue, "data:/api/mcp/messages?sessionId=");
            String sessionId = endpointData.substring(endpointData.indexOf("sessionId=") + 10).trim();
            String body = "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"tools/call\",\"params\":{\"name\":\"anlyzr_create_idea\",\"arguments\":{\"name\":\"Forbidden\",\"originalIdea\":\"Test\"}}}";
            HttpRequest post = HttpRequest.newBuilder()
                    .uri(URI.create(getBaseUrl() + "/api/mcp/messages?sessionId=" + sessionId))
                    .header("Content-Type", "application/json")
                    .header("X-API-Key", readOnlyKey)
                    .POST(HttpRequest.BodyPublishers.ofString(body)).build();
            assertThat(httpClient.send(post, HttpResponse.BodyHandlers.ofString()).statusCode()).isEqualTo(202);
            JsonNode result = parseMessageData(pollUntilContains(eventQueue, "MCP write scope required"));
            assertThat(result.path("result").path("isError").asBoolean()).isTrue();
            assertThat(auditEvents.findByUserIdOrderByCreatedAtAsc(user1.getId()).stream()
                    .anyMatch(event -> "TOOL_ATTEMPTED".equals(event.getEventType())
                            && sessionId.equals(event.getSessionId())
                            && "anlyzr_create_idea".equals(event.getToolName()))).isTrue();
        } finally {
            sseFuture.cancel(true);
        }
    }

    @Test
    @DisplayName("POST /api/mcp/messages with unknown sessionId returns 404 Not Found")
    void testPostMessageUnknownSessionReturns404() throws Exception {
        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create(getBaseUrl() + "/api/mcp/messages?sessionId=non-existent-session-id"))
                .header("Content-Type", "application/json")
                .header("X-API-Key", user1ApiKey)
                .POST(HttpRequest.BodyPublishers.ofString("{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"ping\"}"))
                .build();

        HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
        assertThat(response.statusCode()).isEqualTo(404);
    }

    @Test
    @DisplayName("POST /api/mcp/messages from a different user returns 403 Forbidden")
    void testPostMessageUnauthorizedSessionOwnerReturns403() throws Exception {
        // User 1 establishes SSE connection
        BlockingQueue<String> eventQueue = new LinkedBlockingQueue<>();
        HttpRequest sseRequest = HttpRequest.newBuilder()
                .uri(URI.create(getBaseUrl() + "/api/mcp/sse"))
                .header("Accept", "text/event-stream")
                .header("X-API-Key", user1ApiKey)
                .GET()
                .build();

        CompletableFuture<HttpResponse<Void>> sseFuture = httpClient.sendAsync(
                sseRequest,
                HttpResponse.BodyHandlers.fromLineSubscriber(new QueueLineSubscriber(eventQueue))
        );

        String endpointData = pollUntilContains(eventQueue, "data:/api/mcp/messages?sessionId=");
        String sessionId = endpointData.substring(endpointData.indexOf("sessionId=") + 10).trim();

        // User 2 attempts to post to User 1's session
        HttpRequest postRequest = HttpRequest.newBuilder()
                .uri(URI.create(getBaseUrl() + "/api/mcp/messages?sessionId=" + sessionId))
                .header("Content-Type", "application/json")
                .header("X-API-Key", user2ApiKey) // user 2!
                .POST(HttpRequest.BodyPublishers.ofString("{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"ping\"}"))
                .build();

        HttpResponse<String> postResponse = httpClient.send(postRequest, HttpResponse.BodyHandlers.ofString());
        assertThat(postResponse.statusCode()).isEqualTo(403);

        sseFuture.cancel(true);
    }

    @Test
    @DisplayName("Full MCP Flow: initialize, tools/list, and tools/call streamed over SSE")
    void testFullMcpFlowOverSseAndMessages() throws Exception {
        BlockingQueue<String> eventQueue = new LinkedBlockingQueue<>();
        HttpRequest sseRequest = HttpRequest.newBuilder()
                .uri(URI.create(getBaseUrl() + "/api/mcp/sse"))
                .header("Accept", "text/event-stream")
                .header("X-API-Key", user1ApiKey)
                .GET()
                .build();

        CompletableFuture<HttpResponse<Void>> sseFuture = httpClient.sendAsync(
                sseRequest,
                HttpResponse.BodyHandlers.fromLineSubscriber(new QueueLineSubscriber(eventQueue))
        );

        // 1. Initial endpoint event
        String endpointData = pollUntilContains(eventQueue, "data:/api/mcp/messages?sessionId=");
        String sessionId = endpointData.substring(endpointData.indexOf("sessionId=") + 10).trim();
        assertThat(sessionId).startsWith("mcp-ses-");

        // 2. Client sends 'initialize'
        String initRequest = "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"initialize\",\"params\":{\"protocolVersion\":\"2024-11-05\"}}";
        HttpResponse<String> initPost = postMessage(sessionId, initRequest);
        assertThat(initPost.statusCode()).isEqualTo(202);

        String initMessage = pollUntilContains(eventQueue, "\"protocolVersion\":\"2024-11-05\"");
        JsonNode initJson = parseMessageData(initMessage);
        assertThat(initJson.get("id").asInt()).isEqualTo(1);
        assertThat(initJson.get("result").get("protocolVersion").asText()).isEqualTo("2024-11-05");
        assertThat(initJson.get("result").get("serverInfo").get("name").asText()).isEqualTo("anlyzr-cloud-relay");

        // 3. Client acknowledges 'notifications/initialized'
        String notif = "{\"jsonrpc\":\"2.0\",\"method\":\"notifications/initialized\"}";
        HttpResponse<String> notifPost = postMessage(sessionId, notif);
        assertThat(notifPost.statusCode()).isEqualTo(202);

        // 4. Client requests 'tools/list'
        String toolsRequest = "{\"jsonrpc\":\"2.0\",\"id\":2,\"method\":\"tools/list\"}";
        HttpResponse<String> toolsPost = postMessage(sessionId, toolsRequest);
        assertThat(toolsPost.statusCode()).isEqualTo(202);

        String toolsMessage = pollUntilContains(eventQueue, "\"anlyzr_inspect_project\"");
        JsonNode toolsJson = parseMessageData(toolsMessage);
        assertThat(toolsJson.get("id").asInt()).isEqualTo(2);
        JsonNode toolsList = toolsJson.get("result").get("tools");
        assertThat(toolsList.isArray()).isTrue();
        assertThat(toolsList.size()).isGreaterThanOrEqualTo(5);

        // 5. Client executes tool: 'anlyzr_create_idea'
        String createIdeaCall = "{\"jsonrpc\":\"2.0\",\"id\":3,\"method\":\"tools/call\",\"params\":{\"name\":\"anlyzr_create_idea\",\"arguments\":{\"name\":\"CloudAudit\",\"originalIdea\":\"Automated SOC2 compliance\",\"targetCustomer\":\"CTOs at mid-stage startups\"}}}";
        HttpResponse<String> createIdeaPost = postMessage(sessionId, createIdeaCall);
        assertThat(createIdeaPost.statusCode()).isEqualTo(202);

        String createIdeaMessage = pollUntilContains(eventQueue, "CloudAudit");
        JsonNode createIdeaJson = parseMessageData(createIdeaMessage);
        assertThat(createIdeaJson.get("id").asInt()).isEqualTo(3);
        String createIdeaText = createIdeaJson.get("result").get("content").get(0).get("text").asText();
        assertThat(createIdeaText).contains("CloudAudit");
        assertThat(createIdeaText).contains("decomposedHypotheses");
        String createdProjectId = objectMapper.readTree(createIdeaText).get("projectId").asText();
        assertThat(createdProjectId).isNotBlank();

        // 6. Client inspects the project that was actually persisted.
        String inspectCall = "{\"jsonrpc\":\"2.0\",\"id\":4,\"method\":\"tools/call\",\"params\":{\"name\":\"anlyzr_inspect_project\",\"arguments\":{\"projectId\":\"" + createdProjectId + "\"}}}";
        HttpResponse<String> inspectPost = postMessage(sessionId, inspectCall);
        assertThat(inspectPost.statusCode()).isEqualTo(202);

        String inspectMessage = pollUntilContains(eventQueue, "CloudAudit");
        JsonNode inspectJson = parseMessageData(inspectMessage);
        assertThat(inspectJson.get("id").asInt()).isEqualTo(4);
        String inspectText = inspectJson.get("result").get("content").get(0).get("text").asText();
        assertThat(inspectText).contains("CloudAudit");
        assertThat(inspectText).contains("certaintyScore");

        // 7. Validation with waitSeconds=0 queues a durable board run immediately; default waitSeconds completes quick_triad.
        String validateCall = "{\"jsonrpc\":\"2.0\",\"id\":5,\"method\":\"tools/call\",\"params\":{\"name\":\"anlyzr_validate_hypothesis\",\"arguments\":{\"projectId\":\"" + createdProjectId + "\",\"waitSeconds\":0}}}";
        HttpResponse<String> validatePost = postMessage(sessionId, validateCall);
        assertThat(validatePost.statusCode()).isEqualTo(202);

        String validateMessage = pollUntilContains(eventQueue, "runId");
        JsonNode validateJson = parseMessageData(validateMessage);
        assertThat(validateJson.get("id").asInt()).isEqualTo(5);
        String validateText = validateJson.get("result").get("content").get(0).get("text").asText();
        assertThat(validateText).contains("\"status\":\"queued\"");
        assertThat(validateText).contains("runId");

        // 8. Client reads the current persisted verdict.
        String verdictCall = "{\"jsonrpc\":\"2.0\",\"id\":6,\"method\":\"tools/call\",\"params\":{\"name\":\"anlyzr_get_verdict\",\"arguments\":{\"projectId\":\"" + createdProjectId + "\"}}}";
        HttpResponse<String> verdictPost = postMessage(sessionId, verdictCall);
        assertThat(verdictPost.statusCode()).isEqualTo(202);

        String verdictMessage = pollUntilContains(eventQueue, "officialVerdict");
        JsonNode verdictJson = parseMessageData(verdictMessage);
        assertThat(verdictJson.get("id").asInt()).isEqualTo(6);

        // 9. Unsupported progress streaming reports an explicit tool error.
        String streamCall = "{\"jsonrpc\":\"2.0\",\"id\":7,\"method\":\"tools/call\",\"params\":{\"name\":\"anlyzr_stream_analysis\",\"arguments\":{\"projectId\":\"" + createdProjectId + "\",\"progressToken\":\"progress-tok-99\"}}}";
        HttpResponse<String> streamPost = postMessage(sessionId, streamCall);
        assertThat(streamPost.statusCode()).isEqualTo(202);

        String streamResultMessage = pollUntilContains(eventQueue, "streaming is unavailable");
        JsonNode streamResultJson = parseMessageData(streamResultMessage);
        assertThat(streamResultJson.get("id").asInt()).isEqualTo(7);
        assertThat(streamResultJson.get("result").get("isError").asBoolean()).isTrue();

        sseFuture.cancel(true);
    }

    private HttpResponse<String> postMessage(String sessionId, String json) throws Exception {
        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create(getBaseUrl() + "/api/mcp/messages?sessionId=" + sessionId))
                .header("Content-Type", "application/json")
                .header("X-API-Key", user1ApiKey)
                .POST(HttpRequest.BodyPublishers.ofString(json))
                .build();

        return httpClient.send(request, HttpResponse.BodyHandlers.ofString());
    }

    private String pollUntilContains(BlockingQueue<String> queue, String expectedSubstring) throws InterruptedException {
        long deadline = System.currentTimeMillis() + 10000;
        StringBuilder accumulated = new StringBuilder();
        while (System.currentTimeMillis() < deadline) {
            String line = queue.poll(500, TimeUnit.MILLISECONDS);
            if (line != null) {
                accumulated.append(line).append("\n");
                if (line.contains(expectedSubstring) || accumulated.toString().contains(expectedSubstring)) {
                    return line.contains(expectedSubstring) ? line : accumulated.toString();
                }
            }
        }
        throw new AssertionError("Timed out waiting for SSE line containing: '" + expectedSubstring + "'. Accumulated: " + accumulated);
    }

    private JsonNode parseMessageData(String line) throws Exception {
        String data = line;
        if (data.startsWith("data:")) {
            data = data.substring(5).trim();
        }
        return objectMapper.readTree(data);
    }

    private static class LineCollector implements Flow.Subscriber<String> {
        private final CompletableFuture<String> future;
        private final StringBuilder sb = new StringBuilder();
        private Flow.Subscription subscription;

        LineCollector(CompletableFuture<String> future) {
            this.future = future;
        }

        @Override
        public void onSubscribe(Flow.Subscription subscription) {
            this.subscription = subscription;
            this.subscription.request(Long.MAX_VALUE);
        }

        @Override
        public void onNext(String item) {
            sb.append(item.trim()).append("\n");
            if (sb.toString().contains("data:/api/mcp/messages?sessionId=")) {
                future.complete(sb.toString());
            }
        }

        @Override
        public void onError(Throwable throwable) {
            future.completeExceptionally(throwable);
        }

        @Override
        public void onComplete() {
            if (!future.isDone()) {
                future.complete(sb.toString());
            }
        }
    }

    private static class QueueLineSubscriber implements Flow.Subscriber<String> {
        private final BlockingQueue<String> queue;
        private Flow.Subscription subscription;

        QueueLineSubscriber(BlockingQueue<String> queue) {
            this.queue = queue;
        }

        @Override
        public void onSubscribe(Flow.Subscription subscription) {
            this.subscription = subscription;
            this.subscription.request(Long.MAX_VALUE);
        }

        @Override
        public void onNext(String item) {
            if (item != null && !item.isBlank()) {
                queue.offer(item.trim());
            }
        }

        @Override
        public void onError(Throwable throwable) {}

        @Override
        public void onComplete() {}
    }
}

package dev.anlyzr.api.auth;

import com.fasterxml.jackson.databind.JsonNode;
import dev.anlyzr.api.audit.OperationalAuditService;
import dev.anlyzr.api.auth.AuthController.AuthResponse;
import dev.anlyzr.api.auth.AuthController.RegisterRequest;
import dev.anlyzr.api.project.ProjectService;
import dev.anlyzr.api.project.ProjectDtos.ReplyReq;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.SpyBean;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.*;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.util.ReflectionTestUtils;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.*;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("dev")
class ProjectMutationAuditIntegrationTest {
    @Autowired TestRestTemplate http;
    @Autowired JdbcTemplate jdbc;
    @Autowired ProjectService projects;
    @SpyBean OperationalAuditService audit;

    @Test
    void projectWorkflowRecordsBoundedActorEventsAndOmitsDeniedChanges() {
        AuthResponse registered = register();
        TestRestTemplate owner = client(registered);
        JsonNode project = owner.postForObject("/api/projects", Map.of("idea", "PRIVATE_IDEA", "targetCustomer", "Operators"), JsonNode.class);
        String id = project.path("id").asText();
        String base = "/api/projects/" + id;
        change(owner, base, Map.of("name", "PRIVATE_NAME"));
        JsonNode hypothesis = owner.postForObject(base + "/hypotheses", Map.of("statement", "PRIVATE_HYPOTHESIS", "category", "demand"), JsonNode.class);
        String hypId = jdbc.queryForObject("SELECT id FROM hypotheses WHERE project_id = ? AND statement = ?", String.class, id, "PRIVATE_HYPOTHESIS");
        change(owner, base + "/hypotheses/" + hypId, Map.of("statement", "PRIVATE_CHANGED_HYPOTHESIS"));
        assertThat(owner.postForEntity(base + "/hypotheses/" + hypId + "/set-current", null, JsonNode.class).getStatusCode()).isEqualTo(HttpStatus.OK);
        change(owner, base + "/hypotheses/" + hypId + "/status", Map.of("status", "testing"));
        assertThat(owner.postForEntity(base + "/evidence", Map.of("claimText", "PRIVATE_CLAIM", "summary", "PRIVATE_QUOTE", "dimension", "demand",
                "sourceTitle", "PRIVATE_SOURCE", "sourceType", "interview", "sourcePublisher", "PRIVATE_PERSON", "strength", "medium"), JsonNode.class).getStatusCode()).isEqualTo(HttpStatus.CREATED);
        String evidenceId = jdbc.queryForObject("SELECT id FROM evidence WHERE project_id = ? AND summary = ?", String.class, id, "PRIVATE_QUOTE");
        assertThat(owner.postForEntity(base + "/evidence/" + evidenceId + "/attach", Map.of("hypothesisId", hypId, "relationship", "supports"), JsonNode.class).getStatusCode()).isEqualTo(HttpStatus.OK);
        owner.postForEntity(base + "/evidence/" + evidenceId + "/attach", Map.of("hypothesisId", hypId, "relationship", "supports"), JsonNode.class);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM audit_events WHERE project_id = ? AND action = 'HYPOTHESIS_EVIDENCE_LINKED'", Integer.class, id)).isEqualTo(1);
        JsonNode experiment = owner.postForObject(base + "/experiments", Map.of("hypothesisId", hypId, "type", "interview", "hypothesis", "PRIVATE_TEST", "method", "PRIVATE_METHOD",
                "audience", "Operators", "expectedOutcome", "PRIVATE_EXPECTATION", "successThreshold", 5, "failureThreshold", 1, "minimumSampleSize", 5), JsonNode.class);
        String expId = jdbc.queryForObject("SELECT id FROM experiments WHERE project_id = ? AND hypothesis = ?", String.class, id, "PRIVATE_TEST");
        change(owner, base + "/experiments/" + expId, Map.of("method", "PRIVATE_CHANGED_METHOD"));
        change(owner, base + "/experiments/" + expId + "/status", Map.of("status", "running"));
        assertThat(owner.postForEntity(base + "/experiments/" + expId + "/duplicate", null, JsonNode.class).getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(owner.postForEntity(base + "/branches", Map.of("name", "PRIVATE_BRANCH", "reason", "PRIVATE_REASON"), JsonNode.class).getStatusCode()).isEqualTo(HttpStatus.CREATED);
        String branchId = jdbc.queryForObject("SELECT id FROM branches WHERE project_id = ? AND name = ?", String.class, id, "PRIVATE_BRANCH");
        change(owner, base + "/branches/" + branchId, Map.of("name", "PRIVATE_CHANGED_BRANCH"));
        change(owner, base + "/branches/" + branchId + "/status", Map.of("status", "testing"));
        change(owner, base + "/icp", Map.of("likelyPain", "PRIVATE_PAIN"));
        owner.postForEntity(base + "/metrics", Map.of("label", "PRIVATE_METRIC", "value", "7"), JsonNode.class);
        assertThat(owner.exchange(base + "/metrics/PRIVATE_METRIC", HttpMethod.DELETE, null, JsonNode.class).getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(owner.postForEntity(base + "/archive", null, JsonNode.class).getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(owner.postForEntity(base + "/restore", null, JsonNode.class).getStatusCode()).isEqualTo(HttpStatus.OK);
        long before = jdbc.queryForObject("SELECT COUNT(*) FROM audit_events WHERE project_id = ?", Long.class, id);
        assertThat(client(register()).exchange(base, HttpMethod.PATCH, new HttpEntity<>(Map.of("name", "UNAUTHORIZED")), String.class).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM audit_events WHERE project_id = ?", Long.class, id)).isEqualTo(before);
        var events = jdbc.queryForList("SELECT user_id, project_id, action, resource_type, resource_id, outcome FROM audit_events WHERE project_id = ?", id);
        assertThat(events).allSatisfy(event -> {
            assertThat(event).containsEntry("user_id", registered.user().id()).containsEntry("project_id", id).containsEntry("resource_type", "PROJECT").containsEntry("resource_id", id).containsEntry("outcome", "SUCCEEDED");
            assertThat(event.toString()).doesNotContain("PRIVATE_", registered.token(), registered.user().email());
        });
        assertThat(events.stream().map(event -> event.get("action")).toList()).contains("PROJECT_UPDATED", "PROJECT_ARCHIVED", "PROJECT_RESTORED", "HYPOTHESIS_CREATED",
                "HYPOTHESIS_UPDATED", "CURRENT_HYPOTHESIS_CHANGED", "HYPOTHESIS_STATUS_CHANGED", "EVIDENCE_ADDED", "HYPOTHESIS_EVIDENCE_LINKED", "EXPERIMENT_CREATED",
                "EXPERIMENT_UPDATED", "EXPERIMENT_STATUS_CHANGED", "EXPERIMENT_DUPLICATED", "BRANCH_CREATED", "BRANCH_UPDATED", "BRANCH_STATUS_CHANGED", "ICP_UPDATED", "METRIC_RECORDED", "METRIC_DELETED");
    }

    @Test
    void synthesisAndAuditCommitTogetherAndCachedReplayDoesNotDuplicateAudit() throws Exception {
        AuthResponse registered = register();
        JsonNode project = client(registered).postForObject("/api/projects", Map.of("idea", "Audit synthesis", "targetCustomer", "Operators"), JsonNode.class);
        String id = project.path("id").asText();
        projects.recordCampaignReplies(registered.user().id(), id, null, List.of(new ReplyReq("price_concern", "PRIVATE_REPLY", null)));
        HttpServer server = HttpServer.create(new InetSocketAddress(0), 0);
        server.createContext("/", exchange -> {
            byte[] body = "{\"choices\":[{\"message\":{\"content\":\"{\\\"summary\\\":\\\"Private synthesis\\\",\\\"ideaAdjustment\\\":\\\"Try a smaller plan\\\"}\"}}]}".getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(200, body.length);
            try (var output = exchange.getResponseBody()) { output.write(body); }
        });
        server.start();
        Object oldKey = ReflectionTestUtils.getField(projects, "replyAiKey");
        Object oldUrl = ReflectionTestUtils.getField(projects, "replyAiUrl");
        try {
            ReflectionTestUtils.setField(projects, "replyAiKey", "local-test-key");
            ReflectionTestUtils.setField(projects, "replyAiUrl", "http://127.0.0.1:" + server.getAddress().getPort());
            doThrow(new IllegalStateException("Forced audit failure")).when(audit).record(eq(registered.user().id()), eq(id), eq("REPLIES_SYNTHESIZED"), anyString(), anyString(), anyString());
            assertThatThrownBy(() -> projects.synthesizeReplies(registered.user().id(), id)).isInstanceOf(org.springframework.web.server.ResponseStatusException.class);
            assertThat(jdbc.queryForObject("SELECT reply_synthesis FROM projects WHERE id = ?", String.class, id)).isNull();
            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM audit_events WHERE project_id = ? AND action = 'REPLIES_SYNTHESIZED'", Integer.class, id)).isZero();
            reset(audit);
            projects.synthesizeReplies(registered.user().id(), id);
            projects.synthesizeReplies(registered.user().id(), id);
            assertThat(jdbc.queryForObject("SELECT reply_synthesis FROM projects WHERE id = ?", String.class, id)).isEqualTo("Private synthesis");
            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM audit_events WHERE project_id = ? AND action = 'REPLIES_SYNTHESIZED'", Integer.class, id)).isEqualTo(1);
        } finally {
            reset(audit);
            ReflectionTestUtils.setField(projects, "replyAiKey", oldKey);
            ReflectionTestUtils.setField(projects, "replyAiUrl", oldUrl);
            server.stop(0);
        }
    }

    private AuthResponse register() {
        return http.postForObject("/api/auth/register", new RegisterRequest("Audit Owner", UUID.randomUUID() + "@example.test", "secret1234"), AuthResponse.class);
    }
    private TestRestTemplate client(AuthResponse registered) {
        var client = new TestRestTemplate();
        client.getRestTemplate().setUriTemplateHandler(http.getRestTemplate().getUriTemplateHandler());
        client.getRestTemplate().setRequestFactory(new JdkClientHttpRequestFactory());
        client.getRestTemplate().getInterceptors().add((request, body, execution) -> { request.getHeaders().setBearerAuth(registered.token()); return execution.execute(request, body); });
        return client;
    }
    private void change(TestRestTemplate client, String path, Map<String, ?> body) {
        assertThat(client.exchange(path, HttpMethod.PATCH, new HttpEntity<>(body), JsonNode.class).getStatusCode()).isEqualTo(HttpStatus.OK);
    }
}
